import { encodePreviewBitmap } from '../../../packages/editor/src/features/photo/embedded-preview-bitmap';
import type { DesktopPhotoEdits } from '../../../packages/editor/src/features/photo/photo-edit-storage';
import { appVersion } from '../../../packages/editor/src/lib/build-info';
import { createStartupAbout } from '../../../packages/editor/src/lib/startup-about';
import { applyTheme } from '../../../packages/editor/src/lib/appearance';
import {
  defaultDesktopConfig,
  type DesktopConfig,
} from '../../../packages/core/src/desktop-config';
import { registerSystemFonts } from './system-fonts';
import type { SystemFontFace } from '../../../packages/core/src/system-fonts';
import {
  browserPlatform,
  configurePlatform,
  type UpdateCheckResult,
  type PlatformServices,
} from '../../../packages/editor/src/lib/platform';
import { mountEditor } from '../../../packages/editor/src/mount';
import { getDesktopPlatform } from './platform.mts';

declare global {
  interface Window {
    frameLabDesktop?: {
      platform: string;
      photoEdits: DesktopPhotoEdits;
      recentPhotos: {
        subscribe(callback: (pathname: string) => void): () => void;
        read(pathname: string): Promise<{
          name: string;
          lastModified: number;
          bytes: Uint8Array<ArrayBuffer>;
        }>;
        register(pathname: string): ReturnType<DesktopPhotoEdits['register']>;
      };
      photoEditCommands: NonNullable<PlatformServices['photoEditCommands']>;
      rawAvailable(): Promise<boolean>;
      identifyRaw(
        bytes: ArrayBuffer,
      ): Promise<{ width: number; height: number } | undefined>;
      extractRawPreview(
        bytes: ArrayBuffer,
      ): Promise<
        | { bytes: ArrayBuffer; type: string }
        | { bytes: ArrayBuffer; width: number; height: number }
        | undefined
      >;
      decodeRawPhoto(bytes: ArrayBuffer): Promise<ArrayBuffer>;
      decodeRawPhotoLinear(
        bytes: ArrayBuffer,
        id: string,
      ): Promise<ArrayBuffer>;
      beginRawLinearFull(
        bytes: ArrayBuffer,
        id: string,
      ): Promise<{
        id: string;
        byteLength: number;
      }>;
      cancelRawDecode(id: string): Promise<void>;
      readRawLinearChunk(id: string, offset: number): Promise<ArrayBuffer>;
      releaseRawLinear(id: string): Promise<void>;
      readConfiguration(
        quality: number,
      ): Promise<{ config: DesktopConfig; warning: string }>;
      writeConfiguration(
        patch: Partial<DesktopConfig>,
        settingsSave?: boolean,
      ): Promise<{ config: DesktopConfig; warning: string }>;
      onConfigurationChanged(
        callback: (state: { config: DesktopConfig; warning: string }) => void,
      ): void;
      checkUpdates(): Promise<UpdateCheckResult>;
      openRelease(url: string): Promise<void>;
      openPhotoEditsFolder(): Promise<void>;
      revealConfiguration(): Promise<void>;
      readSystemFonts(): Promise<SystemFontFace[]>;
      readPresets(): Promise<string>;
      writePresets(
        source: string,
        touchedIds?: readonly string[],
      ): Promise<void>;
      saveFile(name: string, bytes: Uint8Array): Promise<'saved' | 'cancelled'>;
      updateHistoryMenu(state: {
        canUndo: boolean;
        canRedo: boolean;
        undoLabel?: string;
        redoLabel?: string;
      }): void;
      onCommand(
        callback: (
          command:
            | 'open'
            | 'export'
            | 'about'
            | 'settings'
            | 'check-updates'
            | 'undo'
            | 'redo',
        ) => void,
      ): () => void;
    };
  }
}
const desktop = window.frameLabDesktop;
if (!desktop) throw new Error('FrameLab desktop bridge is unavailable');
let systemFontsError: string | undefined;
try {
  registerSystemFonts(await desktop.readSystemFonts());
} catch {
  systemFontsError =
    'System fonts could not be read. Restart FrameLab to retry.';
}
let legacyQuality = 95;
try {
  legacyQuality = Number(localStorage.getItem('framelab.export-quality'));
} catch {
  /* Profile preferences may be unavailable. */
}
let configState = await desktop.readConfiguration(legacyQuality).catch(() => ({
  config: defaultDesktopConfig(),
  warning: 'Configuration could not be initialized. Settings may not be saved.',
}));
const configListeners = new Set<() => void>();
function publishConfig(state: typeof configState) {
  configState = state;
  applyTheme(state.config.theme);
  for (const changed of configListeners) changed();
}
applyTheme(configState.config.theme);
desktop.onConfigurationChanged(publishConfig);
let updateRequest: Promise<UpdateCheckResult> | undefined;
const checkUpdates = () => {
  updateRequest ??= desktop
    .checkUpdates()
    .catch((): UpdateCheckResult => ({ status: 'error' }))
    .finally(() => {
      updateRequest = undefined;
    });
  return updateRequest;
};

const rawBridge = desktop;
async function decodeRaw<T>(
  start: (id: string) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  const id = crypto.randomUUID();
  const cancel = () => {
    void rawBridge.cancelRawDecode(id).catch(() => {});
  };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    return await start(id);
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}

let fullDecodeQueue = Promise.resolve();
const recentPhotoPaths = new WeakMap<File, string>();
configurePlatform({
  ...((await desktop.rawAvailable())
    ? {
        identifyRaw: desktop.identifyRaw,
        decodeRawPhoto: desktop.decodeRawPhoto,
        async extractRawPreview(bytes) {
          const preview = await desktop.extractRawPreview(bytes);
          if (!preview) return undefined;
          return 'type' in preview
            ? new Blob([preview.bytes], { type: preview.type })
            : encodePreviewBitmap(
                new Uint8Array(preview.bytes),
                preview.width,
                preview.height,
              );
        },
        decodeRawPhotoLinear: (bytes, signal) =>
          decodeRaw((id) => desktop.decodeRawPhotoLinear(bytes, id), signal),
        decodeRawPhotoLinearFull: (bytes, signal) => {
          const pending = fullDecodeQueue.then(async () => {
            const decoded = await decodeRaw(
              (id) => desktop.beginRawLinearFull(bytes, id),
              signal,
            );
            try {
              signal?.throwIfAborted();
              const output = new Uint8Array(decoded.byteLength);
              const chunkSize = 8 * 1024 * 1024;
              for (
                let offset = 0;
                offset < output.length;
                offset += chunkSize
              ) {
                signal?.throwIfAborted();
                const chunk = await desktop.readRawLinearChunk(
                  decoded.id,
                  offset,
                );
                output.set(new Uint8Array(chunk), offset);
              }
              signal?.throwIfAborted();
              return output.buffer;
            } finally {
              await desktop.releaseRawLinear(decoded.id);
            }
          });
          fullDecodeQueue = pending.then(
            () => {},
            () => {},
          );
          return pending;
        },
      }
    : {}),
  configuration: {
    current: () => configState.config,
    warning: () => configState.warning,
    async save(patch) {
      try {
        publishConfig(
          await desktop.writeConfiguration(patch, 'historyLimit' in patch),
        );
      } catch (error) {
        if (!configState.warning)
          configState = {
            ...configState,
            warning:
              'Could not save configuration. Changes have not been applied; check file permissions and retry in Settings.',
          };
        for (const changed of configListeners) changed();
        throw error;
      }
    },
    subscribe(changed) {
      configListeners.add(changed);
      return () => {
        configListeners.delete(changed);
      };
    },
    reveal: () => desktop.revealConfiguration(),
  },
  systemFonts: true,
  systemFontsError,
  ...browserPlatform,
  photoEdits: {
    ...desktop.photoEdits,
    register(file) {
      const pathname = recentPhotoPaths.get(file);
      return pathname
        ? desktop.recentPhotos.register(pathname)
        : desktop.photoEdits.register(file);
    },
  },
  onRecentPhoto: (open) =>
    desktop.recentPhotos.subscribe((pathname) => {
      if (document.querySelector('dialog[open]')) return;
      open(async () => {
        const { bytes, name, lastModified } =
          await desktop.recentPhotos.read(pathname);
        const file = new File([bytes], name, { lastModified });
        recentPhotoPaths.set(file, pathname);
        return file;
      });
    }),
  openPhotoEditsFolder: desktop.openPhotoEditsFolder,
  photoEditCommands: desktop.photoEditCommands,
  updates: {
    startup: configState.config.checkUpdatesAtStartup
      ? checkUpdates()
      : undefined,
    check: checkUpdates,
    onCheckRequested: (listener) =>
      desktop.onCommand((command) => {
        if (command === 'check-updates') listener();
      }),
    openRelease: desktop.openRelease,
  },
  startupAbout: createStartupAbout(browserPlatform.storage, appVersion),
  presets: {
    read: () => desktop.readPresets(),
    write: (source, touchedIds) => desktop.writePresets(source, touchedIds),
  },
  async saveFile(blob, name) {
    return desktop.saveFile(name, new Uint8Array(await blob.arrayBuffer()));
  },
  updateHistoryMenu: (state) => desktop.updateHistoryMenu(state),
  onHistoryCommand: (run) =>
    desktop.onCommand((command) => {
      if (command === 'undo' || command === 'redo') run(command);
    }),
  onSettings: (show) =>
    desktop.onCommand((command) => {
      if (command === 'settings') show();
    }),
  onAbout: (show) =>
    desktop.onCommand((command) => {
      if (command === 'about') show();
    }),
});
desktop.onCommand((command) => {
  if (command === 'export' && !document.querySelector('dialog[open]'))
    document
      .querySelector<HTMLButtonElement>(
        '#export-actions [data-export-live] button:first-of-type',
      )
      ?.click();
  if (command === 'open' && !document.querySelector('dialog[open]'))
    document
      .querySelector<HTMLInputElement>('input[aria-label="Choose photos"]')
      ?.click();
});
mountEditor({
  platform: getDesktopPlatform(desktop.platform),
});
