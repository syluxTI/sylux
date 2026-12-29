package middleware

import (
	"context"
	"errors"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/httpx"
)

func Timeout(d time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		if d <= 0 {
			c.Next()
			return
		}

		ctx, cancel := context.WithTimeout(c.Request.Context(), d)
		defer cancel()

		c.Request = c.Request.WithContext(ctx)
		c.Next()

		if !errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return
		}
		if c.Writer.Written() {
			return
		}
		httpx.Fail(c, httpx.Unavailable(
			"A requisição excedeu o tempo limite de processamento.",
			ctx.Err(),
		))
	}
}
