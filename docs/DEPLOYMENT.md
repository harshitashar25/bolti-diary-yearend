# Deploying on Railway

The app is one Docker service named `web` plus Railway Postgres.

1. `railway login`, then `railway link` to your project.
2. `railway add --database postgres`
3. `railway add --service web --variables 'DATABASE_URL=${{Postgres.DATABASE_URL}}'`
4. In the Railway dashboard open **web → Variables** and add `SARVAM_API_KEY`. Do not put it in a file or a command that is saved in your shell history.
5. In **web → Settings → Deploy**, set the health check path to `/api/health` and the timeout to 120 seconds.
6. `railway up --service web`, then `railway domain --service web`.

Check it:

```bash
curl https://YOUR-DOMAIN/api/health
```

You want `"ok":true,"database":true,"sarvam":true`.

## Every change after that

`web` is connected to the GitHub repository, so nobody runs `railway up` by hand:

1. Open a pull request. [CI](../.github/workflows/ci.yml) runs the type check, tests and eval, and starts the production image on a real Postgres.
2. Merge or push to `main`. CI runs again, and Railway waits for it. If CI fails, nothing is deployed.
3. Railway builds the `Dockerfile` and switches over only when `/api/health` answers. If it does not, the previous version keeps running.

To connect a new project, first give the [Railway GitHub app](https://github.com/apps/railway-app/installations/new) access to the repository. Then run `railway service source connect --service web --repo OWNER/REPO --branch main` and turn on **web → Settings → Source → Wait for CI**.

To go back, open **web → Deployments**, choose the last good one and press **Rollback**. Database changes are not rolled back, so migrations should only ever add things.

## Notes

- Tables are created, and new migrations run, at start.
- If the services are allowed to sleep, the first visitor after a quiet spell waits a few seconds. The app keeps retrying the database for about 20 seconds. Turn sleeping off in **Settings → Deploy** before a demo.
- To replace the key, change the variable. Railway restarts the service.
