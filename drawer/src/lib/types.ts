// Shared shapes between the web UI and the two native engines (Android Java, Windows Rust).

export interface Entry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  /** Milliseconds since 1970. */
  mtime: number;
  hidden: boolean;
}

export type RootKind = 'internal' | 'sd' | 'usb' | 'drive' | 'place' | 'pcloud' | 'mega';

export interface Root {
  id: string;
  label: string;
  path: string;
  kind: RootKind;
  total: number;
  free: number;
}

export interface ArchiveEntry {
  /** Path inside the archive, no leading slash, folders without a trailing slash. */
  path: string;
  isDir: boolean;
  size: number;
  mtime: number;
}

export interface TrashItem {
  id: string;
  name: string;
  origin: string;
  isDir: boolean;
  size: number;
  deleted: number;
}

export type JobKind = 'copy' | 'move' | 'delete' | 'extract' | 'archive' | 'download' | 'upload' | 'search';

export interface Progress {
  job: string;
  kind: JobKind;
  /** File being worked on. */
  name: string;
  done: number;
  total: number;
  files: number;
  filesTotal: number;
  state: 'running' | 'done' | 'error' | 'cancelled';
  error?: string;
}

export interface EngineStatus {
  platform: 'android' | 'windows' | 'preview';
  sdk: number;
  /** Android: "All files access" granted. Always true elsewhere. */
  allFiles: boolean;
  cacheDir: string;
}

export type ArchiveFormat = 'zip' | '7z' | 'tar.gz';

export interface FileItem {
  from: string;
  to: string;
}
