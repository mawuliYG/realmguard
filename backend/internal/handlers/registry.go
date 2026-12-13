package handlers

import (
	"context"
	"log"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/models"
	"github.com/yourorg/realmguard/backend/internal/services/registry"
)

// RegistryService defines the on-chain registry operations used by RegistryHandler.
type RegistryService interface {
	Publish(ctx context.Context, reportHash, sourceHash, analyzerVersion, risk string) (string, error)
	Verify(ctx context.Context, reportHash string) (*models.VerifyResponse, error)
	Network() string
	ExplorerURL(txHash string) string
}

// RegistryHandler handles /api/registry/publish and /api/registry/verify/:reportHash.
type RegistryHandler struct {
	cache    *cache.Cache
	registry RegistryService
}

// NewRegistryHandler constructs a RegistryHandler.
func NewRegistryHandler(c *cache.Cache, reg RegistryService) *RegistryHandler {
	return &RegistryHandler{
		cache:    c,
		registry: reg,
	}
}

// Publish canonicalizes a cached report, hashes it, and publishes its fingerprint on-chain.
func (h *RegistryHandler) Publish(c *gin.Context) {
	var req models.PublishRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.AnalysisID) == "" {
		respondError(c, http.StatusBadRequest, "invalid request payload: analysisId is required")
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

	if h.registry == nil {
		respondError(c, http.StatusBadGateway, "Registry unavailable")
		return
	}

	reportHash, sourceHash, err := registry.ComputeHashes(entry.Response, entry.SourceCode)
	if err != nil {
		reqID, _ := c.Get("requestId")
		log.Printf("ERROR: compute hashes failed (req_id=%v): %v", reqID, err)
		respondError(c, http.StatusInternalServerError, "failed to compute report hash")
		return
	}

	txHash, err := h.registry.Publish(
		c.Request.Context(),
		reportHash,
		sourceHash,
		entry.Response.Metadata.AnalyzerVersion,
		entry.Response.RiskLevel,
	)
	if err != nil {
		reqID, _ := c.Get("requestId")
		log.Printf("WARN: registry publish failed (req_id=%v): %v", reqID, err)
		respondError(c, http.StatusBadGateway, "Registry unavailable")
		return
	}

	c.JSON(http.StatusOK, models.PublishResponse{
		TxHash:      txHash,
		ReportHash:  reportHash,
		SourceHash:  sourceHash,
		Network:     h.registry.Network(),
		ExplorerURL: h.registry.ExplorerURL(txHash),
	})
}

// Verify queries the on-chain registry for a report hash.
func (h *RegistryHandler) Verify(c *gin.Context) {
	reportHash := strings.TrimSpace(c.Param("reportHash"))
	if reportHash == "" {
		respondError(c, http.StatusBadRequest, "reportHash is required")
		return
	}

	if h.registry == nil {
		respondError(c, http.StatusBadGateway, "Registry unavailable")
		return
	}

	res, err := h.registry.Verify(c.Request.Context(), reportHash)
	if err != nil {
		if strings.Contains(err.Error(), "invalid reportHash") {
			respondError(c, http.StatusBadRequest, err.Error())
			return
		}
		reqID, _ := c.Get("requestId")
		log.Printf("WARN: registry verify failed (req_id=%v): %v", reqID, err)
		respondError(c, http.StatusBadGateway, "Registry unavailable")
		return
	}

	if !res.Found {
		c.JSON(http.StatusOK, models.VerifyResponse{Found: false})
		return
	}
	c.JSON(http.StatusOK, res)
}
