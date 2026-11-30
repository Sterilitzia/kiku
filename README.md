# kiku
<img width="2952" height="1598" alt="image" src="https://github.com/user-attachments/assets/6f92a81d-b49f-4a2e-8f29-eb66f27be845" />
A self-hosted music player for one person, running on your own machine.
Add songs from YouTube or a direct audio link, and kiku keeps them in a local library with album art, lyrics and playlists.

## Features

- Songs, albums, playlists and liked songs.
- Search YouTube from inside the app (`⌘/Ctrl + F`) and add a single song or a whole album.
- Add a song from any direct audio URL (mp3, m4a, ogg, ...).
- Album art and metadata from the file itself, filled in from MusicBrainz and iTunes when missing.
- Synced lyrics from [LRCLIB](https://lrclib.net).
- Five-band equalizer, queue, shuffle and repeat.
- Light and dark themes, keyboard-first controls (see settings → controls → view).

## Requirements

- [Node.js](https://nodejs.org) 20.9 or newer.
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org) on your `PATH`, for adding music from YouTube.
  On macOS: `brew install yt-dlp ffmpeg`.
  Adding songs from direct audio URLs works without them.

## Getting started

```sh
git clone https://github.com/sterilitzia/kiku.git
cd kiku
npm install
npm run build
npm start
```

Open <http://localhost:3000>.
That's it: no accounts or configuration needed.

After pulling updates, run `npm run build` again before `npm start`.

## Where your music lives

Everything is stored in the `.data/` folder inside the project:

- `.data/kiku.db` is the library database (SQLite).
- `.data/media/` holds the audio files and covers.
- `.data/covers-dithered/` is a cache of rendered covers and is safe to delete.

To back up your library, copy `.data/`.
To start over, delete it.

### Optional: store music in Cloudflare R2

If you'd rather keep audio in the cloud, kiku can use a [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket instead of local disk.
The library database stays local either way.

1. Create a bucket in the Cloudflare dashboard.
2. Under R2 → Manage R2 API Tokens, create a token with **Object Read & Write** permission for that bucket.
3. Copy `.env.example` to `.env.local` and fill in `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`.
4. Restart kiku.

Set all four variables or none.
Switching backends doesn't move existing songs, and songs stored on the other backend won't play, so pick one before building up a library.

## Troubleshooting

**YouTube says "Sign in to confirm you're not a bot".**
Set `YT_COOKIES_FROM_BROWSER` in `.env.local` to a browser you're signed in to YouTube with (for example `firefox` or `chrome`), and yt-dlp will use its cookies.

**YouTube downloads suddenly fail.**
YouTube changes often; update yt-dlp (`brew upgrade yt-dlp` or `yt-dlp -U`).

**Can I open kiku from another device?**
kiku listens on `127.0.0.1` only, on purpose: it has no login, and anyone who can reach it can add and delete music.
If you understand that, run `npx next start -H 0.0.0.0` to expose it on your network.

## Development

```sh
npm run dev    # hot-reloading dev server on http://localhost:3000
npm run lint
```

Built with Next.js (App Router), React, TypeScript, Tailwind CSS and better-sqlite3.

## License

[MIT](LICENSE)
