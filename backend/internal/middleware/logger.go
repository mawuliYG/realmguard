package middleware

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/yourorg/realmguard/backend/internal/models"
)

const RequestIDHeader = "X-Request-ID"

// RequestID ensures every request has an X-Request-ID header for log correlation.
func RequestID() gin.HandlerFunc {
	return func(ctx *gin.Context) {
		reqID := strings.TrimSpace(ctx.GetHeader(RequestIDHeader))
		if reqID == "" {
			reqID = uuid.NewString()
		}
		ctx.Set("requestId", reqID)
		ctx.Writer.Header().Set(RequestIDHeader, reqID)
		ctx.Next()
	}
}

// Logger uses Gin's structured log formatter including X-Request-ID, without logging request bodies or query strings.
func Logger() gin.HandlerFunc {
	return gin.LoggerWithFormatter(func(param gin.LogFormatterParams) string {
		reqID := ""
		if param.Keys != nil {
			if v, ok := param.Keys["requestId"].(string); ok {
				reqID = v
			}
		}
		return fmt.Sprintf("[GIN] %s | %3d | %13v | %15s | %-7s %s | req_id=%s\n",
			param.TimeStamp.Format("2006/01/02 - 15:04:05"),
			param.StatusCode,
			param.Latency,
			param.ClientIP,
			param.Method,
			param.Request.URL.EscapedPath(),
			reqID,
		)
	})
}

// BodySizeLimit wraps request bodies with http.MaxBytesReader to reject oversized payloads early.
func BodySizeLimit(maxBytes int64) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		if ctx.Request.Body != nil && maxBytes > 0 {
			if ctx.Request.ContentLength > maxBytes {
				ctx.AbortWithStatusJSON(http.StatusRequestEntityTooLarge, models.ErrorResponse{
					Error: "request body too large",
					Code:  http.StatusRequestEntityTooLarge,
				})
				return
			}
			ctx.Request.Body = http.MaxBytesReader(ctx.Writer, ctx.Request.Body, maxBytes)
		}
		ctx.Next()
	}
}
