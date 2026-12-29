# Architecture

```
shared/                 Types, labels, scoring bands and the query parser, used by both sides
server/
  prisma/               Schema and migrations
  src/routes            URL to controller mapping, authentication and rate limits
  src/controllers       Input validation and responses
  src/services          Business logic, saving, scoring updates and serialising
  src/jobs              Database-backed queue and job handlers
  src/worker.ts         Separate process that runs the jobs
  src/research
    sources             One adapter per discovery source
    analysis            Website reader, finding rules, comparison, matching, scoring
    providers           Interfaces that an AI provider can implement later
    verification        Email syntax, domain and MX checks
  src/demo              Fictional dataset
client/src
  api                   Fetch client and query hooks
  components            ui (generic), business (domain), layout
  pages                 One file per screen
```

## How a result is labelled

Every record stores its provenance: live, cached, entered by hand, demo, or AI inference. Live results become "Cached" once they are older than `RESEARCH_CACHE_HOURS`. Statements also have a kind: observed fact, rule-based assessment or AI assessment. No AI provider ships today, so the AI labels are unused.

Demo records are flagged in the database, and every list is either live or demo. Research and contact checks refuse demo records.

## Research jobs

Requests only queue work. The worker takes jobs with `FOR UPDATE SKIP LOCKED`, so several workers can run together. A job has up to three attempts with increasing delays. Failures that cannot improve, such as a robots.txt refusal, are not retried. A unique `activeKey` stops the same work being queued twice.

## Website reading

Up to seven pages are read one at a time, plus up to 15 link checks. robots.txt is applied to every request and redirect. Logins, blocks and CAPTCHAs are never bypassed. Pages drawn entirely by JavaScript produce no "missing feature" findings, because the HTML cannot prove them.

Private and reserved IP addresses are refused before connecting and again after DNS resolution. With `RESEARCH_USE_PROXY=true`, the proxy resolves names, so it must also block private addresses.

## Scoring

The score has eight stored components with reasons (`server/src/research/analysis/scoring.ts`):

| Component | Max | Rule |
| --- | --- | --- |
| Clear requirement or pain | 20 | 20 for a public request. Inferred problems are capped at 16 |
| Potential business value | 20 | Company size up to 12, your own value estimate up to 8 |
| OneSash service fit | 15 | Evidence weight behind the leading service |
| Decision-maker identified | 10 | 5 confirmed, 3 relevant role, 2 checked address. 2 in total for unconfirmed names |
| Business growth potential | 10 | 5 per growth signal, 3 for a careers section |
| Requirement urgency | 10 | Age of the request, and stated urgency |
| Multi-service opportunity | 10 | Services with enough evidence |
| Buying signals | 5 | Public request 3, stated budget 2 |

Buying potential, client value and research confidence are separate fields. The point thresholds are starting assumptions: compare them with real outcomes and adjust.

## Adding an AI provider

Implement one or more interfaces in `server/src/research/providers/types.ts` with `kind: "AI_ASSESSMENT"` and `provenance: "AI_INFERENCE"`. Add it to `providers/index.ts` and to `INTELLIGENCE_PROVIDER` in `config/env.ts`. There is no silent fallback: if a provider fails, the job fails. The finding, comparison and recommendation writers store `kind`. Before you enable an AI provider, extend `storeResearch` and the comparison handler to store its `provenance` as well.

## Known limits

- Contact checks prove that a domain accepts mail. They do not prove that a mailbox exists.
- Name extraction only reads clear name and job title pairs, so it misses people. Every name needs confirmation.
- Search visibility means on-page fundamentals. Ranking positions are not measured.
- Phrase matching decides whether a post is a request. Review results before saving them.
- Pages with markup nested more than 400 levels deep are refused, because the HTML libraries become very slow on them.
- Sign-in rate limits are held in memory, so each API process counts separately.
