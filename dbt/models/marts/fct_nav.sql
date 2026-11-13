-- Fact: one observed price per fund per date, plus the move since the previous price.
with nav as (

    select
        fund_key, nav_date, nav_rs,
        coalesce(offer_rs, nav_rs)      as buy_price_rs,    -- what an investor pays (incl. front-end load)
        coalesce(repurchase_rs, nav_rs) as sell_price_rs,   -- what an investor receives
        nav_source, category, statement_id, statement_date,
        lag(nav_rs)   over (partition by fund_key order by nav_date) as prev_nav_rs,
        lag(nav_date) over (partition by fund_key order by nav_date) as prev_nav_date
    from {{ ref('stg_nav_quotes') }}

)

select
    fund_key,
    nav_date,
    nav_rs,
    buy_price_rs,
    sell_price_rs,
    nav_source,
    category,
    statement_id,
    statement_date,
    prev_nav_date,
    (nav_date - prev_nav_date)                       as days_since_prev,
    (nav_rs / nullif(prev_nav_rs, 0) - 1)            as daily_return,
    -- "consecutive" = next business day (a weekend or one holiday in between is fine).
    coalesce((nav_date - prev_nav_date) <= 4, false) as is_consecutive
from nav
