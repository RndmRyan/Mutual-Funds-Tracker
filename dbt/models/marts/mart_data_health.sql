-- A view on purpose: staleness must keep counting up even if the pipeline stops running.
{{ config(materialized='view') }}

with latest as (

    select
        max(statement_date)      as latest_statement_date,
        max(nav_date)            as latest_nav_date,
        max(statement_loaded_at) as last_loaded_at
    from {{ ref('stg_nav_quotes') }}

),

today as (

    select (now() at time zone '{{ var("local_timezone") }}')::date as local_today

)

select
    l.latest_statement_date,
    l.latest_nav_date,
    l.last_loaded_at,
    (select count(*) from {{ ref('stg_nav_quotes') }} s
      where s.statement_date = l.latest_statement_date)                          as funds_in_latest_statement,
    (select count(distinct fund_key) from {{ ref('stg_nav_quotes') }})           as funds_tracked,
    (select count(distinct nav_date) from {{ ref('stg_nav_quotes') }})           as price_dates_tracked,
    t.local_today,
    (select count(*)
       from generate_series(l.latest_statement_date + 1, t.local_today, interval '1 day') d
      where extract(isodow from d) < 6)::int                                     as business_days_stale,
    coalesce(
        (select count(*)
           from generate_series(l.latest_statement_date + 1, t.local_today, interval '1 day') d
          where extract(isodow from d) < 6) <= {{ var('freshness_business_days') }},
        false
    )                                                                            as is_fresh
from latest l
cross join today t
where l.latest_statement_date is not null
