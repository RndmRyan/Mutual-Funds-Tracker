-- Calendar-complete price series: every fund x every day, carrying the last known
-- price forward over weekends, holidays and missing sheets. `is_observed` and
-- `days_stale` keep it honest about which rows are real observations.
with bounds as (

    select fund_key, min(nav_date) as first_date from {{ ref('fct_nav') }} group by fund_key

),

spine as (

    select b.fund_key, d::date as nav_date
    from bounds b
    cross join lateral generate_series(
        b.first_date, (select max(nav_date) from {{ ref('fct_nav') }}), interval '1 day'
    ) d

),

joined as (

    select
        s.fund_key,
        s.nav_date,
        n.nav_rs, n.buy_price_rs, n.sell_price_rs,
        n.nav_date as observed_date,
        count(n.nav_date) over (partition by s.fund_key order by s.nav_date) as grp
    from spine s
    left join {{ ref('fct_nav') }} n using (fund_key, nav_date)

)

select
    fund_key,
    nav_date,
    first_value(nav_rs)        over w                as nav_rs,
    first_value(buy_price_rs)  over w                as buy_price_rs,
    first_value(sell_price_rs) over w                as sell_price_rs,
    observed_date is not null                        as is_observed,
    nav_date - first_value(observed_date) over w     as days_stale
from joined
window w as (partition by fund_key, grp order by nav_date)
