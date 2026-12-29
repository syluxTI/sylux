package httpx

import (
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const (
	CorrelationHeader = "X-Correlation-ID"
	correlationKey    = "sylux.correlationId"
	sessionKey        = "sylux.session"
)

func SetCorrelationID(c *gin.Context, id string) {
	c.Set(correlationKey, id)
}

func CorrelationID(c *gin.Context) string {
	if value, ok := c.Get(correlationKey); ok {
		if id, ok := value.(string); ok && id != "" {
			return id
		}
	}
	return ""
}

func NewCorrelationID() string {
	return uuid.NewString()
}

func SetSession(c *gin.Context, session any) {
	c.Set(sessionKey, session)
}

func RawSession(c *gin.Context) (any, bool) {
	return c.Get(sessionKey)
}
