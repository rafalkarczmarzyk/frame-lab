import type { RecentFileService } from './recent-files';
import type {
  RollProject,
  RollProjectFrame,
} from '../../../core/src/roll-project';
import type { ScanExposure } from '../../../core/src/roll-development';
import type { PhotoEditCommand } from '../features/photo/use-photo-edit-actions';
import type { DesktopPhotoEdits } from '../features/photo/photo-edit-storage';
import type {
  DesktopConfig,
  SettingsValues,
} from '../../../core/src/desktop-config';
import type { PresetRepository } from '../features/presets/async-preset-store';
export interface AvailableUpdate {
  version: string;
  url: string;
}

export type UpdateCheckResult =
  | { status: 'available'; release: AvailableUpdate }
  | { status: 'current' | 'error' };

export interface RawPhotoInfo {
  width: number;
  height: number;
  flip?: number;
  exposure?: ScanExposure;
}

export type NativeRollSource = {
  projectFile: File;
  frameId: string;
  read(): Promise<File>;
};
export type RollSource = File | NativeRollSource;
export type RollProjectCommand =
  'new-roll' | 'open-roll' | 'save-roll' | 'roll-settings' | 'close-roll';

/** Platform services are installed once by the application entry point. */
export interface PlatformServices {
  photoEdits?: DesktopPhotoEdits;
  recentFiles?: RecentFileService;
  calibrationFiles?: {
    write(name: string, file: File): Promise<void>;
    read(name: string): Promise<ArrayBuffer>;
    remove(name: string): Promise<void>;
  };
  rollProjects?: {
    open(): Promise<File | undefined>;
    remember?(file: File): Promise<void>;
    save(
      project: RollProject,
      sources: ReadonlyMap<string, RollSource>,
      name: string,
    ): Promise<'saved' | 'cancelled'>;
    locateSources(
      file: File,
      frames: readonly RollProjectFrame[],
      signal: AbortSignal,
    ): Promise<ReadonlyMap<string, RollSource>>;
    subscribe(run: (command: RollProjectCommand) => void): () => void;
  };
  photoEditCommands?: {
    subscribe(callback: (command: PhotoEditCommand) => void): () => void;
    respondToClose(allow: boolean): void;
    updateMenu(state: {
      active: boolean;
      canImport?: boolean;
      dirty: boolean;
      roll?: boolean;
    }): void;
  };
  identifyRaw?: (bytes: ArrayBuffer) => Promise<RawPhotoInfo | undefined>;
  extractRawPreview?: (bytes: ArrayBuffer) => Promise<Blob | undefined>;
  decodeRawPhoto?: (bytes: ArrayBuffer) => Promise<ArrayBuffer>;
  decodeRawPhotoLinear?: (
    bytes: ArrayBuffer,
    signal?: AbortSignal,
    forRoll?: boolean,
  ) => Promise<ArrayBuffer>;
  decodeRawPhotoLinearFull?: (
    bytes: ArrayBuffer,
    signal?: AbortSignal,
    forRoll?: boolean,
  ) => Promise<ArrayBuffer>;
  updates?: {
    startup?: Promise<UpdateCheckResult>;
    check(): Promise<UpdateCheckResult>;
    onCheckRequested(listener: () => void): () => void;
    openRelease(url: string): Promise<void>;
  };
  startupAbout?: { readonly show: boolean; markShown(): void };
  configuration?: {
    current(): DesktopConfig;
    warning(): string;
    save(
      values: Partial<SettingsValues> & {
        exportQuality?: number;
        removeMetadata?: boolean;
      },
      source?: 'settings',
    ): Promise<void>;
    subscribe(changed: () => void): () => void;
    reveal(): Promise<void>;
  };
  onFileCommand?: (run: (command: 'open' | 'export') => void) => () => void;
  onSettings?: (show: () => void) => () => void;
  onHistoryCommand?: (run: (direction: 'undo' | 'redo') => void) => () => void;
  updateHistoryMenu?: (state: {
    canUndo: boolean;
    canRedo: boolean;
    undoLabel?: string;
    redoLabel?: string;
  }) => void;
  systemFonts?: boolean;
  systemFontsError?: string;
  saveFile(
    blob: Blob,
    name: string,
  ): Promise<'download-started' | 'saved' | 'cancelled'>;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  presets?: PresetRepository;
  /** Subscribe to an About action supplied by a native application menu. */
  onAbout?: (show: () => void) => () => void;
}
export const browserPlatform: PlatformServices = {
  async saveFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return 'download-started';
  },
  storage: {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
};
let services = browserPlatform;
export function configurePlatform(platform: PlatformServices) {
  services = platform;
}
export function platform() {
  return services;
}

export function photoFormats() {
  return platform().decodeRawPhoto ? 'JPG, PNG or RAW' : 'JPG or PNG';
}
