# Deploying on Railway

The app is one Docker service named `web` plus Railway Postgres.

1. `railway login`, then `railway link` to your project.
2. `railway add --database postgres`
3. `railway add --service web --variables 'DATABASE_URL=${{Postgres.DATABASE_URL}}'`
4. In the Railway dashboard open **web → Variables** and add `SARVAM_API_KEY`. Do not put it in a file or a command that is saved in your shell history.
5. In **web → Settings → Deploy**, set the health check path to `/api/health`.
6. `railway up --service web`, then `railway domain --service web`.

Check it:

```bash
curl https://YOUR-DOMAIN/api/health
```

You want `"ok":true,"database":true,"sarvam":true`.

- Tables are created on first start.
- If the services are allowed to sleep, the first visitor after a quiet spell waits a few seconds. The app keeps retrying the database for about 20 seconds. Turn sleeping off in **Settings → Deploy** before a demo.
- To replace the key, change the variable. Railway restarts the service.
