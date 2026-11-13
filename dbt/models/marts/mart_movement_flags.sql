-- "Did this fund move unusually?" - today's move against the fund's own typical
-- daily range (std-dev of its previous 60 business-day moves). Descriptive only.
with moves as (

    select
        fund_key, nav_date, nav_rs, daily_return,
        stddev_samp(daily_return) over w as typical_range,
        count(daily_return)       over w as n_prior
    from {{ ref('fct_nav') }}
    where is_consecutive
    window w as (partition by fund_key order by nav_date rows between 60 preceding and 1 preceding)

)

select
    m.fund_key,
    f.fund_name,
    f.category,
    m.nav_date,
    m.nav_rs,
    m.daily_return,
    m.typical_range,
    case when m.n_prior >= 20 and m.typical_range > 0 then m.daily_return / m.typical_range end as z_score,
    coalesce(
        m.n_prior >= 20 and m.typical_range > 0
        and abs(m.daily_return / m.typical_range) >= {{ var('unusual_move_z') }},
        false
    ) as is_unusual
from moves m
join {{ ref('dim_fund') }} f on f.fund_key = m.fund_key and f.is_current
where m.nav_date >= (select max(nav_date) from {{ ref('fct_nav') }}) - 30
