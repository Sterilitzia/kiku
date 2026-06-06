import "server-only";
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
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
  `);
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

export function updateSong(
  id: string,
  fields: { title?: string; artist?: string | null; album?: string | null }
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
  if (sets.length === 0) return;
  getDb()
    .prepare(`UPDATE songs SET ${sets.join(", ")} WHERE id = @id`)
    .run(params);
}

export function renameAlbum(from: string, to: string) {
  getDb()
    .prepare(`UPDATE songs SET album = @to WHERE album = @from`)
    .run({ from, to });
}

export function renameArtist(from: string, to: string) {
  getDb()
    .prepare(`UPDATE songs SET artist = @to WHERE artist = @from`)
    .run({ from, to });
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

export function listPlaylists(): Playlist[] {
  return getDb()
    .prepare(
      `SELECT p.id, p.name, p.created_at,
        (SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) AS song_count
       FROM playlists p ORDER BY p.created_at DESC`
    )
    .all() as Playlist[];
}
