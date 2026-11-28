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
- 🔐 Admin panel (secret slug) with Firebase auth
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

## 🔑 Environment Variables

See [`.env.example`](./.env.example) for all required variables.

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
