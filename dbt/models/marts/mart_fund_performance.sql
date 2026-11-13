-- One row per fund: latest price, trailing returns, risk and a Sharpe-style score.
-- Returns are *price* returns: they do not add back dividends/distributions.
{% set windows = {
    'ret_1m':  "l.nav_date - interval '1 month'",
    'ret_3m':  "l.nav_date - interval '3 months'",
    'ret_6m':  "l.nav_date - interval '6 months'",
    'ret_1y':  "l.nav_date - interval '1 year'",
    'ret_ytd': "date_trunc('year', l.nav_date) - interval '1 day'",
} %}

with latest as (

    select distinct on (fund_key) fund_key, nav_date, nav_rs
    from {{ ref('fct_nav') }}
    order by fund_key, nav_date desc

),

history as (

    select
        fund_key,
        min(nav_date)  as first_nav_date,
        count(*)       as n_observations
    from {{ ref('fct_nav') }}
    group by fund_key

),

first_nav as (

    select distinct on (fund_key) fund_key, nav_rs as first_nav_rs
    from {{ ref('fct_nav') }}
    order by fund_key, nav_date

),

risk as (

    -- Volatility from true next-business-day moves in the last year only.
    select
        n.fund_key,
        count(*) filter (where n.is_consecutive)                          as n_daily_returns,
        stddev_samp(n.daily_return) filter (where n.is_consecutive)       as daily_vol
    from {{ ref('fct_nav') }} n
    join latest l using (fund_key)
    where n.nav_date > l.nav_date - interval '1 year'
    group by n.fund_key

),

drawdown as (

    select fund_key, min(nav_rs / running_max - 1) as max_drawdown
    from (
        select fund_key, nav_rs,
               max(nav_rs) over (partition by fund_key order by nav_date) as running_max
        from {{ ref('fct_nav') }}
    ) x
    group by fund_key

),

rf as (

    select annual_rate_pct / 100.0 as risk_free_rate
    from {{ ref('risk_free_rate') }}
    order by effective_date desc
    limit 1

),

returns as (

    select
        l.fund_key
        {% for name, start_expr in windows.items() %}
        -- only when a price exists within a week of the window start
        , (select l.nav_rs / d.nav_rs - 1
           from {{ ref('fct_nav_daily') }} d
           where d.fund_key = l.fund_key
             and d.nav_date = ({{ start_expr }})::date
             and d.days_stale <= 7) as {{ name }}
        {% endfor %}
    from latest l

)

select
    f.fund_key,
    f.fund_name,
    f.category,
    f.fund_group,
    f.launch_date,
    l.nav_date                                              as latest_nav_date,
    l.nav_rs                                                as latest_nav_rs,
    h.first_nav_date,
    h.n_observations,
    l.nav_date >= (select max(nav_date) from latest) - 10   as is_active,
    r.ret_1m, r.ret_3m, r.ret_6m, r.ret_1y, r.ret_ytd,
    (l.nav_rs / fn.first_nav_rs - 1)                        as ret_since_tracked,
    case when k.n_daily_returns >= 20 then k.daily_vol * sqrt(252) end as annual_volatility,
    d.max_drawdown,
    rf.risk_free_rate,
    case
        when k.n_daily_returns >= 20 and k.daily_vol > 0 and r.ret_1y is not null
        then (r.ret_1y - rf.risk_free_rate) / (k.daily_vol * sqrt(252))
    end                                                     as sharpe_1y
from latest l
join {{ ref('dim_fund') }} f on f.fund_key = l.fund_key and f.is_current
join history h   on h.fund_key = l.fund_key
join first_nav fn on fn.fund_key = l.fund_key
join returns r   on r.fund_key = l.fund_key
left join risk k on k.fund_key = l.fund_key
left join drawdown d on d.fund_key = l.fund_key
cross join rf
