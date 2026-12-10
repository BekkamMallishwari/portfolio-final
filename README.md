# Bekkam Mallishwari — Portfolio

Static portfolio pages and the existing admin panel are in `public/`. The Express application is exposed through `index.js` for Vercel and can be run locally with `npm start`.

## Local setup

Use Node.js 20 or newer:

```sh
npm ci
cp .env.example .env.local
npm start
```

Set `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, and a random `JWT_SECRET` of at least 32 characters in `.env.local`. Generate a bcrypt hash with:

```sh
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" 'your-private-password'
```

Set `KV_REST_API_URL` and `KV_REST_API_TOKEN` from the Upstash Redis REST credentials. `lib/redis.js` reads those server-side environment variables and constructs the client with `new Redis({ url, token })`. Set `GITHUB_TOKEN` as well; the current `/api/github-activity` endpoint requires it to query GitHub's contribution calendar. Keep all tokens server-side.

## Storage status

Portfolio drafts and published content, including projects and achievements, are stored in a namespaced Upstash Redis hash. Contact submissions are stored as JSON records with a sorted-set inbox index. Admin credentials are bootstrapped from `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` into server-only Redis settings; login continues to use bcrypt and signed JWTs. No browser storage is used as a database.

### SQLite migration

The migration reads SQLite files in read-only mode. It defaults to `portfolio.db` and never deletes or modifies its source. Install the `sqlite3` command-line tool separately; `npm ci` does not install it:

```sh
npm run migrate:redis
npm run migrate:redis -- --apply
```

Use `--source path/to/portfolio.db` to select a different source. Without `--apply`, the command performs a dry run; `--apply` imports only missing content fields and idempotent message IDs. Existing Redis content is not overwritten. Compare the preserved database backups before selecting a different source.

### Tests

`npm test` exercises the store and HTTP APIs using a unique temporary Redis key namespace, then removes only that namespace. It requires valid Upstash credentials. `node redis-test.js` performs a read-only `PING` check.

Admin password reset email requires `ADMIN_EMAIL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `SITE_URL`. Without those values, sign-in and authenticated password changes remain available, while emailed reset requests return a configuration error.

## Vercel

`vercel.json` configures the Vercel Express app: `index.js` exports the Express app as a server function, while files under `public/` are served as static assets by Vercel's CDN. Vercel ignores `express.static()`, which remains useful for local development. API requests are handled by the Express function. Local uploads use Node filesystem storage. On Vercel, authenticated admin uploads validate JPEG, PNG, WebP, or GIF image data up to 5 MB and save it to [Vercel Blob](https://vercel.com/docs/vercel-blob/using-blob-sdk) using the server-side `BLOB_READ_WRITE_TOKEN`; the API returns the Blob URL. Image bytes are not stored in Redis. This repository has not been deployed or verified against a Vercel project.

Add the two Upstash variables and admin credentials under the Vercel project's **Settings → Environment Variables**, for the desired deployment environments. Redeploy after setting them. Never put these values in frontend JavaScript or commit `.env.local`.
