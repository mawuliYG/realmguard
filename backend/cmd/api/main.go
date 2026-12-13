package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/yourorg/realmguard/backend/internal/cache"
	"github.com/yourorg/realmguard/backend/internal/config"
	"github.com/yourorg/realmguard/backend/internal/handlers"
	"github.com/yourorg/realmguard/backend/internal/middleware"
	"github.com/yourorg/realmguard/backend/internal/services/ai"
	"github.com/yourorg/realmguard/backend/internal/services/registry"
)

const (
	bodyOverheadBytes  = 64 * 1024
	shutdownDrainLimit = 10 * time.Second
)

func main() {
	_ = godotenv.Load()

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config error: %v", err)
	}

	store := cache.New(cfg.CacheSize, cfg.CacheTTL)
	aiClient := ai.NewClient(cfg.GeminiAPIKey, cfg.GeminiModel, cfg.AITimeout, cfg.MockAI)
	regClient := registry.NewClient(
		cfg.GnoNetwork,
		cfg.ActiveRPCURL(),
		cfg.GnoRealmPath,
		cfg.GnoDeployerMnemonic,
		cfg.RPCTimeout,
	)

	router := setupRouter(cfg, store, aiClient, regClient)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("RealmGuard backend listening on :%s (network=%s, registry_enabled=%t, mock_ai=%t)",
			cfg.Port, cfg.GnoNetwork, cfg.EnableRegistry, cfg.MockAI)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	<-ctx.Done()

	log.Println("shutting down server...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownDrainLimit)
	defer cancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("forced server shutdown: %v", err)
	}
	log.Println("server exited cleanly")
}

func setupRouter(
	cfg *config.Config,
	store *cache.Cache,
	aiClient *ai.Client,
	regClient *registry.Client,
) *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(middleware.CORS(cfg.AllowedOrigins))
	router.Use(middleware.RequestID())
	router.Use(middleware.Logger())
	router.Use(middleware.BodySizeLimit(int64(cfg.MaxSourceBytes) + bodyOverheadBytes))
	router.Use(middleware.RateLimit(cfg.RateLimitPerMinute))

	healthHandler := handlers.NewHealthHandler(regClient, aiClient)
	analyzeHandler := handlers.NewAnalyzeHandler(store, aiClient, cfg.MaxSourceBytes, cfg.MaxSourceLines)
	explainHandler := handlers.NewExplainHandler(store, aiClient)

	api := router.Group("/api")
	api.GET("/health", healthHandler.Get)
	api.POST("/analyze", analyzeHandler.Post)
	api.POST("/explain", explainHandler.Post)

	if cfg.EnableRegistry {
		regHandler := handlers.NewRegistryHandler(store, regClient)
		api.POST("/registry/publish", regHandler.Publish)
		api.GET("/registry/verify/:reportHash", regHandler.Verify)
	}

	return router
}
