package ai

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/generative-ai-go/genai"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
	"google.golang.org/api/iterator"
	"google.golang.org/api/option"
)

const (
	defaultModelName     = "gemini-3.5-flash-lite"
	defaultClientTimeout = 15 * time.Second
	healthCheckTimeout   = 3 * time.Second
)

// Client wraps Gemini API access with optional deterministic mock mode.
type Client struct {
	apiKey    string
	modelName string
	timeout   time.Duration
	mock      bool
}

// NewClient constructs a Gemini AI client.
func NewClient(apiKey, modelName string, timeout time.Duration, mock bool) *Client {
	if strings.TrimSpace(modelName) == "" {
		modelName = defaultModelName
	}
	if timeout <= 0 {
		timeout = defaultClientTimeout
	}
	return &Client{
		apiKey:    strings.TrimSpace(apiKey),
		modelName: strings.TrimSpace(modelName),
		timeout:   timeout,
		mock:      mock,
	}
}

// Explain generates an AI security summary and validated findings for a parsed Gno contract.
func (c *Client) Explain(ctx context.Context, source, filename string, parsed *parser.ParsedContract, findings []models.Finding) (*AIResult, error) {
	if c.mock {
		return &AIResult{
			Summary:  fmt.Sprintf("Mock AI analysis completed for %s. %d static finding(s) detected; developer review recommended.", filename, len(findings)),
			Findings: []models.Finding{},
		}, nil
	}

	prompt := BuildExplainPrompt(source, filename, parsed, findings)
	rawJSON, err := c.generate(ctx, ExplainSystemPrompt, prompt, "application/json")
	if err != nil {
		return nil, err
	}

	return ValidateAndFilter(rawJSON, source, filename, parsed, findings)
}

// Answer responds to a developer question grounded in source code and static findings.
func (c *Client) Answer(ctx context.Context, source string, findings []models.Finding, question string) (string, error) {
	if c.mock {
		return fmt.Sprintf(
			"Mock AI answer for %q: %d static finding(s) were detected in the contract. Please verify access control, state mutations, and input validation in the flagged locations.",
			strings.TrimSpace(question),
			len(findings),
		), nil
	}

	prompt := BuildAnswerPrompt(source, findings, question)
	text, err := c.generate(ctx, AnswerSystemPrompt, prompt, "")
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(text), nil
}

// Health verifies Gemini connectivity and returns "connected" or "unreachable".
func (c *Client) Health(ctx context.Context) string {
	if c.mock {
		return "connected"
	}
	if c.apiKey == "" {
		return "unreachable"
	}

	healthCtx, cancel := context.WithTimeout(ctx, healthCheckTimeout)
	defer cancel()

	client, err := genai.NewClient(healthCtx, option.WithAPIKey(c.apiKey))
	if err != nil {
		return "unreachable"
	}
	defer client.Close()

	_, err = client.ListModels(healthCtx).Next()
	if err != nil && !errors.Is(err, iterator.Done) {
		return "unreachable"
	}
	return "connected"
}

func (c *Client) generate(ctx context.Context, systemPrompt, userPrompt, responseMIME string) (string, error) {
	if c.apiKey == "" {
		return "", fmt.Errorf("gemini API key is not configured")
	}

	reqCtx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()

	client, err := genai.NewClient(reqCtx, option.WithAPIKey(c.apiKey))
	if err != nil {
		return "", fmt.Errorf("create gemini client: %w", err)
	}
	defer client.Close()

	model := client.GenerativeModel(c.modelName)
	model.SystemInstruction = &genai.Content{
		Parts: []genai.Part{genai.Text(systemPrompt)},
	}
	if responseMIME != "" {
		model.ResponseMIMEType = responseMIME
	}

	resp, err := model.GenerateContent(reqCtx, genai.Text(userPrompt))
	if err != nil {
		return "", fmt.Errorf("gemini generate content: %w", err)
	}

	return extractResponseText(resp)
}

func extractResponseText(resp *genai.GenerateContentResponse) (string, error) {
	if resp == nil || len(resp.Candidates) == 0 {
		return "", fmt.Errorf("gemini returned no candidates")
	}

	var b strings.Builder
	for _, cand := range resp.Candidates {
		if cand == nil || cand.Content == nil {
			continue
		}
		for _, part := range cand.Content.Parts {
			if txt, ok := part.(genai.Text); ok {
				b.WriteString(string(txt))
			}
		}
	}

	out := strings.TrimSpace(b.String())
	if out == "" {
		return "", fmt.Errorf("gemini returned empty text content")
	}
	return out, nil
}
