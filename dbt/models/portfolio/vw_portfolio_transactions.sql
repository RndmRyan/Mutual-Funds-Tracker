-- Each user transaction priced against the warehouse: how many units it bought/sold.
-- Buys are priced at the offer price, sells at the repurchase price. If the user
-- typed the exact units from their account statement, that always wins.
select
    t.transaction_id,
    t.user_id,
    coalesce(m.new_fund_key, t.fund_key)                   as fund_key,
    t.txn_type,
    t.txn_date,
    t.amount_pkr,
    t.note,
    t.created_at,
    p.nav_date                                             as price_date,
    case when t.txn_type = 'buy' then p.buy_price_rs else p.sell_price_rs end as price_rs,
    t.units is not null                                    as units_are_exact,
    -- no price within 5 days of the transaction -> the unit estimate is rough
    (t.units is null and abs(p.nav_date - t.txn_date) > 5) as is_approximate,
    coalesce(
        t.units,
        t.amount_pkr / nullif(case when t.txn_type = 'buy' then p.buy_price_rs else p.sell_price_rs end, 0)
    )                                                      as units,
    case when t.txn_type = 'buy' then 1 else -1 end        as direction
from {{ source('app', 'transactions') }} t
left join {{ source('app', 'fund_merges') }} m
  on m.old_fund_key = t.fund_key and m.undone_at is null
left join lateral (
    -- price on the day, else the latest earlier one, else the earliest later one
    select n.nav_date, n.buy_price_rs, n.sell_price_rs
    from {{ ref('fct_nav') }} n
    where n.fund_key = coalesce(m.new_fund_key, t.fund_key)
    order by (n.nav_date > t.txn_date), abs(n.nav_date - t.txn_date)
    limit 1
) p on true
