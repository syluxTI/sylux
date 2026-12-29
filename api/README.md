# sylux-api

Backend HTTP do hub administrativo Sylux. Go 1.25 + Gin, PostgreSQL via `pgxpool`, Redis opcional
como cache-aside, deploy em contêiner no Railway.

O frontend Angular (`sylux/src/app/hub`) é a fonte de verdade do contrato JSON: todo campo de
resposta existe porque uma interface TypeScript do hub o declara.

## Superfície da API

- `GET /healthz` — liveness. Não toca banco nem cache. Sempre `200` enquanto o processo responde.
- `GET /readyz` — readiness. Verifica PostgreSQL e, quando habilitado, Redis. `200` quando pronto,
  `503` quando não. Componente ausente de `checks` é componente **não configurado** — nunca é
  reportado como saudável.
- `/v1/**` — módulos de domínio (autenticação, auditoria, configurações, integrações, segurança,
  produtos, dashboard), registrados pelos respectivos módulos através da interface `Module`.

Resposta de `/healthz`:

```json
{ "status": "ok", "version": "1.0.0", "uptimeSeconds": 931 }
```

Resposta de `/readyz` com banco e cache configurados e saudáveis:

```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptimeSeconds": 931,
  "checkedAt": "2026-12-17T18:04:11Z",
  "checks": {
    "database": { "status": "ok", "latencyMs": 4, "detail": null, "version": "16.4" },
    "cache": { "status": "ok", "latencyMs": 2, "detail": null, "version": null }
  },
  "unconfigured": ["worker"]
}
```

Sem `REDIS_URL` o processo sobe normalmente, `cache` sai de `checks`, entra em `unconfigured`, e o
hub mostra o cache como "Não configurado". Redis configurado mas fora do ar vira
`status: "degraded"` com `checks.cache.status: "down"` e HTTP `200` — o cache é dispensável. Banco
fora do ar ou ausente vira `status: "down"` e HTTP `503`.

Não existe processo de worker neste serviço, então `worker` aparece sempre em `unconfigured`.

## Como rodar local

Pré-requisitos: Go 1.25, PostgreSQL acessível e, opcionalmente, Redis.

```bash
cp .env.example .env
go mod tidy
go run ./cmd/api
```

Sem `DATABASE_URL` o processo ainda sobe em `development` (útil para inspecionar rotas), mas
`/readyz` responde `503` e reporta o banco como não configurado. Em `production` a ausência de
`DATABASE_URL`, `SYLUX_ADMIN_PASSWORD_HASH` ou `SYLUX_SESSION_SECRET` derruba a subida com
mensagem nomeando a variável.

As migrações em `internal/migrations/*.sql` são embarcadas com `go:embed` e aplicadas na subida,
em ordem lexicográfica, cada uma em transação, sob `pg_advisory_lock`. A tabela `schema_migrations`
guarda versão, data e checksum; se o conteúdo de uma migração já aplicada mudar, a subida falha.

## Deploy no Railway

1. Crie o serviço apontando para este repositório. O `railway.json` já define builder `DOCKERFILE`,
   healthcheck em `/healthz` e política de restart `ON_FAILURE`.
2. Adicione o PostgreSQL gerenciado e referencie `DATABASE_URL` no serviço. Adicione Redis apenas
   se quiser cache — a ausência de `REDIS_URL` é estado válido.
3. Configure as variáveis obrigatórias de produção: `SYLUX_ENV=production`,
   `SYLUX_ADMIN_PASSWORD_HASH`, `SYLUX_SESSION_SECRET` e `SYLUX_CORS_ORIGINS`.
4. `PORT` é injetado pelo Railway; o binário escuta nele.
5. Atrás do proxy do Railway, defina `SYLUX_TRUSTED_PROXIES` se quiser restringir quais proxies
   podem informar o IP de origem.

A imagem final é `gcr.io/distroless/static-debian12:nonroot`, sem shell e sem root, com o binário
estático compilado com `CGO_ENABLED=0` e `-ldflags="-s -w -X main.version=..."`.

## Variáveis de ambiente

| Variável | Obrigatória | Padrão | Função |
| --- | --- | --- | --- |
| `PORT` | não | `8080` | Porta HTTP. O Railway injeta. |
| `SYLUX_ENV` | não | `development` | `development`, `staging` ou `production`. Em produção as obrigatórias são exigidas e o cookie de sessão exige HTTPS. |
| `SYLUX_LOG_LEVEL` | não | `info` | `debug`, `info`, `warn` ou `error`. |
| `SYLUX_VERSION` | não | valor do build | Versão reportada em `/healthz` e `/readyz`. Sem ela, vale o que o build injetou. |
| `DATABASE_URL` | em produção | — | DSN do PostgreSQL. |
| `REDIS_URL` | não | — | Ausente desliga o cache. Isso é estado válido. |
| `SYLUX_ADMIN_PASSWORD_HASH` | em produção | — | Hash Argon2id do administrador único, em formato PHC (`$argon2id$...`). |
| `SYLUX_SESSION_SECRET` | em produção | — | Segredo de assinatura do identificador de sessão. Mínimo de 32 caracteres. |
| `SYLUX_SESSION_TTL` | não | `12h` | Validade da sessão administrativa. |
| `SYLUX_COOKIE_NAME` | não | `sylux_session` | Nome do cookie de sessão. |
| `SYLUX_COOKIE_DOMAIN` | não | — | Domínio do cookie, quando API e hub vivem em subdomínios distintos. |
| `SYLUX_CORS_ORIGINS` | em produção | — | Origens permitidas, separadas por vírgula. Nenhuma origem configurada significa nenhuma origem aceita. |
| `SYLUX_DB_MAX_CONNS` | não | `10` | Máximo de conexões no pool. |
| `SYLUX_DB_MIN_CONNS` | não | `1` | Mínimo de conexões mantidas. |
| `SYLUX_DB_CONN_LIFETIME` | não | `1h` | Vida máxima de uma conexão. |
| `SYLUX_DB_CONN_IDLE_TIME` | não | `30m` | Tempo ocioso máximo de uma conexão. |
| `SYLUX_DB_HEALTHCHECK_PERIOD` | não | `1m` | Intervalo de verificação interna do pool. |
| `SYLUX_DB_CONNECT_TIMEOUT` | não | `10s` | Prazo para abrir conexão nova. |
| `SYLUX_CACHE_PREFIX` | não | `sylux` | Prefixo de todas as chaves no Redis. |
| `SYLUX_CACHE_TTL` | não | `60s` | TTL padrão quando o chamador não informa um. |
| `SYLUX_RATE_LIMIT_REQUESTS` | não | `120` | Requisições por janela, por IP e por rota. |
| `SYLUX_RATE_LIMIT_WINDOW` | não | `1m` | Janela do limitador. |
| `SYLUX_REQUEST_TIMEOUT` | não | `20s` | Prazo de processamento de cada requisição em `/v1`. |
| `SYLUX_READINESS_TIMEOUT` | não | `2s` | Prazo das verificações de `/readyz`. |
| `SYLUX_SHUTDOWN_TIMEOUT` | não | `20s` | Prazo para drenar conexões no desligamento. |
| `SYLUX_TRUSTED_PROXIES` | não | — | Lista de proxies confiáveis para resolver o IP de origem. Vazio mantém o padrão do Gin. |

## Observabilidade e limites

O log é estruturado em JSON por `log/slog`, uma linha por requisição com método, rota, status,
duração, bytes, IP e `correlationId`. Corpo de requisição, cabeçalhos `Cookie` e `Authorization` e
qualquer campo de senha nunca são logados. `/healthz` e `/readyz` são logados em `debug` para não
afogar o log com o polling do hub.

Toda requisição carrega `X-Correlation-ID`: o middleware aceita o valor do cliente quando ele é
seguro, gera um UUID quando ausente, e devolve o identificador no cabeçalho da resposta.

O limitador de requisições conta por IP e por rota com `golang.org/x/time/rate` e responde `429`
com `Retry-After`. O estado real de cada rota (janela, limite, pico consumido por um mesmo IP na
janela corrente, bloqueios e instante de reinício) fica disponível em
`middleware.(*RateLimiter).Snapshot()`, consumido pelo módulo de segurança.

## Pontos de ligação dos módulos

Cada módulo de domínio implementa `Module` (`Register(r *gin.RouterGroup)`) e é pendurado em `/v1`
por `registerModules` em `cmd/api/router.go`.

- `*db.Pool` embute `*pgxpool.Pool`, então serve direto como dependência de banco dos módulos
  (`Begin`, `Exec`, `Query`, `QueryRow`).
- `cache.Strings(store)` devolve a visão `GetString`/`SetString`/`Del` do mesmo cache, e
  `cache.AsBroadcaster(store)` devolve o publicador Redis apenas quando o cache está habilitado —
  com Redis desligado não existe publicador, e quem depende dele deve tratar a ausência.
- `middleware.(*RateLimiter).Snapshot()` devolve `[]RateLimitSnapshot` com os mesmos campos que o
  estado de limite consumido pelo módulo de segurança.
- `healthHandler.watch(nome, obrigatório, sonda)` registra um componente extra em `/readyz`
  (por exemplo o worker de outbox), que passa a aparecer em `checks` em vez de `unconfigured`.

## Desligamento

`SIGINT` e `SIGTERM` param a aceitação de novas conexões, aguardam as requisições em andamento até
`SYLUX_SHUTDOWN_TIMEOUT`, e então fecham o cliente Redis e o pool do PostgreSQL.
