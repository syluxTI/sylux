create table if not exists platform_settings (
    group_key text primary key
        check (group_key in ('platform', 'cache', 'session', 'rateLimit', 'retention', 'processing', 'observability')),
    value jsonb not null,
    updated_at timestamptz not null default now(),
    updated_by text
);

create index if not exists platform_settings_updated_at_idx
    on platform_settings (updated_at desc);

create table if not exists integrations (
    id text primary key
        check (id in ('aquiles', 'loopgate', 'horsepass', 'postgres', 'redis', 'worker')),
    kind text not null
        check (kind in ('product', 'infrastructure')),
    display_name text not null,
    base_url text,
    configured boolean not null default false,
    last_checked_at timestamptz,
    last_sync_at timestamptz,
    last_state text
        check (last_state is null or last_state in ('unconfigured', 'checking', 'online', 'degraded', 'offline')),
    last_latency_ms int
        check (last_latency_ms is null or last_latency_ms >= 0),
    version text,
    updated_at timestamptz not null default now()
);

create index if not exists integrations_kind_idx
    on integrations (kind, id);

create index if not exists integrations_configured_idx
    on integrations (configured);

create index if not exists integrations_last_checked_at_idx
    on integrations (last_checked_at desc);

create table if not exists integration_secrets (
    integration_id text not null references integrations (id) on delete cascade,
    key text not null,
    value_encrypted bytea not null,
    updated_at timestamptz not null default now(),
    primary key (integration_id, key)
);

create index if not exists integration_secrets_updated_at_idx
    on integration_secrets (updated_at desc);

insert into integrations (id, kind, display_name, configured, last_state)
values
    ('aquiles', 'product', 'Aquiles', false, 'unconfigured'),
    ('loopgate', 'product', 'Loopgate', false, 'unconfigured'),
    ('horsepass', 'product', 'Horsepass', false, 'unconfigured'),
    ('postgres', 'infrastructure', 'PostgreSQL', false, 'unconfigured'),
    ('redis', 'infrastructure', 'Redis', false, 'unconfigured'),
    ('worker', 'infrastructure', 'Worker', false, 'unconfigured')
on conflict (id) do nothing;
