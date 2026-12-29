package security

import (
	"context"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/syluxTI/sylux-api/internal/auth"
	"github.com/syluxTI/sylux-api/internal/httpx"
)

func (m *Module) readPosture(c *gin.Context) {
	ctx := c.Request.Context()

	posture := SecurityPosture{
		HTTPSEnforced:    m.cfg.TLSEnforced,
		CookieSecure:     boolPointer(m.cfg.CookieSecure),
		CookieHTTPOnly:   boolPointer(m.cfg.CookieHTTPOnly),
		CSRFProtection:   boolPointer(m.csrf != nil && m.csrf.Active()),
		CORSOrigins:      effectiveOrigins(m.cfg),
		LeastPrivilegeDB: m.leastPrivilegeDB(ctx),
		SecretsRotatedAt: m.lastRotation(ctx),
	}

	if algorithm := m.cfg.PasswordHashAlgorithm(); algorithm != "" {
		value := algorithm
		posture.PasswordHash = &value
	}

	if sameSite := m.cfg.SameSiteLabel(); sameSite != "" {
		value := sameSite
		posture.CookieSameSite = &value
	}

	httpx.OK(c, posture)
}

func (m *Module) leastPrivilegeDB(ctx context.Context) *bool {
	const query = `select r.rolsuper, r.rolcreatedb
from pg_roles r
where r.rolname = current_user`

	var superuser, createDB bool
	if err := m.pool.QueryRow(ctx, query).Scan(&superuser, &createDB); err != nil {
		return nil
	}
	return boolPointer(!superuser && !createDB)
}

func (m *Module) lastRotation(ctx context.Context) *string {
	rotated, err := m.events.LastRotationAt(ctx)
	if err != nil || rotated == nil {
		return nil
	}
	value := rotated.Format(time.RFC3339)
	return &value
}

func effectiveOrigins(cfg auth.Config) []string {
	origins := make([]string, 0, len(cfg.AllowedOrigins))
	origins = append(origins, cfg.AllowedOrigins...)
	return origins
}

func boolPointer(value bool) *bool {
	out := value
	return &out
}
