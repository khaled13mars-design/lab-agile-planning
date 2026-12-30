# TaskForge

A responsive Kanban task manager built with vanilla HTML, CSS and JavaScript. It works locally without an account and can optionally connect to Supabase for authentication and cloud synchronization.

## Features

- Create, edit, delete and move tasks between To do, In progress and Done
- Drag and drop cards between columns
- Priority levels, due dates and overdue indicators
- Search by title or description and filter by priority
- Dashboard statistics and completion rate
- Dark mode, responsive layout and keyboard-accessible forms
- Export a JSON backup and import tasks from a backup
- Local-first mode using IndexedDB, a browser database stored on the user’s device
- Optional Supabase email/password authentication and PostgreSQL cloud storage
- Row-level security policy in the included database schema

## Run locally

Open `index.html` in a modern browser. Local mode works immediately; no build tools or dependencies are needed. Tasks are stored in an IndexedDB database on that device, inside that browser profile. They do not leave the device unless the user enables optional Supabase cloud sync. Clearing browser site data can delete the local database, so use Export for backups.

## Enable cloud accounts and synchronization

The cloud feature requires your own free Supabase project. This repository does not contain project credentials.

1. Create a project at [Supabase](https://supabase.com/).
2. In the Supabase SQL Editor, run the complete contents of `supabase/schema.sql`.
3. In Project Settings → API, copy the Project URL and anon/public key.
4. Open `supabase-config.js` and replace the two placeholder values.
5. For a deployed site, add your GitHub Pages URL to Supabase Authentication → URL Configuration → Site URL and Redirect URLs.
6. In Supabase Authentication settings, choose whether email confirmation is required.
7. Open the app, create an account, and sign in. Tasks created while signed in are stored in the cloud and protected by Row Level Security.

The anon/public key is designed to be exposed in browser applications. Never put a Supabase service-role key in this repository or frontend.

### Important data note

Local tasks are not automatically merged into a cloud account on first sign-in. Export a local JSON backup first; then import it after signing in if you want to transfer those tasks. When signed in, the cloud database is the source of truth for the active account.

## GitHub Pages deployment

The workflow in `.github/workflows/pages.yml` deploys the static app to GitHub Pages when changes are pushed to `main`. In the repository, open Settings → Pages and set Build and deployment source to **GitHub Actions**. After the workflow completes, GitHub will show the public site URL.

Cloud sync still needs the Supabase setup above. Without it, the deployed site operates in local browser mode.

## Database

See `supabase/schema.sql` for the PostgreSQL table, indexes, update trigger and Row Level Security policies.

## Tech stack

- HTML5, CSS3, vanilla JavaScript
- Supabase JavaScript client (CDN, optional cloud mode)
- Supabase Auth and PostgreSQL
- IndexedDB for the on-device task database; localStorage only for theme preference and one-time legacy-data migration

## Project structure

```
.
├── index.html
├── styles.css
├── app.js
├── supabase-config.js
├── supabase/schema.sql
└── .github/workflows/pages.yml
```

## License

MIT
