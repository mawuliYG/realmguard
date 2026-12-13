package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/yourorg/realmguard/backend/internal/models"
	"golang.org/x/time/rate"
)

type ipVisitor struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

// RateLimit enforces a per-IP token bucket limit configured in requests per minute.
func RateLimit(requestsPerMinute int) gin.HandlerFunc {
	if requestsPerMinute <= 0 {
		requestsPerMinute = 10
	}
	perSecond := rate.Limit(float64(requestsPerMinute) / 60.0)
	burst := requestsPerMinute

	var mu sync.Mutex
	visitors := make(map[string]*ipVisitor)

	getLimiter := func(ip string) *rate.Limiter {
		mu.Lock()
		defer mu.Unlock()

		now := time.Now()
		// Periodically prune stale IP entries to keep memory bounded.
		if len(visitors) > 1024 {
			for k, v := range visitors {
				if now.Sub(v.lastSeen) > 10*time.Minute {
					delete(visitors, k)
				}
			}
		}

		v, exists := visitors[ip]
		if !exists {
			v = &ipVisitor{
				limiter: rate.NewLimiter(perSecond, burst),
			}
			visitors[ip] = v
		}
		v.lastSeen = now
		return v.limiter
	}

	return func(ctx *gin.Context) {
		ip := ctx.ClientIP()
		if !getLimiter(ip).Allow() {
			ctx.AbortWithStatusJSON(http.StatusTooManyRequests, models.ErrorResponse{
				Error: "rate limit exceeded",
				Code:  http.StatusTooManyRequests,
			})
			return
		}
		ctx.Next()
	}
}
