-- Current position per user per fund.
with positions as (

    select
        user_id,
        fund_key,
        sum(direction * units)                                    as units_held,
        sum(amount_pkr) filter (where txn_type = 'buy')           as invested_pkr,
        coalesce(sum(amount_pkr) filter (where txn_type = 'sell'), 0) as withdrawn_pkr,
        min(txn_date)                                             as first_txn_date,
        bool_or(is_approximate)                                   as has_approximate_units,
        count(*)                                                  as n_transactions
    from {{ ref('vw_portfolio_transactions') }}
    where units is not null
    group by user_id, fund_key

)

select
    p.user_id,
    p.fund_key,
    f.fund_name,
    f.category,
    p.units_held,
    coalesce(p.invested_pkr, 0)                                   as invested_pkr,
    p.withdrawn_pkr,
    perf.latest_nav_date,
    d.sell_price_rs                                               as latest_price_rs,
    greatest(p.units_held, 0) * d.sell_price_rs                   as current_value_pkr,
    greatest(p.units_held, 0) * d.sell_price_rs + p.withdrawn_pkr - coalesce(p.invested_pkr, 0) as gain_pkr,
    p.first_txn_date,
    p.has_approximate_units,
    p.n_transactions
from positions p
join {{ ref('dim_fund') }} f on f.fund_key = p.fund_key and f.is_current
join {{ ref('mart_fund_performance') }} perf on perf.fund_key = p.fund_key
join {{ ref('fct_nav') }} d on d.fund_key = p.fund_key and d.nav_date = perf.latest_nav_date
