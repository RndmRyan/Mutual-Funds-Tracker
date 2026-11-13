-- Long format: one row per fund per return window, ranked overall and within category.
with unpivoted as (

    {% for code in ['1m', '3m', '6m', '1y', 'ytd'] %}
    select fund_key, fund_name, category, latest_nav_date, '{{ code }}' as return_window,
           ret_{{ code }} as return_value, annual_volatility, sharpe_1y
    from {{ ref('mart_fund_performance') }}
    where is_active and ret_{{ code }} is not null
    {% if not loop.last %}union all{% endif %}
    {% endfor %}

)

select
    *,
    rank() over (partition by return_window order by return_value desc)            as rank_overall,
    rank() over (partition by return_window, category order by return_value desc)  as rank_in_category
from unpivoted
