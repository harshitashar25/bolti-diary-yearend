# API

JSON over HTTPS. Sessions use the `bolti_session` cookie. Errors look like `{"error": "quota", "message": "..."}`.

| Route | Who | Purpose |
|---|---|---|
| `GET /api/health` | anyone | Database status and whether a Sarvam key is set. 503 if the database is down |
| `POST /api/auth/demo` | anyone | Open a practice team, or change role inside it |
| `POST /api/auth/signup`, `login`, `logout`; `GET /api/auth/me` | anyone | Accounts |
| `POST /api/transcribe` | ASHA | One WAV up to 30 s, and a language |
| `POST /api/extract` | ASHA | `{transcript, visitType}` → fields and Prism probabilities |
| `POST /api/speak` | ASHA, nurse | Hindi text or phrase id → text and WAV in the chosen language |
| `GET /api/sample/:id` | ASHA | An invented note spoken by Bulbul |
| `GET /api/sync`, `POST /api/sync/visits` | ASHA | Pull the working set, push one visit |
| `POST /api/sync/outcomes` | ASHA | How they are after a red alert: `better`, `same`, `worse` or `hospital` |
| `GET /api/illness` | ASHA (her wards), nurse, supervisor | Sickness by ward over 7 days, with level and reasons |
| `POST /api/illness` | ASHA | One sickness count. Safe to repeat |
| `POST /api/families` | ASHA | Add a family in one of her own areas |
| `GET /api/anm/overview`, `GET /api/anm/visits/:id` | nurse, supervisor | Alerts, visits, overdue list |
| `POST /api/anm/alerts/:visitId` | nurse | `seen`, `visiting` or `refer` |
| `POST /api/anm/signals` | nurse | Confirm or close a sickness signal |
| `PATCH /api/admin/areas/:id` | supervisor | Place a ward on the map: `{lat, lng}`, rounded to about 100 m |
| `/api/admin/*` | supervisor | Coverage, accounts, areas, assignments, delete the team |

## Sarvam calls

| Endpoint | Settings that matter |
|---|---|
| `POST /speech-to-text` | `mode`: `translit` for Hindi, `transcribe` for English, `translate` otherwise; `keyterms`: up to 50 family names |
| `POST /v2/chat/completions` | `temperature: 0`, strict `json_schema`, `reasoning_effort: null` because reasoning shares the token budget with the answer |
| `POST /v2/systemone` | one `noul` question per danger sign |
| `POST /translate` | `mayura:v1`, `modern-colloquial` |
| `POST /text-to-speech` | `bulbul:v3`, `language_code` |

Each call has a timeout. Rate limits and server errors are retried once; a rejected key is not. If 105B fails, the rule-based reader is used and the ASHA is told.
