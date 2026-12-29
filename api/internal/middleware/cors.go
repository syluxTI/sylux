package middleware

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

func CORS(origins []string) gin.HandlerFunc {
	allowed := make(map[string]struct{}, len(origins))
	for _, origin := range origins {
		trimmed := strings.ToLower(strings.TrimRight(strings.TrimSpace(origin), "/"))
		if trimmed != "" {
			allowed[trimmed] = struct{}{}
		}
	}

	return cors.New(cors.Config{
		AllowOriginFunc: func(origin string) bool {
			_, ok := allowed[strings.ToLower(strings.TrimRight(strings.TrimSpace(origin), "/"))]
			return ok
		},
		AllowMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodPatch,
			http.MethodDelete,
			http.MethodOptions,
		},
		AllowHeaders: []string{
			"Accept",
			"Authorization",
			"Content-Type",
			"Origin",
			"If-Match",
			"If-None-Match",
			httpx.CorrelationHeader,
		},
		ExposeHeaders: []string{
			"Content-Length",
			"Retry-After",
			"ETag",
			httpx.CorrelationHeader,
		},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	})
}
