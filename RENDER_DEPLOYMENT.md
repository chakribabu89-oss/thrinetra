# THRINETRA — GitHub and Render Deployment

THRINETRA deploys as **one Render Node web service**. The same server hosts:

- React website
- Express API
- Socket.IO realtime
- PostgreSQL via Prisma

No separate frontend service or API proxy is required.

## 1. Requirements

Create accounts on:

- GitHub: https://github.com
- Render: https://render.com
- Neon PostgreSQL: https://neon.tech

You need:

- Neon PostgreSQL connection string
- A strong administrator password
- A GitHub repository

## 2. Push to GitHub

Create a new empty GitHub repository named `thrinetra`.

Do not initialize it with a README, `.gitignore` or license if you want to push the existing local repository without conflicts.

From `/home/user/thrinetra`:

```bash
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/thrinetra.git
git push -u origin main
```

If GitHub asks for a password, use a **Personal Access Token**, not your GitHub account password.

To update the deployment later:

```bash
git add .
git commit -m "Describe your change"
git push
```

Render will redeploy automatically after each push.

## 3. Deploy on Render

1. Open the Render dashboard.
2. Click **New → Blueprint**.
3. Connect your GitHub account.
4. Select the `thrinetra` repository.
5. Render will detect `render.yaml`.
6. Apply the blueprint.

When prompted, set:

### `DATABASE_URL`

Use your Neon **pooled** PostgreSQL connection string. Its host contains `-pooler`:

```text
postgresql://USER:PASSWORD@ENDPOINT-pooler.REGION.aws.neon.tech/DATABASE?sslmode=require&channel_binding=require
```

The running application uses this pooled connection.

### `DATABASE_URL_UNPOOLED`

Use the matching Neon **direct/unpooled** PostgreSQL connection string. Its host does not contain `-pooler`:

```text
postgresql://USER:PASSWORD@ENDPOINT.REGION.aws.neon.tech/DATABASE?sslmode=require&channel_binding=require
```

Prisma migrations use this direct connection because Neon's transaction pooler cannot hold the session-level advisory lock required by Prisma Migrate.

In Neon, open **Connect**, turn **Connection pooling** off, and copy the second connection string.

### `ADMIN_PASSWORD`

Choose a long, unique password.

`JWT_SECRET` is generated automatically by Render.

## 4. What Render runs

Build:

```bash
npm ci --include=dev
npm run build
cd server
npm ci --include=dev
npx prisma generate
node scripts/prisma-migrate-render.mjs
npm run seed
npm run build
```

`--include=dev` is required because `NODE_ENV=production` is set on Render, while the build still needs Vite, TypeScript, Prisma CLI and `tsx`.

Start:

```bash
cd server
npm start
```

Health check:

```text
/api/health
```

## 5. Open the deployed app

Render will provide a URL such as:

```text
https://thrinetra-migw.onrender.com
```

Member website:

```text
https://thrinetra-migw.onrender.com
```

Admin login:

```text
https://thrinetra-migw.onrender.com/admin/login
```

Admin username:

```text
admin
```

Admin password: the `ADMIN_PASSWORD` you set in Render.

## 6. Free plan behavior

Render free web services sleep after inactivity and take about a minute to wake. Neon free PostgreSQL also scales to zero after inactivity.

This is suitable for:

- Portfolio demonstration
- College project
- Testing with real users
- Initial production validation

For a real 24×7 safety service, use an always-on paid Render plan and a production database plan.

## 7. Security checklist

- Never commit `server/.env`.
- Never paste database passwords into GitHub.
- Use a strong `ADMIN_PASSWORD`.
- Remove the demo member before real deployment if it is not needed.
- Keep Neon backups and monitoring enabled.
- Add a custom domain and HTTPS before public launch.
- Review privacy, consent, retention and emergency-response policies before real use.

## 8. Troubleshooting

### API health

Open:

```text
https://YOUR_SERVICE.onrender.com/api/health
```

Expected:

```json
{"status":"ok","service":"thrinetra-api"}
```

### Database migration failed

Check Render build logs and confirm:

- `DATABASE_URL` is the Neon pooled connection string.
- `DATABASE_URL_UNPOOLED` is the matching direct connection string.
- Neither password contains Markdown or `mailto:` formatting.
- The database is reachable from Render's region.

A typical pooled-connection migration failure is `P1002` while trying to acquire a PostgreSQL advisory lock. Use the unpooled URL for migrations.

### Admin login failed

Confirm:

- Username is `admin`.
- Password matches `ADMIN_PASSWORD`.
- The seed step completed successfully.
- The administrator row is `ADMIN` and `VERIFIED`.

### Realtime disconnected

Render supports WebSockets, but free instances may be waking or restarting. Socket.IO will reconnect automatically.
