interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
  getTitlebarAreaRect(): DOMRect;
}

interface Navigator {
  readonly windowControlsOverlay?: WindowControlsOverlay;
}

/* Says something to a screen reader, without an element for it. */
interface Document {
  ariaNotify?(
    announcement: string,
    options?: { priority?: 'normal' | 'high' },
  ): void;
}

interface LaunchParams {
  readonly targetURL?: string;
}

interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void): void;
}

interface Window {
  readonly launchQueue?: LaunchQueue;
  readonly LaunchParams?: { readonly prototype: LaunchParams };
}

/* Dropping and opening files: the File System Access API, in Chromium. */
interface DataTransferItem {
  getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}

type FileSystemPermissionMode = 'read' | 'readwrite';

interface FileSystemHandle {
  queryPermission?(descriptor?: {
    mode?: FileSystemPermissionMode;
  }): Promise<PermissionState>;
  requestPermission?(descriptor?: {
    mode?: FileSystemPermissionMode;
  }): Promise<PermissionState>;
}

interface FileSystemDirectoryHandle {
  values(): AsyncIterableIterator<FileSystemHandle>;
}

interface Window {
  showDirectoryPicker?(options?: {
    id?: string;
    mode?: FileSystemPermissionMode;
    startIn?: FileSystemHandle;
  }): Promise<FileSystemDirectoryHandle>;
}

interface LaunchParams {
  /** The files the app was opened with, as a file handler. */
  readonly files?: readonly FileSystemHandle[];
}
