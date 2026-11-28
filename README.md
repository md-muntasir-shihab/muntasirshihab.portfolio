# MD Muntasir Shihab — Portfolio

Personal portfolio website built with **Vite + React + TypeScript + Tailwind CSS**.

## ✨ Features

- 🎨 Gold (#e7b84b) dark theme with glassmorphism
- 🌗 Dark / Light mode toggle
- 🌐 Bilingual (English / বাংলা)
- 🧩 Animated backgrounds (beams, particles, neural, cosmic)
- 📊 GitHub stats, contribution heatmap & language mix
- 💬 Contact form → Supabase + Resend email
- 📄 CV / Resume download
- 📱 PWA-ready (manifest + icons)
- 🔐 Admin panel at a secret, unguessable slug — `https://muntasirshihab.com/izuYwWmTZPS66Zydtxi8`
  (change it in `src/lib/data.ts` → `ADMIN_SLUG`, and update `public/robots.txt`)
- 🚀 Animated page transitions (Framer Motion)

## 🛠️ Tech Stack

| Layer        | Technology                                   |
| ------------ | -------------------------------------------- |
| Framework    | Vite + React 19 + TypeScript                 |
| Styling      | Tailwind CSS v4                              |
| Animation    | Framer Motion                                |
| Database     | Supabase (PostgreSQL)                        |
| Storage      | Supabase Storage                             |
| Auth         | Firebase Authentication                      |
| Cache/Limit  | Upstash Redis                                |
| Email        | Resend                                       |

## 🚀 Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Fill in your real API keys

# 3. Run dev server
npm run dev

# 4. Build for production
npm run build

# 5. Preview production build
npm run preview
```

## 🎨 Design system

Light-first and deliberately minimal: off-white canvas (`#fafaf9`), white
surfaces, hairline borders, near-black type and a single restrained accent.
All colours live as CSS custom properties in `src/index.css`
(`--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`) and are consumed
through utilities such as `text-[var(--muted)]` — no component hard-codes a hex
value any more. `html.dark` re-points the same variables, so the theme toggle
still works; the admin console is wrapped in `.force-dark` and stays dark.

Typography: Outfit for text, JetBrains Mono for kickers/meta, Noto Sans Bengali
for the Bangla copy. Radius is 6–12 px, shadows are almost absent, and the
marquee is the only remaining animation on the home page.

## 🗄️ Supabase backend (provisioned)

| Item | Value |
| --- | --- |
| Project | `muntasirshihab-portfolio` |
| Ref / URL | `stlgoihugnrqofmnkkql` · `https://stlgoihugnrqofmnkkql.supabase.co` |
| Region | `ap-southeast-1` |
| Tables | `messages`, `cv_downloads`, `visitors`, `portfolio_content`, `analytics_events` |
| RPC | `get_full_analytics`, `track_visitor`, `update_visitor_duration`, `get_recent_activity`, `upsert_portfolio_content`, `reset_portfolio_content` |
| Storage buckets | `images`, `pdfs`, `media` (public read) |
| Realtime | `visitors`, `cv_downloads`, `messages`, `portfolio_content` |
| Edge Function | `admin-upload` (validated media writes with the service-role key) |

All tables have RLS enabled. The reference SQL lives in [`supabase/`](./supabase).

Uploads go through the **`admin-upload` Edge Function** (bucket allowlist, mime
allowlist, 5 MB cap) because `storage.objects` is owned by Supabase's storage
superuser and no INSERT policy can be created from a migration. If the function
is ever removed, run [`supabase/storage_policies.sql`](./supabase/storage_policies.sql)
in the dashboard SQL editor so direct uploads keep working.

### Admin authentication

The admin panel uses **Supabase Auth** (email + password). There is no demo
password and no credential in the bundle any more.

| | |
| --- | --- |
| Login | `https://muntasirshihab.com/izuYwWmTZPS66Zydtxi8` |
| Account | `mm.xihab@gmail.com` |
| Session | stored in `localStorage` (`rm_admin_session`), auto-refreshed |
| Public signup | **disabled** — only the account created in the dashboard can log in |
| Change password | Admin → Security → *Change Credentials* (re-authenticates first) |

Because the panel now holds a real `authenticated` JWT, the database enforces it:
`upsert_portfolio_content`, `reset_portfolio_content`, `get_full_analytics` and
`get_recent_activity` are **authenticated-only**. Visitors keep exactly two
public entry points — `track_visitor`/`update_visitor_duration` (anonymous
analytics) and `append_portfolio_message` (append-only contact form, with length
validation). Before this change anyone holding the public anon key could rewrite
the whole site through the write RPC.

Forgot the password? Either use *Forgot password?* on the login screen (needs
Supabase's mailer / custom SMTP to be configured) or reset it from the Supabase
dashboard (Authentication → Users → Reset password).

### Why admin edits used to disappear

Three separate bugs:

1. **Missing build-time credentials.** The static bundle was built without a
   `.env`, so `import.meta.env.VITE_SUPABASE_URL` was empty and the client fell
   back to `https://placeholder.supabase.co`. Every write failed silently.
   `src/lib/supabase.ts` now ships the public URL and the public API key
   (`sb_publishable_…`) as a fallback, so persistence works on any build machine
   and on any host.
2. **Fire-and-forget writes.** `saveToDb()` swallowed every error into
   `console.error`, and `addMessage` / `updateMessages` never called it at all,
   so contact-form messages and message-list edits only lived in React state.
3. **No offline safety net.** Data is now mirrored to `localStorage`
   (`rm_content_v1`) on every change, and on load the newest copy per key wins
   between localStorage and Postgres. Anything that failed to reach Supabase is
   re-pushed automatically on the next load.

The admin header shows the current state: **Saved to database**, **Saved on this
device** (Supabase unreachable — retried later), or **Saving…**.

## 🔑 Environment Variables

See [`.env.example`](./.env.example) for all required variables. It is already
pre-filled with the live project URL, the public API key, the site URL and the
GitHub username — copy it to `.env.local` and add only the secrets you use
(Resend, GitHub token, Firebase, Upstash).

> ⚠️ **Never commit `.env`** — it contains secrets. It is already gitignored.

## 📁 Project Structure

```
src/
├── App.tsx                 # Routes + all pages
├── main.tsx                # Entry point
├── index.css               # Global styles + animations
├── components/
│   ├── backgrounds.tsx     # Animated backgrounds
│   └── ui-kit.tsx          # Shared UI components
├── lib/
│   ├── data.ts             # Portfolio content (profile, projects, etc.)
│   ├── store.tsx           # State management + admin
│   └── supabase.ts         # Supabase client
└── utils/
    └── cn.ts               # Class name helper
```

## ⚡ Performance & debugging notes

The public site used to ship ~2 MB of JavaScript (≈570 kB gzip) on **every** page,
because the admin panel, Monaco editor, Firebase SDK and analytics dashboards
were bundled into the entry chunk and the app also waited on Supabase before
rendering anything.

What we changed:

| Area | Before | After |
| --- | --- | --- |
| Entry JS | 2,001 kB (570 kB gzip) | ~287 kB (82 kB gzip) |
| First paint | blocked on Supabase + full bundle | instant, hydrates in background |
| Admin / editor / analytics code | in the entry chunk | lazy-loaded per route/screen |
| Firebase SDK | downloaded by every visitor | loaded only inside the admin portal |
| GitHub stats | refetched on every visit | localStorage + Redis cache |
| Scroll / cursor effects | `setState` + rAF on every event | rAF-throttled, pauses when idle |

Other fixes: CV download no longer waits for geo lookup + email delivery before
starting the file download, `URL.revokeObjectURL` no longer cancels the download
in Safari/Firefox, partial DB records (missing `tags`) no longer crash the
project/blog modals, and a Supabase timeout can no longer leave the site on a
loading spinner.

### 🔐 Security warning (please rotate keys)

`vite.config.ts` inlines some env values into the public JS bundle. The
service-role key / Firebase private keys / DB password are **no longer**
inlined, but `RESEND_API_KEY` and `GITHUB_TOKEN` still are, because
`src/lib/email.ts` and `src/lib/github.ts` call those APIs from the browser.
Anyone can read them in DevTools. Before going further, rotate both keys and
move the call into a server function (Firebase Function / Supabase Edge
Function / Vercel API route). The demo admin password fallback
(`muntasir` / `Shihab@2026`) in `src/lib/store.tsx` should also be removed once
Firebase Auth is configured.

## 📄 License

MIT © MD Muntasir Shihab

## Deployment

The site is a static SPA (Vite → `dist/`). Two hosting targets are configured:

* **Vercel** — `vercel.json` at the repo root declares the Vite preset, the
  `dist` output directory and the SPA rewrite (every unknown path renders
  `index.html`, so deep links such as `/blog/my-post` work on refresh).
  Production deploys from `main`; project name `mdmuntasirshihab`.
* **Firebase Hosting** — `firebase.json` (site `muntasirshihab`) with the same
  rewrite. `npm run build && firebase deploy --only hosting`.

No environment variables are required to build: the public Supabase URL and
public API key are baked in as fallbacks in `src/lib/supabase.ts`. Set
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` to override them per host.

> **Key format.** This project uses Supabase's current API keys
> (`sb_publishable_…`), not the legacy `anon` JWT. The legacy JWT pair for the
> project was disabled by Supabase, so a JWT key fails with
> `401 Invalid API key` — which is exactly what “Invalid API key” on the admin
> login screen means. Publishable keys are not JWTs: they travel in the `apikey`
> header only (`src/lib/supabase.ts` strips the SDK's `Authorization: Bearer …`
> copy for them), and `@supabase/supabase-js` must be ≥ 2.109 for the new format
> to be recognised.
