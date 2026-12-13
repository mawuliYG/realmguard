package handlers

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/ai"
	"github.com/yourorg/realmguard/backend/internal/services/analyzer"
	"github.com/yourorg/realmguard/backend/internal/services/parser"
	"github.com/yourorg/realmguard/backend/internal/validator"
)

// Explainer defines the AI explanation dependency used by AnalyzeHandler.
type Explainer interface {
	Explain(ctx context.Context, source, filename string, parsed *parser.ParsedContract, findings []models.Finding) (*ai.AIResult, error)
}

// AnalyzeHandler handles POST /api/analyze.
type AnalyzeHandler struct {
	cache          *cache.Cache
	aiClient       Explainer
	maxSourceBytes int
	maxSourceLines int
}

// NewAnalyzeHandler constructs an AnalyzeHandler.
func NewAnalyzeHandler(c *cache.Cache, aiClient Explainer, maxBytes, maxLines int) *AnalyzeHandler {
	return &AnalyzeHandler{
		cache:          c,
		aiClient:       aiClient,
		maxSourceBytes: maxBytes,
		maxSourceLines: maxLines,
	}
}

// Post parses, statically analyzes, and optionally AI-explains a submitted Gno contract.
func (h *AnalyzeHandler) Post(c *gin.Context) {
	var req models.AnalyzeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			respondError(c, http.StatusRequestEntityTooLarge, "request body too large")
			return
		}
		respondError(c, http.StatusBadRequest, "invalid request payload: filename and sourceCode are required")
		return
	}

	if err := validator.ValidateAnalyzeInput(req.Filename, req.SourceCode, h.maxSourceBytes, h.maxSourceLines); err != nil {
		var valErr *validator.ValidationError
		if errors.As(err, &valErr) {
			respondError(c, valErr.Code, valErr.Message)
			return
		}
		respondError(c, http.StatusBadRequest, err.Error())
		return
	}

	parsed, err := parser.Parse(req.SourceCode)
	if err != nil {
		respondError(c, http.StatusUnprocessableEntity, err.Error())
		return
	}

	staticFindings := analyzer.Run(parsed, req.SourceCode, req.Filename)

	aiUsed := false
	summary := fmt.Sprintf("Static analysis completed for %s. %d findings require developer review.", req.Filename, len(staticFindings))
	mergedFindings := make([]models.Finding, 0, len(staticFindings))
	mergedFindings = append(mergedFindings, staticFindings...)

	if h.aiClient != nil {
		aiRes, aiErr := h.aiClient.Explain(c.Request.Context(), req.SourceCode, req.Filename, parsed, staticFindings)
		if aiErr != nil {
			reqID, _ := c.Get("requestId")
			log.Printf("WARN: AI Explain failed (req_id=%v): %v", reqID, aiErr)
		} else if aiRes != nil {
			aiUsed = true
			if strings.TrimSpace(aiRes.Summary) != "" {
				summary = aiRes.Summary
			}
			mergedFindings = mergeFindings(mergedFindings, aiRes.Findings, req.Filename)
		}
	}

	sortFindings(mergedFindings)
	riskLevel := analyzer.ComputeRiskLevel(mergedFindings)
	functions := buildFunctionInfos(parsed.Functions, mergedFindings)

	parserErrors := parsed.SyntaxErrors
	if parserErrors == nil {
		parserErrors = []string{}
	}

	analysisID := uuid.NewString()
	resp := models.AnalyzeResponse{
		ID:        analysisID,
		Summary:   summary,
		RiskLevel: riskLevel,
		Functions: functions,
		Findings:  mergedFindings,
		Metadata: models.Metadata{
			AnalyzerVersion: models.AnalyzerVersion,
			ParserErrors:    parserErrors,
			AIUsed:          aiUsed,
			Timestamp:       time.Now().UTC(),
		},
		Disclaimer: models.DisclaimerText,
	}

	if h.cache != nil {
		h.cache.Put(analysisID, cache.Entry{
			SourceCode: req.SourceCode,
			Parsed:     parsed,
			Response:   resp,
		})
	}

	c.JSON(http.StatusOK, resp)
}

func mergeFindings(staticFindings, aiFindings []models.Finding, filename string) []models.Finding {
	out := make([]models.Finding, len(staticFindings))
	copy(out, staticFindings)

	byID := make(map[string]int, len(out))
	byLoc := make(map[string]int, len(out))
	for i, f := range out {
		if f.ID != "" {
			byID[f.ID] = i
		}
		byLoc[findingLocKey(f)] = i
	}

	nextAI := 1
	for _, af := range aiFindings {
		if af.File == "" {
			af.File = filename
		}
		if idx, ok := byID[af.ID]; ok {
			out[idx] = mergeFindingPair(out[idx], af)
			continue
		}
		if idx, ok := byLoc[findingLocKey(af)]; ok {
			out[idx] = mergeFindingPair(out[idx], af)
			continue
		}
		if af.ID == "" || strings.HasPrefix(af.ID, "RG-") {
			af.ID = fmt.Sprintf("ai-%d", nextAI)
			nextAI++
		}
		out = append(out, af)
	}
	return out
}

func findingLocKey(f models.Finding) string {
	return fmt.Sprintf("%d|%s|%s", f.Line, strings.ToLower(strings.TrimSpace(f.Function)), strings.ToLower(strings.TrimSpace(f.Title)))
}

func mergeFindingPair(base, extra models.Finding) models.Finding {
	base.Source = "both"
	extraExp := strings.TrimSpace(extra.Explanation)
	if extraExp != "" && extraExp != strings.TrimSpace(base.Explanation) && !strings.Contains(base.Explanation, extraExp) {
		base.Explanation = base.Explanation + " AI note: " + extraExp
	}
	extraRec := strings.TrimSpace(extra.Recommendation)
	if extraRec != "" && extraRec != strings.TrimSpace(base.Recommendation) && !strings.Contains(base.Recommendation, extraRec) {
		base.Recommendation = base.Recommendation + " AI note: " + extraRec
	}
	return base
}

func buildFunctionInfos(astFuncs []parser.FunctionAST, findings []models.Finding) []models.FunctionInfo {
	sensitiveSet := make(map[string]bool)
	for _, f := range findings {
		if f.Function != "" {
			sensitiveSet[f.Function] = true
		}
	}

	infos := make([]models.FunctionInfo, 0, len(astFuncs))
	for _, fn := range astFuncs {
		vis := "Unexported"
		if fn.IsExported {
			vis = "Exported"
		}
		desc := fmt.Sprintf("%s function", vis)
		if len(fn.Mutates) > 0 {
			desc += fmt.Sprintf(" mutating %s", strings.Join(fn.Mutates, ", "))
		}
		infos = append(infos, models.FunctionInfo{
			Name:        fn.Name,
			Sensitive:   sensitiveSet[fn.Name],
			Line:        fn.Line,
			Description: desc,
		})
	}
	return infos
}

func sortFindings(findings []models.Finding) {
	rank := func(s string) int {
		switch s {
		case "Critical":
			return 0
		case "High":
			return 1
		case "Medium":
			return 2
		case "Low":
			return 3
		case "Informational":
			return 4
		default:
			return 5
		}
	}
	sort.SliceStable(findings, func(i, j int) bool {
		ri, rj := rank(findings[i].Severity), rank(findings[j].Severity)
		if ri != rj {
			return ri < rj
		}
		if findings[i].Line != findings[j].Line {
			return findings[i].Line < findings[j].Line
		}
		return findings[i].ID < findings[j].ID
	})
}

func respondError(c *gin.Context, code int, msg string) {
	c.JSON(code, models.ErrorResponse{
		Error: msg,
		Code:  code,
	})
}
