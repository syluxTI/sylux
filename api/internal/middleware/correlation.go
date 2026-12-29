package middleware

import (
	"strings"
	"unicode"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

const maxCorrelationLength = 128

func Correlation() gin.HandlerFunc {
	return func(c *gin.Context) {
		id := sanitizeCorrelationID(c.GetHeader(httpx.CorrelationHeader))
		if id == "" {
			id = httpx.NewCorrelationID()
		}
		httpx.SetCorrelationID(c, id)
		c.Header(httpx.CorrelationHeader, id)
		c.Next()
	}
}

func sanitizeCorrelationID(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || len(trimmed) > maxCorrelationLength {
		return ""
	}
	for _, r := range trimmed {
		if r > unicode.MaxASCII {
			return ""
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			continue
		}
		if r == '-' || r == '_' || r == '.' || r == ':' {
			continue
		}
		return ""
	}
	return trimmed
}
