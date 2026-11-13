-- Slowly changing dimension, type 2.
-- Built with gaps-and-islands over the price history rather than a dbt snapshot:
-- a snapshot stamps changes with the time dbt happened to run, which is wrong for
-- back-filled history. This derives each version's validity from the data itself,
-- so the result is identical no matter when or how often the pipeline runs.
with observed as (

    select
        fund_key, nav_date, fund_name, category, fund_group, launch_date,
        md5(concat_ws('|', fund_name, category, coalesce(fund_group, ''))) as attr_hash
    from {{ ref('stg_nav_quotes') }}

),

flagged as (

    select
        *,
        case
            when attr_hash is distinct from lag(attr_hash) over (partition by fund_key order by nav_date)
            then 1 else 0
        end as is_change
    from observed

),

versioned as (

    select *, sum(is_change) over (partition by fund_key order by nav_date) as version_num
    from flagged

),

versions as (

    select
        fund_key,
        version_num,
        min(nav_date)                       as valid_from,
        max(fund_name)                      as fund_name,
        max(category)                       as category,
        max(fund_group)                     as fund_group,
        min(launch_date)                    as launch_date
    from versioned
    group by fund_key, version_num

)

select
    md5(fund_key || '|' || version_num::text)                                         as fund_sk,
    fund_key,
    fund_name,
    category,
    fund_group,
    launch_date,
    valid_from,
    (lead(valid_from) over (partition by fund_key order by valid_from) - 1)           as valid_to,
    lead(valid_from) over (partition by fund_key order by valid_from) is null         as is_current
from versions
