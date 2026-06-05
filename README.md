# kiku

Personal locally-hosted music player. MP3s live on Cloudflare R2, library DB
(SQLite) lives on disk, UI is Next.js.

## Stack

- Next.js 16 (App Router, Turbopack) + React 19 + TypeScript
- Tailwind v4 (CSS-first tokens in `src/app/globals.css`)
- `better-sqlite3` for the local library DB (`.data/kiku.db`)
- `@aws-sdk/client-s3` pointed at Cloudflare R2 for object storage
- `music-metadata` for ID3 tag + embedded cover extraction
- `yt-dlp` + `ffmpeg` (Homebrew) for the YouTube ingest path

## First-time setup

1. **Cloudflare R2 bucket**

   - Cloudflare Dashboard → R2 → Create bucket → name `kiku`
   - R2 → Manage R2 API Tokens → Create API token
     - Permissions: **Object Read & Write**, scoped to the `kiku` bucket
   - Copy the Account ID (from the R2 page), the Access Key ID, and Secret

2. **Env vars**

   ```
   cp .env.local.example .env.local
   # then fill in the four R2_* values
   ```

3. **Run**

   ```
   npm run dev
   # open http://localhost:3000
   ```

## How songs enter the library

- **Direct MP3 URL** — sidebar → `+ add track` → `url` tab → paste an
  `.mp3` URL. Server fetches it, reads ID3 tags + embedded art, uploads to R2.
- **YouTube URL** — same modal, `youtube` tab. Server runs:
  ```
  yt-dlp -x --audio-format mp3 --audio-quality 0 \
         --embed-thumbnail --add-metadata --no-playlist <url>
  ```
  then the file goes through the same metadata/upload path.

## Routes

- `GET /` — songs library
- `GET /albums` — albums grouped from ID3 album tags
- `GET /playlists` — placeholder (CRUD lands next phase)
- `POST /api/ingest/url` — `{ url }` → song row
- `POST /api/ingest/youtube` — `{ url }` → song row
- `GET /api/stream/[id]` — 302 → presigned R2 audio URL (10 min)
- `GET /api/cover/[id]` — 302 → presigned R2 cover URL

## Roadmap

- [x] Three-column shell (left nav / main / right player)
- [x] Direct MP3 + YouTube ingest
- [x] HTML5 audio playback via signed R2 streams
- [x] Songs view, albums view (auto-grouped)
- [ ] Playlist CRUD
- [ ] In-app search (YouTube)
- [ ] VSCode-style folder tree in the left sidebar
- [ ] rmpc-style vim keybindings
- [ ] iTunes Search API for album-art enrichment when ID3 has no cover
- [ ] Queue panel + shuffle / repeat modes
