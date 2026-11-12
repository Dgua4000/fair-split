# How FairSplit works

A guide for explaining the project to someone else.

## The one-sentence version

You type who is splitting what; the browser runs a small math engine to show the answer
live; clicking "Save" stores your *input* in Postgres and gives you a link; opening the link
re-runs the same engine on the server and shows the result.

## The big picture

```
 Browser                                   Server (Vercel)                 Database
 -------                                   ---------------                 --------
 Form (React state)
   |  every keystroke
   v
 engine.calculate()  -> live preview
   |  click "Save"
   v
 POST /api/splits  ---------------------->  1. zod: is the shape valid?
                                            2. engine: does the math work?
                                            3. save input  ---------------> splits table
 <---------------------- { id } ----------
 go to /s/<id>
                                            GET /s/<id> (server component)
                                            load input <------------------- splits table
                                            engine.calculate()
 <---------------------- finished HTML ---
```

## Why these tools

| Choice                 | Why                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Next.js                | One project holds the frontend pages *and* the backend API routes.                    |
| TypeScript             | Catches mistakes (wrong field names, missing cases) before the code runs.             |
| Tailwind CSS           | Styling by class names in the markup; no separate CSS files to maintain.              |
| Postgres + `pg`        | A real database, so shared links keep working after a restart.                        |
| zod                    | Checks incoming data at runtime; TypeScript can't check what the internet sends us.   |
| GitHub Actions         | Continuous integration: typecheck, test and build on every push.                      |
| Vercel                 | Hosting that deploys automatically from GitHub.                                       |

## File map

```
src/
  lib/
    engine.ts        All the money math (pure functions, no I/O). The heart of the app.
    engine.test.ts   Tests for the engine, including 2,000 randomized cases.
    money.ts         "$1,234.50" <-> 123450 cents.
    summary.ts       Plain-text summary for the "Copy summary" button.
    presets.ts       Labels for the weighted presets (rooms, nights, miles, custom).
    schema.ts        zod validation for incoming requests.
    db.ts            Postgres connection pool.
    splitsRepo.ts    createSplit() / getSplit(): the only code that talks SQL.
    client.ts        Browser helper that POSTs a split to the API.
    built.ts         Type for "valid result OR what's still missing".
  app/
    layout.tsx       Page frame (header/footer) shared by every page.
    page.tsx         Home page.
    s/[id]/page.tsx  Shareable result page (rendered on the server).
    api/splits/      POST (save) and GET (load) endpoints.
  components/
    Calculator.tsx   Tabs that switch between the two forms.
    ItemizedForm.tsx / WeightedForm.tsx   The two calculators.
    ResultView.tsx   The results table + "who pays whom".
db/schema.sql        The table definition (also created automatically on first use).
.github/workflows/ci.yml   Continuous integration.
```

## Usage tracking (Assignment 3)

To prove how many real people used the app, the browser reports small anonymous events to
`POST /api/events`, which stores them in an `events` table. Pure functions in
`src/lib/analytics.ts` turn those events into the numbers on the private `/stats` page:

- **Unique visitors:** distinct random browser ids (no names or IPs).
- **Engaged users:** visitors who got a result, loaded an example, saved, or copied something.
- **Channel:** decided by the first visit: the `?utm_source=` tag on the link, otherwise the
  site they came from, otherwise "share-link" or "direct".
- Bots and link-preview fetchers are ignored, and `?notrack=1` keeps your own testing out.

## The three ideas worth understanding

**1. Money is integer cents.** Computers store decimals like 0.1 inexactly, so adding dollars
as decimals can drift by a cent. Storing `$12.50` as `1250` keeps every total exact.

**2. One function does all the dividing.** `allocateProportionally(total, weights)` gives each
person their share rounded down, then hands the leftover cents to whoever lost the most to
rounding. The pieces always add up to the total exactly ($1.00 / 3 = 34¢, 33¢, 33¢). Weighted
splits use it once; itemized splits use it per item, then again for tax, tip and fees using each
person's subtotal as the weights. That second step is what makes tax and tip *proportional*.

**3. The engine is pure.** It has no database or network access, so the same input always gives
the same output. That's why the browser can use it for the live preview and the server can
reuse it later, and why it is easy to test.

## Questions people might ask

- **How is this different from Splitwise or Venmo?** They assume simple even splits. This is
  built for the uneven cases: weighted shares, per-item sharing, and proportional tax/tip.
- **Why no login?** Less friction: open the page, get an answer. A saved split is reachable
  only through its random link.
- **Why doesn't it handle payments?** Connecting to payment companies needs their approval and
  adds a lot of complexity. The app calculates the split; people settle up however they like.
- **What is saved in the database?** Only the input (names, items, weights). The answer is
  recalculated each time a link is opened, so it can never disagree with the input.
- **How do you know the math is right?** The engine has automated tests, including randomized
  ones that check the shares always add up to the total and never stray more than a cent from
  the exact proportion.
- **Where would AI fit in?** A future feature: describe a bill in plain English (or upload a
  receipt photo) and have an AI turn it into the structured input. The engine would still do
  the arithmetic, because AI models aren't reliable at math.
