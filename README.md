# Bolti Diary · बोलती डायरी

**Say the visit once. The register fills itself, and danger signs reach the nurse.**

Live: <https://web-production-39d6d4d1.up.railway.app> · press **Try it as an ASHA**, no sign-up needed.

| ASHA | Danger sign | Nurse's desk |
|---|---|---|
| ![ASHA home](docs/screenshots/asha-home.png) | ![Alert](docs/screenshots/alert.png) | ![Nurse](docs/screenshots/nurse.png) |

## The problem

ASHA workers visit newborns and pregnant women at home, then write the same facts into paper registers. Writing takes time, and a danger sign noted on paper does not reach a nurse until somebody reads it.

## What it does

1. The **ASHA** speaks about the visit in Hindi, English or nine other Indian languages, or types it.
2. The app fills a newborn (HBNC) or pregnancy (ANC) register. Each spoken value keeps the exact words it came from.
3. If something important is missing or doubtful it asks, out loud, up to three questions.
4. Fixed rules check for danger signs. A red alert goes to the **nurse (ANM)** at once, before the form is finished. Her reply appears on the ASHA's phone.
5. The record is read back, and saved only after the ASHA says yes. The app can then speak advice to the family in their language.
6. After a red alert the ASHA is asked the next day how they are. **Worse** puts the visit back in front of the nurse.
7. The ASHA can also send a count of fever, diarrhoea and similar sickness in a ward. Fixed rules rank it, show why, and the **nurse** confirms or closes it.
8. **Emergency help** calls 108 in one tap and shows what to say and first steps, with no signal needed to open it.
9. The **supervisor** sees which houses were covered this month and a map of the wards: danger alerts waiting, sickness and overdue visits. She also manages wards and accounts, and can delete all of the team's data.

Recording works with no signal: the audio waits on the phone and is processed when the internet returns.

## Languages

The ASHA can speak and hear in **Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Odia, Punjabi and English**.

- Hindi is transcribed in romanised form and English as spoken. The other nine languages are translated to English by Saaras, so one evidence check and one rule set cover them.
- Questions, alerts and family advice are written in Hindi, translated by Mayura and spoken by Bulbul.
- Accuracy has not been tested on real recordings in any of these languages.

## How Sarvam is used

All calls are in [`src/lib/server/providers/sarvam.ts`](src/lib/server/providers/sarvam.ts), made by the server only.

| Product | What it does here |
|---|---|
| **Saaras** `saaras:v4` | Transcribes the visit and spoken answers. Hindi is romanised, other languages are translated to English. The ASHA's family names are sent as key terms. |
| **Sarvam 105B** `sarvam-105b` | Turns the transcript into register fields using a strict JSON schema, with a quote for each value. |
| **Prism** `sarvam-prism` | Answers each danger-sign question separately. If it hears one the record lacks, the ASHA is asked. |
| **Mayura** `mayura:v1` | Translates questions, alerts and family advice. |
| **Bulbul** `bulbul:v3` | Speaks them, and voices the sample notes for people without a microphone. |

## Safety rules

- A model only extracts. Code checks that every value is supported by the transcript, and drops it if not.
- A sign nobody mentioned is "not said", never "no".
- Alerts come from 17 fixed rules in [`rules/rules.json`](rules/rules.json), run again on the server.
- Sickness counts are ranked by fixed limits in [`src/lib/core/signals.ts`](src/lib/core/signals.ts). They hold no names, and only the nurse can confirm one.
- The first steps on the emergency page are general and have not been reviewed by a clinician.
- **The alert limits are for demonstration and have not been clinically validated.** This is not a medical device. Do not enter real patients' details.

## Run it

Node 20.9 or newer:

```bash
npm ci
cp .env.example .env.local   # add your SARVAM_API_KEY
npm run dev
```

No database setup is needed locally: an embedded Postgres is kept in `.data/`. Without a key you can still type visits; speech, translation and AI extraction are off and a simple rule-based reader fills the form.

| Variable | Needed | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | for all AI features | Server only |
| `DATABASE_URL` | in production | Postgres. Tables are created at first start |
| `AI_CALLS_PER_TEAM_PER_DAY` | no (250) | Limit on paid calls per team |
| `AI_CALLS_TOTAL_PER_DAY` | no (3000) | Limit for the whole site |
| `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `SARVAM_TTS_SPEAKER` | no | Model choices |

Docker: `POSTGRES_PASSWORD=... docker compose up`. Railway: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Tests

```bash
npm test            # 139 tests; API routes run on a real Postgres engine
npm run typecheck
npm run eval        # 32 written cases, offline
EVAL_LLM=1 npm run eval   # the same cases through 105B and Prism (paid)
```

| Reader | Cases | Fields correct | Red alerts found | Red alerts correct |
|---|---|---|---|---|
| Rule-based reader | 32 | 98.7% | 100% | 95.8% |

The cases were written by the author of the rules, so read this as a regression check, not as accuracy in the field. The 105B + Prism row has not been measured since extraction was rewritten.

## Known limits

- Accuracy on real ASHA recordings, accents and background noise is untested.
- Languages other than Hindi and English depend on translation; the danger rules then read the English.
- The nurse sees alerts while her page is open. There are no push notifications or SMS.
- Adding a family needs the internet. Recording visits does not.
- Rate limits are held in memory, so they apply per server instance.

## More

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Demo script](docs/DEMO.md)

Built with Next.js 15, React 19, Postgres, Dexie, Leaflet, Tailwind CSS and Zod. Map © OpenStreetMap contributors. Font: Anek Devanagari (SIL OFL 1.1).
