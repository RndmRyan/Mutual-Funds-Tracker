-- Clean layer: typed, named consistently, and exactly one row per fund per price date.
with quotes as (

    select
        q.statement_id,
        s.source                                             as statement_source,
        s.loaded_at                                          as statement_loaded_at,
        q.statement_date,
        nullif(trim(q.category), '')                         as category,
        nullif(trim(q.fund_group), '')                       as fund_group,
        trim(regexp_replace(q.fund_name, '\s+', ' ', 'g'))   as fund_name,
        q.launch_date,
        q.validity_date                                      as nav_date,
        q.repurchase_rs,
        q.offer_rs,
        q.nav_rs,
        q.nav_source,
        q.reported_returns
    from {{ source('raw', 'nav_quotes') }} q
    join {{ source('raw', 'statements') }} s using (statement_id)
    where s.parse_status = 'ok'
      and q.nav_rs > 0            -- drops placeholder rows printed with a 0.00 price
      and q.validity_date is not null

),

keyed as (

    -- original_key is what the printed name resolves to; fund_key is where the price is
    -- shown, after any active merge (an old name folded into a newer fund).
    select
        coalesce(m.new_fund_key, k.original_key) as fund_key,
        k.original_key,
        q.*
    from quotes q
    left join {{ ref('fund_aliases') }} a on lower(a.alias_name) = lower(q.fund_name)
    cross join lateral (
        select coalesce(
            a.fund_key,
            trim(both '-' from regexp_replace(lower(q.fund_name), '[^a-z0-9]+', '-', 'g'))
        ) as original_key
    ) k
    left join {{ source('app', 'fund_merges') }} m
        on m.old_fund_key = k.original_key and m.undone_at is null

),

ranked as (

    -- The same price can be printed in two statements (a fund's validity date can lag
    -- the email by a day). Keep the most recent printing. If a merged fund and its target
    -- both have a price on one date, the target's own price wins.
    select
        *,
        row_number() over (
            partition by fund_key, nav_date
            order by (original_key = fund_key) desc,
                     statement_date desc nulls last, statement_loaded_at desc, statement_id
        ) as rn
    from keyed

)

select
    fund_key, fund_name, category, fund_group, launch_date, nav_date,
    nav_rs, repurchase_rs, offer_rs, nav_source, reported_returns,
    statement_id, statement_date, statement_source, statement_loaded_at
from ranked
where rn = 1
