# Architecture

```
 ASHA's phone (PWA)                       Server (Next.js)                 Sarvam
 mic → speech detection → 16 kHz WAV ──► /api/transcribe ───────────────► Saaras
 which family? newborn or pregnancy?
 transcript ───────────────────────────► /api/extract ──┬───────────────► 105B
                                                         └───────────────► Prism
 evidence check → derive → validate
   → questions ◄───────────────────────► /api/speak ────────────────────► Mayura → Bulbul
   → rules → alert / read-back
 IndexedDB (one per user) ─────────────► /api/sync/visits → rules again → Postgres
                          ◄───────────── /api/sync (families, due list, nurse's replies)
 Nurse / supervisor browser ◄──────────► /api/anm/*, /api/admin/* ◄──────► Postgres
```

## The pipeline (`src/lib/core`, pure functions)

| File | Job |
|---|---|
| `numbers`, `normalise`, `tokens` | Hindi, Hinglish and English number words, BP readings, negation |
| `resolve`, `visitType` | Which family and which register. Never decided by a model |
| `heuristic` | Rule-based reader. Fills gaps, cross-checks 105B, and stands in when the AI service is down |
| `evidence` | Drops any value whose quote is not in the transcript or does not support it |
| `crosscheck` | Lists danger signs that the rule-based reader or Prism (p ≥ 0.70) found and the record lacks. It never changes a value |
| `derive`, `validate` | Age, schedule, next visit; ranges, Fahrenheit suspicion, contradictions |
| `followups` | One queue, at most three questions, doubtful danger signs first |
| `rules` | 17 fixed rules |
| `signals` | Ranks sickness counts per ward over 7 days: recorded, watch, nurse to check, confirmed |
| `outcome` | When to ask how they are after a red alert |

## Data

Tables are created by `src/lib/server/migrations.ts`: organisations, users, sessions, areas, assignments, households, beneficiaries, visits, alerts, responses, outcomes, due items, sickness counts and the nurse's decisions on them, plus a phrase cache and daily AI usage. Every health row carries `org_id`, and every query filters on it.

- **Saving is repeatable.** The phone picks the visit id and retries until the server answers. A confirmed visit is final; a late draft cannot reopen it.
- **Red alerts travel first.** A draft with a red alert is uploaded before it is confirmed.
- **Coverage is counted, not stored:** distinct households with a confirmed visit in the month.

## Offline

A service worker keeps the app's pages. Families, the due list and visits are in IndexedDB. Recordings, outcomes and sickness counts wait in a queue. The nurse's page needs a connection.
