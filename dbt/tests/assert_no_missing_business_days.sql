-- Flags holes in the recent series: an active fund with no price for more than a
-- long weekend. Warn only - history before the daily job started is naturally sparse.
{{ config(severity='warn') }}
select fund_key, prev_nav_date, nav_date, days_since_prev
from {{ ref('fct_nav') }}
where days_since_prev > 5
  and nav_date >= (select max(nav_date) from {{ ref('fct_nav') }}) - 90
