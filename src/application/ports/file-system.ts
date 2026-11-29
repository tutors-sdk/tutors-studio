/** Driven port: the lecturer's files. Tauri commands in the app, memory in tests, node:fs for the headless CLI. */
export interface DirEntry {
  name: string;
  kind: "file" | "dir";
  size?: number;
  /** True for a link on disk, listed as a file of its own: emptying the bin takes only the link (ADR 0074). */
  link?: boolean;
}

export interface FileSystemPort {
  /** Paths are "/"-separated and relative to the open course's root ("" is the root). */
  list(dir: string): Promise<DirEntry[]>;
  read(path: string): Promise<Uint8Array>;
  /** Creates parent folders as needed. */
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** Moves a file or a folder; fails if the target exists. Creates the target's parent folders. */
  move(from: string, to: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  /**
   * Removes a file, or a folder with nothing left in it: to roll back a write the same plan made, and to empty the
   * bin (ADR 0074). Never a folder that still holds anything.
   */
  remove(path: string): Promise<void>;
  /** Calls back when anything under the root changes; returns the unsubscribe. */
  watch(onChange: () => void): () => void;
}
