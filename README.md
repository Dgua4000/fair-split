# FairSplit

A zero-login web app for splitting the bills that aren't 50/50: unequal Airbnb rooms,
bulk grocery runs, shared subscriptions. Enter the details once, get a fair answer, and
share a link. It only does the math; it never moves money.

**Features**

- **Itemized bill:** tick who shared each item (or use percentage sliders). Tax, tip and
  fees are split in proportion to each person's items, not evenly.
- **Unequal shares:** split one total by room size, nights stayed, miles traveled, or any
  custom weight.
- **Who pays whom:** a short list of payments, plus a "Copy summary" button for the group chat.
- **Shareable links:** each saved split gets a link like `/s/k3J9xQ_a` that anyone can open.

**Stack:** Next.js (App Router) + TypeScript + Tailwind CSS, Postgres (via `pg`), zod for
validation, GitHub Actions for CI, Vercel for hosting.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the pieces fit together.

## Run it locally

You need **Node.js 20 or newer** (Node 22 LTS recommended) and a Postgres database.
This works the same on macOS and Windows.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a free Postgres database (for example on Neon or Supabase) and copy its
   connection string.
3. Create your environment file and paste the connection string into it:
   ```bash
   cp .env.example .env.local      # on Windows PowerShell: copy .env.example .env.local
   ```
4. Start the dev server and open http://localhost:3000:
   ```bash
   npm run dev
   ```

The `splits` table is created automatically the first time you save a split.

## Scripts

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Start the development server                         |
| `npm test`          | Run the unit tests (engine, money helpers, summary)  |
| `npm run typecheck` | Check types with TypeScript                          |
| `npm run build`     | Production build                                     |

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New > Project** and import the repository.
3. Before deploying, add an environment variable named `DATABASE_URL` with your Postgres
   connection string.
4. Deploy. Vercel redeploys automatically on every push to `main`.

If you use Supabase, copy the **pooled** (transaction pooler) connection string, since
serverless functions open many short connections.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: it installs dependencies,
typechecks, runs the unit tests, and builds the app. After your first `npm install`, commit
the generated `package-lock.json` so CI installs exactly the same versions you have.

## API

- `POST /api/splits`: validate and save a split; returns `{ "id": "..." }`.
- `GET /api/splits/:id`: returns the saved input and its calculated result.
