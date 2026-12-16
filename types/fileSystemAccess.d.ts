// The parts of the File System Access API that TypeScript's DOM types leave out (Chrome and Edge only, so the
// picker is optional: check it exists first). Used by lib/export/daily.ts.
interface FileSystemHandle {
  queryPermission(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  /** Needs a click: the browser asks the user. */
  requestPermission(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}
interface Window {
  /** Needs a click. Rejects with an AbortError when the user closes the picker. */
  showDirectoryPicker?(options?: { id?: string; mode?: "read" | "readwrite" }): Promise<FileSystemDirectoryHandle>;
}
