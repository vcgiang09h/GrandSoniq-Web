export type DetailTarget =
  | { type: 'song'; id: string }
  | { type: 'album'; id: string }
  | { type: 'playlist'; id: string }
  | { type: 'artist'; id: string }
  | { type: 'publisher'; id: string }
  | { type: 'genre'; id: string; name?: string };
