# Security

**Secrets.** `SARVAM_API_KEY` and `DATABASE_URL` are read only on the server. The health route says whether a key is set, never its value. Error bodies from Sarvam are not logged, because they can repeat a transcript.

**Accounts.** Phone number and 6-digit PIN, stored as a salted scrypt hash. Five wrong PINs lock the account for 15 minutes. Sessions are random tokens, stored hashed, in an HttpOnly, Secure, SameSite=Lax cookie. Turning off an account or changing its PIN ends its sessions.

**Access.** One wrapper (`src/lib/server/route.ts`) checks origin, session, role, input shape, size and rate for every route. An ASHA can read and write only families in her assigned areas. Tests cover separation between teams.

**Health data.** Server logs hold route, status and time only. Audio is passed to Sarvam and not stored by the server; the phone deletes it when the record is confirmed. Signing out erases records from that phone. A supervisor can delete the team and everything in it. Practice teams are removed after 48 hours, when the next practice team is created.

**Map.** The supervisor's browser loads map pictures from OpenStreetMap, which therefore sees her IP address, this site's address and roughly which area she is looking at. No health data is sent. A ward has one point, rounded to about 100 m; houses are never placed. Her own location is read only when she presses the button.

**Cost.** Paid calls are limited per team and per day for the whole site.

**Known gaps**

- Phone numbers are not verified by SMS.
- Records on the phone are not encrypted beyond what the phone itself provides.
- The content security policy allows inline scripts, which Next.js uses to start pages.
- There is no audit log of who viewed a record.
- The hosted copy runs in a US region.
- No independent security review or legal review has been done.
