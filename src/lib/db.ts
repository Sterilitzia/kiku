import "server-only";
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import type { Song, Album, Playlist } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const dbPath = path.join(DATA_DIR, "kiku.db");

let _db: Database.Database | null = null;
function getDb() {
  if (_db) return _db;
  _db = new Database(dbPath);
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  _db.exec(`
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artist TEXT,
      album TEXT,
      duration REAL,
      cover_url TEXT,
      storage_key TEXT NOT NULL,
      source TEXT NOT NULL,
      source_url TEXT,
      added_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS playlist_songs (
      playlist_id TEXT NOT NULL,
      song_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      PRIMARY KEY (playlist_id, song_id),
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (song_id) REFERENCES songs(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_songs_added ON songs(added_at DESC);
    CREATE INDEX IF NOT EXISTS idx_songs_album ON songs(album);
    CREATE TABLE IF NOT EXISTS lyrics (
      song_id TEXT PRIMARY KEY,
      synced TEXT,
      plain TEXT,
      fetched_at INTEGER NOT NULL,
      FOREIGN KEY (song_id) REFERENCES songs(id) ON DELETE CASCADE
    );
  `);
  // Lightweight migration: add columns the original playlists schema lacked.
  const cols = _db
    .prepare(`PRAGMA table_info(playlists)`)
    .all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("description")) {
    _db.exec(`ALTER TABLE playlists ADD COLUMN description TEXT`);
  }
  if (!colNames.has("cover_key")) {
    _db.exec(`ALTER TABLE playlists ADD COLUMN cover_key TEXT`);
  }
  const songCols = _db
    .prepare(`PRAGMA table_info(songs)`)
    .all() as Array<{ name: string }>;
  const songColNames = new Set(songCols.map((c) => c.name));
  if (!songColNames.has("liked_at")) {
    _db.exec(`ALTER TABLE songs ADD COLUMN liked_at INTEGER`);
    _db.exec(`CREATE INDEX IF NOT EXISTS idx_songs_liked ON songs(liked_at DESC)`);
  }
  return _db;
}

export function insertSong(s: Song) {
  getDb()
    .prepare(
      `INSERT INTO songs (id,title,artist,album,duration,cover_url,storage_key,source,source_url,added_at)
       VALUES (@id,@title,@artist,@album,@duration,@cover_url,@storage_key,@source,@source_url,@added_at)`
    )
    .run(s);
}

export function listSongs(): Song[] {
  return getDb()
    .prepare(`SELECT * FROM songs ORDER BY added_at DESC`)
    .all() as Song[];
}

export function getSong(id: string): Song | null {
  return (
    (getDb().prepare(`SELECT * FROM songs WHERE id = ?`).get(id) as Song) ??
    null
  );
}

export function deleteSong(id: string) {
  getDb().prepare(`DELETE FROM songs WHERE id = ?`).run(id);
}

// Bulk delete — returns the songs that were actually removed so the caller
// can tear down their R2 objects. Runs the deletes in a single transaction.
export function deleteSongs(ids: string[]): Song[] {
  if (ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  const songs = db
    .prepare(`SELECT * FROM songs WHERE id IN (${placeholders})`)
    .all(...ids) as Song[];
  if (songs.length === 0) return [];
  const stmt = db.prepare(`DELETE FROM songs WHERE id = ?`);
  const tx = db.transaction(() => {
    for (const s of songs) stmt.run(s.id);
  });
  tx();
  return songs;
}

export function updateSong(
  id: string,
  fields: {
    title?: string;
    artist?: string | null;
    album?: string | null;
    cover_url?: string | null;
  }
) {
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  if (fields.title !== undefined) {
    sets.push("title = @title");
    params.title = fields.title;
  }
  if (fields.artist !== undefined) {
    sets.push("artist = @artist");
    params.artist = fields.artist;
  }
  if (fields.album !== undefined) {
    sets.push("album = @album");
    params.album = fields.album;
  }
  if (fields.cover_url !== undefined) {
    sets.push("cover_url = @cover_url");
    params.cover_url = fields.cover_url;
  }
  if (sets.length === 0) return;
  getDb()
    .prepare(`UPDATE songs SET ${sets.join(", ")} WHERE id = @id`)
    .run(params);
  // Lyrics cache was keyed off the now-stale name. Skip when the only change
  // is the cover_url — that doesn't affect lyrics matching.
  const identityChanged =
    fields.title !== undefined ||
    fields.artist !== undefined ||
    fields.album !== undefined;
  if (identityChanged) {
    getDb().prepare(`DELETE FROM lyrics WHERE song_id = ?`).run(id);
  }
}

export function renameAlbum(from: string, to: string) {
  getDb()
    .prepare(
      `DELETE FROM lyrics WHERE song_id IN (SELECT id FROM songs WHERE album = ?)`
    )
    .run(from);
  getDb()
    .prepare(`UPDATE songs SET album = @to WHERE album = @from`)
    .run({ from, to });
}

export function renameArtist(from: string, to: string) {
  getDb()
    .prepare(
      `DELETE FROM lyrics WHERE song_id IN (SELECT id FROM songs WHERE artist = ?)`
    )
    .run(from);
  getDb()
    .prepare(`UPDATE songs SET artist = @to WHERE artist = @from`)
    .run({ from, to });
}

export function getLyrics(
  id: string
): { synced: string | null; plain: string | null } | null {
  const row = getDb()
    .prepare(`SELECT synced, plain FROM lyrics WHERE song_id = ?`)
    .get(id) as { synced: string | null; plain: string | null } | undefined;
  return row ?? null;
}

export function saveLyrics(
  id: string,
  synced: string | null,
  plain: string | null
) {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO lyrics (song_id, synced, plain, fetched_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(id, synced, plain, Date.now());
}

export function getStats(): {
  songs: number;
  albums: number;
  playlists: number;
  liked: number;
} {
  const db = getDb();
  const songs = (
    db.prepare(`SELECT COUNT(*) AS c FROM songs`).get() as { c: number }
  ).c;
  const albums = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT album) AS c FROM songs WHERE album IS NOT NULL AND album <> ''`
      )
      .get() as { c: number }
  ).c;
  const playlists = (
    db.prepare(`SELECT COUNT(*) AS c FROM playlists`).get() as { c: number }
  ).c;
  const liked = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM songs WHERE liked_at IS NOT NULL`)
      .get() as { c: number }
  ).c;
  return { songs, albums, playlists, liked };
}

export function listLikedSongs(): Song[] {
  return getDb()
    .prepare(
      `SELECT * FROM songs WHERE liked_at IS NOT NULL ORDER BY liked_at DESC`
    )
    .all() as Song[];
}

export function setLikedAt(songId: string, likedAt: number | null) {
  getDb()
    .prepare(`UPDATE songs SET liked_at = ? WHERE id = ?`)
    .run(likedAt, songId);
}

export function getSongsByAlbum(name: string): Song[] {
  return getDb()
    .prepare(`SELECT * FROM songs WHERE album = ? ORDER BY added_at ASC`)
    .all(name) as Song[];
}

export function listAlbums(): Album[] {
  return getDb()
    .prepare(
      `SELECT album AS name, MAX(artist) AS artist, MAX(cover_url) AS cover_url, COUNT(*) AS song_count
       FROM songs WHERE album IS NOT NULL AND album <> ''
       GROUP BY album ORDER BY name`
    )
    .all() as Album[];
}

const PLAYLIST_SELECT = `
  SELECT p.id, p.name, p.description, p.cover_key, p.created_at,
    (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
  FROM playlists p
`;

export function listPlaylists(): Playlist[] {
  return getDb()
    .prepare(`${PLAYLIST_SELECT} ORDER BY p.created_at DESC`)
    .all() as Playlist[];
}

export function getPlaylist(id: string): Playlist | null {
  return (
    (getDb()
      .prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`)
      .get(id) as Playlist) ?? null
  );
}

export function createPlaylist(
  name: string,
  description: string | null = null
): Playlist {
  const id = randomUUID();
  getDb()
    .prepare(
      `INSERT INTO playlists (id, name, description, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(id, name, description, Date.now());
  return getPlaylist(id)!;
}

export function updatePlaylist(
  id: string,
  fields: {
    name?: string;
    description?: string | null;
    cover_key?: string | null;
  }
) {
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  if (fields.name !== undefined) {
    sets.push("name = @name");
    params.name = fields.name;
  }
  if (fields.description !== undefined) {
    sets.push("description = @description");
    params.description = fields.description;
  }
  if (fields.cover_key !== undefined) {
    sets.push("cover_key = @cover_key");
    params.cover_key = fields.cover_key;
  }
  if (sets.length === 0) return;
  getDb()
    .prepare(`UPDATE playlists SET ${sets.join(", ")} WHERE id = @id`)
    .run(params);
}

export function deletePlaylist(id: string) {
  getDb().prepare(`DELETE FROM playlists WHERE id = ?`).run(id);
}

export function getPlaylistSongs(playlistId: string): Song[] {
  return getDb()
    .prepare(
      `SELECT s.* FROM songs s
       JOIN playlist_songs ps ON ps.song_id = s.id
       WHERE ps.playlist_id = ?
       ORDER BY ps.position ASC, ps.song_id ASC`
    )
    .all(playlistId) as Song[];
}

export function addSongsToPlaylist(
  playlistId: string,
  songIds: string[]
): number {
  if (songIds.length === 0) return 0;
  const maxRow = getDb()
    .prepare(
      `SELECT COALESCE(MAX(position), 0) AS m FROM playlist_songs WHERE playlist_id = ?`
    )
    .get(playlistId) as { m: number };
  let pos = maxRow.m + 1;
  const stmt = getDb().prepare(
    `INSERT OR IGNORE INTO playlist_songs (playlist_id, song_id, position)
     VALUES (?, ?, ?)`
  );
  let added = 0;
  const tx = getDb().transaction(() => {
    for (const sid of songIds) {
      const r = stmt.run(playlistId, sid, pos++);
      if (r.changes > 0) added++;
    }
  });
  tx();
  return added;
}

export function removeSongFromPlaylist(playlistId: string, songId: string) {
  getDb()
    .prepare(
      `DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?`
    )
    .run(playlistId, songId);
}
