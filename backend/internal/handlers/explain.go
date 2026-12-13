package handlers

import (
	"context"
	"log"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/models"
)

// Answerer defines the AI Q&A dependency used by ExplainHandler.
type Answerer interface {
	Answer(ctx context.Context, source string, findings []models.Finding, question string) (string, error)
}

// ExplainHandler handles POST /api/explain.
type ExplainHandler struct {
	cache    *cache.Cache
	aiClient Answerer
}

// NewExplainHandler constructs an ExplainHandler.
func NewExplainHandler(c *cache.Cache, aiClient Answerer) *ExplainHandler {
	return &ExplainHandler{
		cache:    c,
		aiClient: aiClient,
	}
}

// Post answers follow-up security questions for a previously analyzed contract in cache.
func (h *ExplainHandler) Post(c *gin.Context) {
	var req models.ExplainRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, "invalid request payload: analysisId and question are required")
		return
	}
	if strings.TrimSpace(req.AnalysisID) == "" || strings.TrimSpace(req.Question) == "" {
		respondError(c, http.StatusBadRequest, "analysisId and question must not be empty")
		return
	}

	if h.cache == nil {
		respondError(c, http.StatusNotFound, "analysis not found or expired")
		return
	}
	entry, ok := h.cache.Get(req.AnalysisID)
	if !ok {
		respondError(c, http.StatusNotFound, "analysis not found or expired")
		return
	}

	if h.aiClient == nil {
		respondError(c, http.StatusBadGateway, "AI provider unavailable")
		return
	}

	answer, err := h.aiClient.Answer(c.Request.Context(), entry.SourceCode, entry.Response.Findings, req.Question)
	if err != nil {
		reqID, _ := c.Get("requestId")
		log.Printf("WARN: AI Answer failed (req_id=%v): %v", reqID, err)
		respondError(c, http.StatusBadGateway, "AI provider unavailable")
		return
	}

	c.JSON(http.StatusOK, models.ExplainResponse{
		Answer: answer,
	})
}
