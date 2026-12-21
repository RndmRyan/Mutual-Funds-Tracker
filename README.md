# InvestOptics — Mutual Funds Tracker

Track what your mutual fund investments are actually worth over time.

An asset manager emails one price sheet per business day: today's prices only, no history.
InvestOptics turns that email into a validated price history, performance analytics, and a
personal portfolio view where you enter what you invested and when, and see how it grew.

> **Educational project. Not financial advice.** It reports publicly disclosed fund prices and
> simple statistics. The forecast is an experiment in applied statistics and is labelled as such
> everywhere it appears. Nothing here recommends buying or selling anything.

## Architecture

```mermaid
flowchart LR
    subgraph Source
        M[Daily price email]
    end
    subgraph "GitHub Actions (scheduled orchestrator)"
        E[Extract<br/>Python, IMAP read-only]
        L[Load raw<br/>idempotent, content-hashed]
        T[Transform + test<br/>dbt build]
        F[Forecast<br/>scikit-learn]
        A[Alerts<br/>Telegram]
    end
    subgraph "Postgres (Neon)"
        R[(raw)]
        S[(analytics_staging)]
        K[(analytics marts)]
        U[(app: users, transactions)]
        ML[(ml)]
    end
    W[Next.js on Vercel<br/>optional Google sign-in]

    M --> E --> L --> R --> T --> S --> K
    K --> F --> ML
    K --> A
    U --> K
    K --> W
    ML --> W
    W --> U
```

It is **ELT**: statements are landed untouched, and all cleaning and business logic happens
inside the warehouse in dbt.

| Layer | Schema | What it holds |
|---|---|---|
| Raw | `raw` | The original email/file bytes plus the rows exactly as printed. Immutable. |
| Clean | `analytics_staging` | Typed, one row per fund per price date. |
| Curated | `analytics` | `dim_fund` (SCD type 2), `fct_nav`, `fct_nav_daily`, performance, leaderboard, movement flags, data health, live portfolio views. |
| App | `app` | Users, the transactions they enter, and the usage-event outbox. |
| Product | `product` | Usage KPIs and insights, written by StreamLens, read by `/admin`. |
| ML | `ml` | Forecast ranges and the model's back-test scorecard. |

## Stack, and why

| Job | Tool | Why |
|---|---|---|
| Extract | Python `imaplib` | Standard library, read-only, one mailbox. No paid inbox API needed. |
| Parse | BeautifulSoup (email HTML), pdfplumber (saved printouts) | Columns are found by header text, so reordered columns do not break it. |
| Warehouse | PostgreSQL on Neon | Real client/server warehouse, serverless, connects natively to Vercel. |
| Transform + tests | dbt Core | Version-controlled SQL with tests, docs and lineage. |
| Orchestration | GitHub Actions schedule | Retries, logs, secrets and manual backfill with no server to keep alive. |
| ML | scikit-learn | Gradient-boosted quantile regression, back-tested out of sample. |
| Web | Next.js + TypeScript on Vercel, Auth.js (Google) | Server-rendered, per-user data, parameterised SQL only. |
| CI | GitHub Actions | Lint, unit tests, and a full `dbt build` against a throw-away Postgres on every push. |

### Where this departs from the original proposal

[The proposal](docs/original_proposal.pdf) specified Airflow, Docker Compose and Metabase on a
laptop. The goal changed to a **live, multi-user app with nothing running locally**, so:

- **Airflow → GitHub Actions.** Airflow needs an always-on scheduler and metadata database to run
  one small job a day. A scheduled workflow gives the same guarantees (schedule, retry, logs,
  alert on failure, manual backfill) for free and with nothing to operate.
- **Metabase → a custom Next.js app.** Metabase cannot do per-user portfolios behind sign-in.
- **Parquet raw zone → raw tables in Postgres.** Same idea (keep the untouched original next to
  the parsed rows) without a separate object store.
- **dbt snapshot → SCD2 derived in SQL.** A snapshot stamps a change with the time dbt ran, which
  is wrong for back-filled history. `dim_fund` derives validity dates from the data itself.
- **Added:** portfolio tracking and a forecast, both out of scope in the proposal.
- **Not done:** scraping the industry association's website for history. It sits behind a bot
  check, so history is back-filled from the mailbox's own archive of daily emails instead.

## How it handles failure

| What goes wrong | What happens |
|---|---|
| Email layout changes | The parser fails on a missing header or the fund count falls outside the expected range. The statement is stored as `failed` with its original bytes, nothing is loaded, an alert is sent. Fix the parser, re-run, history is replayed. |
| Email is late or missing | The freshness alert fires and the dashboard strip turns red. A second scheduled run the next morning picks up late emails. |
| Same email read twice | Statements are keyed by a hash of their content, so a re-run inserts nothing. |
| A wrong number slips in | dbt tests check positivity, uniqueness, fund count and day-over-day bounds. A failing test fails the run before the marts are rebuilt. |
| Too little history | Returns show a dash rather than a number built on a stale price. The forecast model refuses to train. |

## Product analytics (how the app itself is used)

The app records which pages and controls are used so it can be improved: page views, the fund
opened, the chart range chosen, whether saving a transaction worked and, if not, why. Amounts are
kept only as a range, users only as a keyed-hash pseudonym, and nothing is recorded when the
browser's Do Not Track is on. The vocabulary is in [`web/lib/analytics.ts`](web/lib/analytics.ts).

Events are written to an outbox table (`app.event_outbox`) and processed by a separate streaming
project, **StreamLens** (`../streamlens`: Kafka → Spark Structured Streaming → Delta Lake →
Postgres `product` schema). The results are shown on an admin-only dashboard at `/admin`
(allow-list in `ADMIN_EMAILS`), which is deliberately separate from the fund pages: fund KPIs
and usage KPIs never share a screen. If StreamLens is not running, events simply wait in the
outbox and the app is unaffected.

## Running it

### Local development (no Docker)

```bash
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements-dev.txt
.venv/bin/python scripts/dev_db.py            # prints DATABASE_URL, leave running
```

```bash
export DATABASE_URL=...                       # from the line above
cd pipeline
../.venv/bin/python -m fundlens migrate
../.venv/bin/python -m fundlens ingest-files tests/fixtures/*.csv
../.venv/bin/python -m fundlens dbt build
```

```bash
cd web && cp .env.example .env.local          # set DATABASE_URL, AUTH_SECRET, AUTH_DEV_LOGIN=1
npm install && npm run dev
```

`scripts/dev_synthetic_history.py` fills a **local** database with made-up daily prices so the
charts and the forecast can be exercised. It refuses to run against a remote database.

### Production

1. **Database:** create a Neon Postgres database (Vercel → Storage). 
2. **Web:** import this repository into Vercel with root directory `web`. Set `DATABASE_URL`
   (pooled), `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and for the suggestion box
   `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` / `RECAPTCHA_SECRET_KEY` (reCAPTCHA v2 checkbox). In Google
   Cloud, add `https://<your-domain>/api/auth/callback/google` as an authorised redirect URI.
3. **Pipeline:** add GitHub Actions secrets `DATABASE_URL` (direct, unpooled),
   `FUNDLENS_IMAP_USER`, `FUNDLENS_IMAP_APP_PASSWORD` (a Gmail app password), and optionally
   `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`.
4. **Backfill:** run the *Daily pipeline* workflow manually with `backfill` ticked. It reads every
   past price email in the mailbox.

## Known limitations

- **Price return, not total return.** Dividends paid out by a fund are not added back, which
  understates income funds and fixed-price money market funds.
- **Unit estimates.** Units are estimated from the published price on the transaction date. Enter
  the exact units from your account statement for precision.
- **The email parser has only been tested against a reconstruction** of the email built from saved
  printouts, not yet against a live message. The first real run is the real test.
- **`dbt/seeds/risk_free_rate.csv` is maintained by hand** and should be checked against the
  central bank's published policy rate.
- **The forecast is weak by nature.** Fund prices are close to unpredictable; the scorecard next to
  each forecast shows how it did against simply assuming no change.

## Data and terms

Prices are the fund manager's own public disclosures, received by email. Sign-in is optional:
visitors' transactions stay in their own browser, and the repository contains only a few parsed sample statements as test fixtures.
