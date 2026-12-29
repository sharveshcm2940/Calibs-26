# OneSash Intelligence

Internal platform for finding businesses that could benefit from OneSash, researching them from public sources, and deciding what to offer. The services are website development, business automation, SEO and SaaS product development.

## Run it locally

You need Node.js 22.12 or later, and PostgreSQL 14 or later. `docker compose up -d` starts a suitable database.

```bash
npm install
cp .env.example .env
npm run db:deploy          # create the tables
npm run user:create        # create the first administrator
npm run dev                # API, worker and web app
```

Open http://localhost:5173. There is no public sign-up. Administrators add teammates in Settings.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | API on 4000, worker, and web app on 5173 |
| `npm run build` | Production build of the server and client |
| `npm start` / `npm run worker` | Run the production API (which also serves the web app) and the worker |
| `npm run typecheck` / `npm test` | Checks. Tests need a database whose name contains `test`: set `TEST_DATABASE_URL`, or create `onesash_test` |
| `npm run db:migrate` | Create a migration after a schema change |

## Production

Set `NODE_ENV=production`, `APP_ORIGIN` to the public HTTPS address, and `TRUST_PROXY` to the number of proxies in front of the API. Run `db:deploy`, then keep both `start` and `worker` running. Research does not progress without the worker.

## Sources

| Source | Access | Needs |
| --- | --- | --- |
| OpenStreetMap | Nominatim and Overpass APIs | Nothing |
| Hacker News | Public search API | Nothing |
| Company websites | Public pages, within robots.txt | Nothing |
| Google Business listings | Official Places API | `GOOGLE_PLACES_API_KEY` |
| Web search, public forums | Brave Search API | `BRAVE_SEARCH_API_KEY` |
| Apollo | Official API, one credit per search | `APOLLO_API_KEY` |
| Hunter | Official API. Company search is free, finding contacts uses credits | `HUNTER_API_KEY` |
| Reddit | Official API | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` |
| Lighthouse scores | PageSpeed Insights API | `PAGESPEED_API_KEY` |
| LinkedIn, Justdial | Links added by hand, never opened | No permitted search API |

Check each provider's terms for your use, especially on storing results. Google limits storage of listing details, Brave sells storage rights separately, and Reddit requires approval for commercial use.

## Email

The Outreach tab on each business fills in an email template for the chosen service. "Open in Gmail" opens a compose window in the Gmail account you are signed in to. The app has no access to your mailbox and never sends anything itself. The templates are in `shared/src/outreach.ts`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, the scoring rules and how to add a provider.
