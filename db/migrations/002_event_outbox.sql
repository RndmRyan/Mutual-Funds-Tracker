-- Product-analytics events (which pages and features are used). Idempotent.
--
-- Transactional outbox: the web app only ever INSERTs one JSON event per row here, using the
-- database connection it already has. A relay in the StreamLens project publishes the rows to
-- Kafka and deletes them, so this table stays near-empty and the app needs no Kafka client
-- (which a serverless host could not keep connected anyway).
--
-- Privacy: events carry a keyed hash of the user id, never the id, name or email, and amounts
-- only as ranges. See web/lib/analytics.ts for the full list of what is recorded.
create table if not exists app.event_outbox (
    seq        bigint generated always as identity primary key,
    event      jsonb not null,
    created_at timestamptz not null default now()
);
