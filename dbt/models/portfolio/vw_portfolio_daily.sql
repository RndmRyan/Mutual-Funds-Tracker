-- Portfolio value through time: for every day, units held so far x that day's price,
-- next to the net money put in. One row per user per fund per day.
select
    t.user_id,
    t.fund_key,
    d.nav_date,
    sum(t.direction * t.units)                                          as units_held,
    greatest(sum(t.direction * t.units), 0) * max(d.sell_price_rs)      as value_pkr,
    sum(t.direction * t.amount_pkr)                                     as net_invested_pkr
from {{ ref('vw_portfolio_transactions') }} t
join {{ ref('fct_nav_daily') }} d
  on d.fund_key = t.fund_key
 and d.nav_date >= t.txn_date
where t.units is not null
group by t.user_id, t.fund_key, d.nav_date
