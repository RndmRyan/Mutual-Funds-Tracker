-- InvestOptics warehouse bootstrap. Idempotent: safe to run on every pipeline start.
-- Schemas:  raw  = immutable landing zone      app = user-owned OLTP data
--           ml   = model outputs               analytics* = built by dbt
create schema if not exists raw;
create schema if not exists app;
create schema if not exists ml;

-- One row per source document, keyed by a content hash so reloading is a no-op.
create table if not exists raw.statements (
    statement_id   text primary key,              -- sha256 of the raw content
    source         text not null,                 -- gmail_imap | gmail_pdf | csv | synthetic
    statement_date date,
    message_id     text,
    received_at    timestamptz,
    raw_content    bytea not null,                -- untouched original, enables re-parsing
    parse_status   text not null default 'ok',    -- ok | failed
    parse_error    text,
    loaded_at      timestamptz not null default now()
);
create index if not exists statements_message_id_idx on raw.statements (message_id);

-- Parsed rows exactly as printed in the statement. No cleaning happens here.
create table if not exists raw.nav_quotes (
    statement_id     text not null references raw.statements (statement_id) on delete cascade,
    row_num          int  not null,
    statement_date   date,
    category         text,
    fund_group       text,
    fund_name        text,
    launch_date      date,
    validity_date    date,
    repurchase_rs    numeric(18, 4),
    offer_rs         numeric(18, 4),
    nav_rs           numeric(18, 4),
    nav_source       text,
    load_marker      text,
    fund_note_marker text,
    reported_returns jsonb not null default '{}'::jsonb,
    loaded_at        timestamptz not null default now(),
    primary key (statement_id, row_num)
);

create table if not exists raw.pipeline_runs (
    run_id      bigint generated always as identity primary key,
    job         text not null,
    started_at  timestamptz not null default now(),
    finished_at timestamptz,
    status      text not null default 'running',  -- running | ok | failed
    detail      jsonb not null default '{}'::jsonb
);

create table if not exists app.users (
    user_id      uuid primary key default gen_random_uuid(),
    provider     text not null,
    provider_sub text not null,
    email        text,
    name         text,
    created_at   timestamptz not null default now(),
    unique (provider, provider_sub)
);

-- A user's own record of money put in / taken out. `units` is optional: when the
-- user knows the exact units from their account statement it overrides the estimate.
create table if not exists app.transactions (
    transaction_id uuid primary key default gen_random_uuid(),
    user_id        uuid not null references app.users (user_id) on delete cascade,
    fund_key       text not null,
    txn_type       text not null check (txn_type in ('buy', 'sell')),
    txn_date       date not null,
    amount_pkr     numeric(18, 2) not null check (amount_pkr > 0),
    units          numeric(18, 4) check (units is null or units > 0),
    note           text,
    created_at     timestamptz not null default now()
);
create index if not exists transactions_user_idx on app.transactions (user_id, txn_date);

create table if not exists ml.nav_forecasts (
    fund_key      text not null,
    as_of_date    date not null,
    horizon_days  int  not null,
    target_date   date not null,
    nav_as_of     numeric(18, 4) not null,
    nav_p10       numeric(18, 4) not null,
    nav_p50       numeric(18, 4) not null,
    nav_p90       numeric(18, 4) not null,
    model_version text not null,
    created_at    timestamptz not null default now(),
    primary key (fund_key, as_of_date, horizon_days)
);

-- Honest scorecard for the model: out-of-sample error vs a "no change" baseline.
create table if not exists ml.forecast_backtests (
    model_version text not null,
    horizon_days  int  not null,
    trained_at    timestamptz not null default now(),
    status        text not null,                  -- trained | skipped
    reason        text,
    n_train       int,
    n_test        int,
    mae_model     double precision,
    mae_naive     double precision,
    coverage_80   double precision,
    primary key (model_version, horizon_days, trained_at)
);
