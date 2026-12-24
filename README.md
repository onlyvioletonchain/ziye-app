# Ziye · 紫页

Ziye is a Chinese-reading app for Vietnamese and English learners. It is a static Vite + React SPA with Cloudflare Pages Functions and Cloudflare D1. The production target is Cloudflare Pages, not another host.

## What is in the repo

- `src/` — the app: library, story detail, reader, quiz, vocabulary, review, profile.
- `functions/` — Pages Functions for invited email/password sign-in, optional Google sign-in, and progress sync.
- `migrations/0001_init.sql` — D1 table `reading_progress`.
- `migrations/0002_users.sql` — D1 table `users` for password hashes.
- `public/library/` — 23 stories, catalog, lexicon, covers, and sentence audio.
- `scripts/import-ziye-kit.mjs` — imports `Ziye-v17-Instant.json` and later flat-kit zips.
- `scripts/recover-base-stories.mjs` — rebuilds chapter text for the 9 base stories that are not inside the Instant examples.
- `DEPLOY-CLOUDFLARE.md` — Vietnamese and English deploy guide.

Chapter IDs stay stable. Base stories use IDs 0–60. Batch 1 uses 61–81. Batch 2 uses 82–104. Batch 3 uses 105–143. Importing a new kit never renumbers existing chapters.

## Local development

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173. Local dev uses the same invited email + password flow as production. Put `ALLOWED_EMAILS`, `INVITE_CODE`, and `SESSION_SECRET` in `.dev.vars` (gitignored). Progress is stored in `.data/ziye.sqlite` and mirrored in localStorage.

Useful commands:

```bash
npm run typecheck
npm test
npm run build
npm run prepare-library
npm run import-kit -- path/to/kit.zip
```

`prepare-library` rebuilds the 12 base stories from committed sources, then imports any kit zips found in `content/incoming/`. If a zip is missing, already imported kit stories stay in `public/library/`.

## Media URL

Covers and MP3s are addressed relative to one media prefix:

- build-time: `VITE_MEDIA_BASE_URL` (default `/library`)
- runtime: `MEDIA_BASE_URL` returned by `GET /api/config`

To move media to Cloudflare R2 later, upload `public/library/` and set both variables to the R2 public URL. Story JSON keeps relative paths such as `covers/cat.webp` and `audio/everyday-cat/everyday-cat-c01-s01.mp3`.

Eight base stories use covers cropped from the live library screenshot. Shore, time, suitcase, and gallery use stylized fallback covers because those illustrations were not in the attached kits. Base stories have no bundled Lin MP3s yet, so the reader falls back to the device Chinese voice. Batch 1, Batch 2, and Batch 3 kit stories include the original WebP covers and Lin sentence audio.

## Progress keys

Each signed-in user has isolated rows in D1:

`done:<chapterId>`, `best:<chapterId>`, `retry:<chapterId>`, `pos:<chapterId>`, `save:<word>`, `know:<word>`, `last:<storyId>`, `fav:<storyId>`, `checkin:<YYYY-MM-DD>`, plus `lang`, `theme`, `fontSize`, `py`, `tr`, `speed`, `blind`.

`GET /api/progress?after=<rev>` returns newer rows. `POST /api/progress` writes `{ entries: [{ key, value }] }`.

## Auth

- Production: invited email + password, stored as a PBKDF2-SHA256 hash in D1, then an HttpOnly session cookie.
- First-time setup needs the email on `ALLOWED_EMAILS` and the secret `INVITE_CODE`.
- Invite list: `ALLOWED_EMAILS`, comma-separated. Each email keeps isolated progress (`user_id` = email).
- Optional: Google Identity Services ID token, verified by the Pages Function, if `GOOGLE_CLIENT_ID` is set.
- Demo bypass: `DEV_AUTH_BYPASS=true` only. An empty `GOOGLE_CLIENT_ID` does not turn the bypass on.

See `DEPLOY-CLOUDFLARE.md` for the $0 Cloudflare Pages + D1 setup.
