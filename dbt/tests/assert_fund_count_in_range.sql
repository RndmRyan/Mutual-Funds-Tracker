-- A statement that parsed to far fewer / more funds than usual is a broken parse.
select statement_id, count(*) as n_funds
from {{ source('raw', 'nav_quotes') }}
group by statement_id
having count(*) not between 30 and 80
