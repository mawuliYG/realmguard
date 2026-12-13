package handlers

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/yourorg/realmguard/backend/internal/models"
)

// HealthChecker reports connectivity status ("connected" or "unreachable").
type HealthChecker interface {
	Health(ctx context.Context) string
}

// HealthHandler handles GET /api/health.
type HealthHandler struct {
	gnoChecker    HealthChecker
	geminiChecker HealthChecker
}

// NewHealthHandler constructs a HealthHandler.
func NewHealthHandler(gnoChecker, geminiChecker HealthChecker) *HealthHandler {
	return &HealthHandler{
		gnoChecker:    gnoChecker,
		geminiChecker: geminiChecker,
	}
}

// Get returns service health and downstream connectivity statuses without failing.
func (h *HealthHandler) Get(c *gin.Context) {
	gnoStatus := "unreachable"
	if h.gnoChecker != nil {
		gnoStatus = h.gnoChecker.Health(c.Request.Context())
	}

	geminiStatus := "unreachable"
	if h.geminiChecker != nil {
		geminiStatus = h.geminiChecker.Health(c.Request.Context())
	}

	c.JSON(http.StatusOK, models.HealthResponse{
		Status:  "ok",
		Version: models.AnalyzerVersion,
		GnoRPC:  gnoStatus,
		Gemini:  geminiStatus,
	})
}
