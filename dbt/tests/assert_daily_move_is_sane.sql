-- A next-business-day move this large is almost always a misplaced decimal point.
-- Warn (not fail): a fund paying out a dividend legitimately drops its NAV.
{{ config(severity='warn') }}
select fund_key, nav_date, daily_return
from {{ ref('fct_nav') }}
where is_consecutive and abs(daily_return) > {{ var('max_daily_move') }}
