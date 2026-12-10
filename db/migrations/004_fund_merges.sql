-- Funds that Al Meezan renamed: the old key's prices are shown under the new key.
-- Raw data is never changed; dbt reads this table (rows with undone_at null are active).
-- Idempotent.
create table if not exists app.fund_merges (
    old_fund_key text primary key,
    new_fund_key text not null,
    merged_at    timestamptz not null default now(),
    merged_by    text,
    undone_at    timestamptz,
    check (old_fund_key <> new_fund_key)
);
