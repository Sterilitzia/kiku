<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# kiku — project notes

Personal music player, web app, localhost-only. Single user.

## Architecture at a glance

```
src/
  app/
    layout.tsx            root (loads JetBrains Mono, mounts <Shell>)
    globals.css           design tokens (Tailwind v4 @theme)
    page.tsx              songs list (server component → listSongs())
    albums/page.tsx       albums grid (grouped by ID3 album)
    playlists/page.tsx    placeholder
    api/
      ingest/url          POST { url } → fetch → ID3 → R2 → DB
      ingest/youtube      POST { url } → yt-dlp → R2 → DB
      stream/[id]         302 → presigned R2 audio URL
      cover/[id]          302 → presigned R2 cover URL
  components/
    Shell.tsx             three-column grid + add-track modal mount
    LeftSidebar.tsx       nav: songs/albums/playlists + add-track button
    RightPlayer.tsx       art + transport + scrubber + volume
    AddTrackModal.tsx     url/youtube tabs
    SongRow.tsx           <SongList> render of songs
    PageHeader.tsx        shared "library / <title>" header
  lib/
    db.ts                 better-sqlite3 (.data/kiku.db), schema + queries
    r2.ts                 S3 client → R2, putObject + presignGet
    metadata.ts           music-metadata parseBuffer wrapper
    player-context.tsx    client-only audio + transport state
    types.ts              Song / Album / Playlist
```

## Conventions

- Lowercase UI copy ("songs", not "Songs"). Year0001 vibe.
- Mono font throughout. Display headings use the same font at weight 800.
- Color tokens come from `globals.css` `@theme` — don't hardcode hex in JSX.
  Use `text-fg`, `text-fg-muted`, `text-fg-dim`, `text-accent`,
  `bg-base`, `bg-surface`, `border-border`.
- Server components import from `@/lib/db`. Never import `db.ts` or `r2.ts`
  from a client component — they're `server-only`.
- Album-art served via `/api/cover/[id]` so the R2 bucket stays private.
- Songs use `crypto.randomUUID()`. R2 keys: `songs/{id}.mp3`, `covers/{id}`
  (no extension; content-type is stored at upload time).

## Doing surgery here

- DB at `.data/kiku.db` (gitignored). Delete to wipe the library.
- After ingest, client calls `router.refresh()` to re-pull server data.
- `better-sqlite3` is in `serverExternalPackages` (next.config.ts) so
  Turbopack leaves the native addon alone.
- The right-sidebar `<audio>` element is mounted inside `<PlayerProvider>`
  so it persists across route changes — don't move it into a page.

## Not yet done

See README "Roadmap" — playlist CRUD, vim keys, folder tree, iTunes
enrichment, in-app search.
