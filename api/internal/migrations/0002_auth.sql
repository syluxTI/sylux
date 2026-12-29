create extension if not exists pgcrypto;

create table if not exists admin_sessions (
    id uuid primary key default gen_random_uuid(),
    token_hash text not null unique,
    created_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now(),
    expires_at timestamptz not null,
    revoked_at timestamptz,
    ip inet,
    user_agent text,
    constraint admin_sessions_expires_after_created check (expires_at > created_at)
);

create index if not exists admin_sessions_expires_at_idx on admin_sessions (expires_at);
create index if not exists admin_sessions_revoked_at_idx on admin_sessions (revoked_at);

create table if not exists auth_events (
    id uuid primary key default gen_random_uuid(),
    kind text not null,
    occurred_at timestamptz not null default now(),
    ip inet,
    user_agent text,
    reason text,
    correlation_id uuid,
    session_id uuid references admin_sessions (id) on delete set null,
    constraint auth_events_kind_check check (
        kind in ('login', 'logout', 'failure', 'lockout', 'revocation', 'rotation')
    )
);

create index if not exists auth_events_occurred_at_idx on auth_events (occurred_at desc);
create index if not exists auth_events_kind_idx on auth_events (kind);

create table if not exists auth_throttle (
    chave text primary key,
    tentativas integer not null default 0,
    primeira_em timestamptz not null default now(),
    bloqueado_ate timestamptz,
    constraint auth_throttle_tentativas_nao_negativas check (tentativas >= 0)
);

create index if not exists auth_throttle_bloqueado_ate_idx on auth_throttle (bloqueado_ate);
