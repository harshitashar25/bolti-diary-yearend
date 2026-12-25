# Bolti Diary

Voice diary for ASHA workers: a spoken Hindi/Hinglish home visit becomes an HBNC or ANC record. See README.md for architecture and safety rules.

## Commands

- `npm ci && npm run dev`: run locally (Node 20+)
- `npm test`: unit tests
- `npx tsc --noEmit`: type check
- `npm run eval`: extraction eval

## Code rules

- The LLM only extracts; code verifies; fixed rules decide; the ASHA confirms. Never let the model decide danger signs.
- Synthetic data only. Never commit `.env` or API keys.

## Git rules (strict)

- Commit and push only as `harshitashar25 <23cs2025@rgipt.ac.in>`. Check `git config user.name`, `git config user.email` and the active `gh` account before pushing.
- Never add a `Co-Authored-By` trailer for Claude or any AI tool.
- Never write "Generated with", "written by Claude" or any similar attribution in commit messages, PR titles, PR descriptions, code, comments or docs.
- Never backdate commits or rewrite their timestamps.
