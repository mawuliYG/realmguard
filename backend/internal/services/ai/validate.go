package ai

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"strings"

	"github.com/go-playground/validator/v10"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
)

// AIResult represents the structured response returned by Gemini Explain.
type AIResult struct {
	Summary  string           `json:"summary" validate:"required"`
	Findings []models.Finding `json:"findings"`
}

// findingSchema mirrors models.Finding fields with validator/v10 rules without altering models.go.
type findingSchema struct {
	Title          string `validate:"required"`
	Severity       string `validate:"required,oneof=Critical High Medium Low Informational"`
	Source         string `validate:"required,oneof=ai both"`
	Line           int    `validate:"gt=0"`
	Function       string `validate:"required"`
	Evidence       string `validate:"required"`
	Explanation    string `validate:"required"`
	Recommendation string `validate:"required"`
	Confidence     string `validate:"required,oneof=High Medium Low"`
}

var structValidator = validator.New()

// ValidateAndFilter decodes strict JSON from Gemini, validates schema rules, and drops ungrounded findings.
func ValidateAndFilter(rawJSON string, source, filename string, parsed *parser.ParsedContract, staticFindings []models.Finding) (*AIResult, error) {
	cleaned := stripOuterCodeFences(rawJSON)
	if cleaned == "" {
		return nil, fmt.Errorf("empty AI response")
	}

	dec := json.NewDecoder(strings.NewReader(cleaned))
	dec.DisallowUnknownFields()

	var result AIResult
	if err := dec.Decode(&result); err != nil {
		return nil, fmt.Errorf("invalid AI JSON payload: %w", err)
	}

	// Reject any trailing non-whitespace tokens after the JSON object.
	var trailing any
	if err := dec.Decode(&trailing); err != io.EOF {
		return nil, fmt.Errorf("unexpected trailing data after AI JSON payload")
	}

	result.Summary = strings.TrimSpace(result.Summary)
	if err := structValidator.Struct(&result); err != nil {
		return nil, fmt.Errorf("AI JSON validation failed: %w", err)
	}

	validLines := collectValidLines(parsed, staticFindings)
	filtered := make([]models.Finding, 0, len(result.Findings))

	for _, f := range result.Findings {
		if err := validateFindingSchema(f); err != nil {
			return nil, fmt.Errorf("AI finding validation failed: %w", err)
		}

		if !validLines[f.Line] {
			log.Printf("WARN: dropping AI finding %q at line %d: line not present in AST functions or static findings", f.Title, f.Line)
			continue
		}

		evidence := strings.TrimSpace(f.Evidence)
		if evidence == "" || !strings.Contains(source, evidence) {
			log.Printf("WARN: dropping AI finding %q at line %d: evidence not found in source", f.Title, f.Line)
			continue
		}

		if strings.TrimSpace(f.File) == "" {
			f.File = filename
		}
		if strings.TrimSpace(f.ID) == "" {
			f.ID = fmt.Sprintf("ai-%d", len(filtered)+1)
		}
		filtered = append(filtered, f)
	}

	result.Findings = filtered
	return &result, nil
}

func validateFindingSchema(f models.Finding) error {
	schema := findingSchema{
		Title:          strings.TrimSpace(f.Title),
		Severity:       strings.TrimSpace(f.Severity),
		Source:         strings.TrimSpace(f.Source),
		Line:           f.Line,
		Function:       strings.TrimSpace(f.Function),
		Evidence:       strings.TrimSpace(f.Evidence),
		Explanation:    strings.TrimSpace(f.Explanation),
		Recommendation: strings.TrimSpace(f.Recommendation),
		Confidence:     strings.TrimSpace(f.Confidence),
	}
	return structValidator.Struct(&schema)
}

func collectValidLines(parsed *parser.ParsedContract, staticFindings []models.Finding) map[int]bool {
	lines := make(map[int]bool)
	if parsed != nil {
		for _, fn := range parsed.Functions {
			if fn.Line > 0 {
				lines[fn.Line] = true
			}
		}
	}
	for _, sf := range staticFindings {
		if sf.Line > 0 {
			lines[sf.Line] = true
		}
	}
	return lines
}

// stripOuterCodeFences removes markdown ```...``` wrappers only when present at outer boundaries.
func stripOuterCodeFences(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if !strings.HasPrefix(trimmed, "```") || !strings.HasSuffix(trimmed, "```") {
		return trimmed
	}

	newlineIdx := strings.IndexByte(trimmed, '\n')
	if newlineIdx == -1 {
		return trimmed
	}

	// Ensure the opening line only holds the fence and optional language tag (e.g. ```json).
	openFence := strings.TrimSpace(trimmed[:newlineIdx])
	if strings.ContainsAny(openFence, " \t{}") {
		return trimmed
	}

	inner := trimmed[newlineIdx+1 : len(trimmed)-3]
	return strings.TrimSpace(inner)
}
