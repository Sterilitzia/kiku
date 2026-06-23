export type Song = {
  id: string;
  title: string;
  artist: string | null;
  album: string | null;
  duration: number | null;
  cover_url: string | null;
  storage_key: string;
  source: "url" | "youtube";
  source_url: string | null;
  added_at: number;
  liked_at: number | null;
};

export type Album = {
  name: string;
  artist: string | null;
  cover_url: string | null;
  song_count: number;
};

export type Playlist = {
  id: string;
  name: string;
  description: string | null;
  cover_key: string | null;
  created_at: number;
  song_count: number;
};

export type Draft = { title: string; artist: string; album: string };
