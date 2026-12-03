-- "What to add next?" messages from the site's suggestion box. Idempotent.
-- Read back as plain text at /admin/suggestions.txt (admins only).
create table if not exists app.suggestions (
    suggestion_id bigint generated always as identity primary key,
    name          text not null check (length(name) between 1 and 60),
    from_where    text check (length(from_where) <= 80),
    message       text not null check (length(message) between 3 and 1000),
    created_at    timestamptz not null default now()
);
