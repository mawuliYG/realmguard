package middleware

import (
	"crypto/sha256"
	"crypto/subtle"
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/yourorg/realmguard/backend/internal/models"
)

var publishTokenPattern = regexp.MustCompile(`^[A-Za-z0-9._~+/-]{32,}=*$`)

// RegistryPublishAuthorization guards signing before the handler reads the request.
func RegistryPublishAuthorization(token string) (gin.HandlerFunc, bool) {
	configured := publishTokenPattern.MatchString(token)
	expected := sha256.Sum256([]byte(token))
	return func(c *gin.Context) {
		if !configured {
			c.AbortWithStatusJSON(http.StatusForbidden, models.ErrorResponse{
				Error: "Registry publishing is disabled",
				Code:  http.StatusForbidden,
			})
			return
		}

		headers := c.Request.Header.Values("Authorization")
		if len(headers) == 1 {
			scheme, supplied, ok := strings.Cut(headers[0], " ")
			if ok && strings.EqualFold(scheme, "Bearer") {
				digest := sha256.Sum256([]byte(supplied))
				if subtle.ConstantTimeCompare(digest[:], expected[:]) == 1 {
					c.Request.Header.Del("Authorization")
					c.Next()
					return
				}
			}
		}

		c.Header("WWW-Authenticate", `Bearer realm="realmguard-registry"`)
		c.AbortWithStatusJSON(http.StatusUnauthorized, models.ErrorResponse{
			Error: "Registry publish authorization required",
			Code:  http.StatusUnauthorized,
		})
	}, configured
}
