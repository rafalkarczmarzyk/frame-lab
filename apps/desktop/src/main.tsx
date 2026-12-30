import type { RecentFileService } from '../../../packages/editor/src/lib/recent-files';
import type {
  RollProjectCommand,
  RollSource,
} from '../../../packages/editor/src/lib/platform';
import { encodePreviewBitmap } from '../../../packages/editor/src/features/photo/embedded-preview-bitmap';
import type { DesktopPhotoEdits } from '../../../packages/editor/src/features/photo/photo-edit-storage';
import { appVersion } from '../../../packages/editor/src/lib/build-info';
import { createStartupAbout } from '../../../packages/editor/src/lib/startup-about';
import { applyTheme } from '../../../packages/editor/src/lib/appearance';
import {
  defaultDesktopConfig,
  type DesktopConfig,
} from '../../../packages/core/src/desktop-config';
import {
  browserPlatform,
  configurePlatform,
  type UpdateCheckResult,
  type PlatformServices,
  type RawPhotoInfo,
} from '../../../packages/editor/src/lib/platform';
import { mountEditor } from '../../../packages/editor/src/mount';
import { getDesktopPlatform } from './platform.mts';

declare global {
  interface Window {
    frameLabDesktop?: {
      platform: string;
      photoEdits: DesktopPhotoEdits;
      calibrationFiles: {
        write(name: string, bytes: ArrayBuffer): Promise<void>;
        read(name: string): Promise<Uint8Array<ArrayBuffer>>;
        remove(name: string): Promise<void>;
      };
      recentPhotos: {
        list: RecentFileService['list'];
        preview: RecentFileService['preview'];
        remove: RecentFileService['remove'];
        subscribe: RecentFileService['subscribe'];
        onOpen: RecentFileService['onOpen'];
        read(pathname: string): Promise<{
          name: string;
          lastModified: number;
          bytes: Uint8Array<ArrayBuffer>;
        }>;
        register(
          pathname: string,
          remember?: boolean,
        ): ReturnType<DesktopPhotoEdits['register']>;
      };
      photoEditCommands: NonNullable<PlatformServices['photoEditCommands']>;
      rawAvailable(): Promise<boolean>;
      identifyRaw(bytes: ArrayBuffer): Promise<RawPhotoInfo | undefined>;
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
        forRoll?: boolean,
      ): Promise<ArrayBuffer>;
      beginRawLinearFull(
        bytes: ArrayBuffer,
        id: string,
        forRoll?: boolean,
      ): Promise<{
        id: string;
        byteLength: number;
        chunkSize: number;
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
      revealConfiguration(): Promise<void>;
      readPresets(): Promise<string>;
      writePresets(
        source: string,
        touchedIds?: readonly string[],
      ): Promise<void>;
      rollProjects: {
        remember(file: File, token?: string): Promise<void>;
        open(
          id?: string,
          previewOnly?: boolean,
        ): Promise<
          { token: string; name: string; document: string } | undefined
        >;
        save(
          name: string,
          document: string,
          sources: {
            id: string;
            file?: File;
            recentPath?: string;
            projectFile?: File;
            projectToken?: string;
            frameId?: string;
          }[],
        ): Promise<'saved' | 'cancelled'>;
        locate(project: File, token?: string): Promise<string[]>;
        read(
          project: File,
          id: string,
          token?: string,
        ): Promise<{
          bytes: Uint8Array<ArrayBuffer>;
          name: string;
          lastModified: number;
        }>;
      };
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
            | RollProjectCommand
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
async function readDesktopRoll(id?: string, previewOnly?: boolean) {
  const opened = await desktop?.rollProjects.open(id, previewOnly);
  if (!opened) return;
  const file = new File([opened.document], opened.name, {
    type: 'application/json',
  });
  openedRolls.set(file, opened.token);
  return file;
}

const recentPhotoPaths = new WeakMap<File, string>();
const openedRolls = new WeakMap<File, string>();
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
        decodeRawPhotoLinear: (bytes, signal, forRoll) =>
          decodeRaw(
            (id) => desktop.decodeRawPhotoLinear(bytes, id, forRoll),
            signal,
          ),
        decodeRawPhotoLinearFull: (bytes, signal, forRoll) => {
          const pending = fullDecodeQueue.then(async () => {
            const decoded = await decodeRaw(
              (id) => desktop.beginRawLinearFull(bytes, id, forRoll),
              signal,
            );
            try {
              signal?.throwIfAborted();
              const output = new Uint8Array(decoded.byteLength);
              const { chunkSize } = decoded;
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
                if (
                  chunk.byteLength !==
                  Math.min(chunkSize, output.length - offset)
                )
                  throw Error('The decoded RAW chunk is incomplete.');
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
    async save(patch, source) {
      try {
        publishConfig(
          await desktop.writeConfiguration(patch, source === 'settings'),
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
  ...browserPlatform,
  calibrationFiles: {
    write: async (name, file) =>
      desktop.calibrationFiles.write(name, await file.arrayBuffer()),
    read: async (name) =>
      (await desktop.calibrationFiles.read(name)).slice().buffer,
    remove: (name) => desktop.calibrationFiles.remove(name),
  },
  photoEdits: {
    ...desktop.photoEdits,
    register(file, remember) {
      const pathname = recentPhotoPaths.get(file);
      return pathname
        ? desktop.recentPhotos.register(pathname, remember)
        : desktop.photoEdits.register(file, remember);
    },
  },
  recentFiles: {
    list: desktop.recentPhotos.list,
    preview: desktop.recentPhotos.preview,
    remove: desktop.recentPhotos.remove,
    subscribe: desktop.recentPhotos.subscribe,
    onOpen: desktop.recentPhotos.onOpen,
    async read(entry, previewOnly) {
      if (entry.kind === 'roll') return readDesktopRoll(entry.id, previewOnly);
      const { bytes, name, lastModified } = await desktop.recentPhotos.read(
        entry.id,
      );
      const file = new File([bytes], name, { lastModified });
      recentPhotoPaths.set(file, entry.id);
      return file;
    },
  },
  photoEditCommands: desktop.photoEditCommands,
  rollProjects: {
    open: readDesktopRoll,
    remember: (file) =>
      desktop.rollProjects.remember(file, openedRolls.get(file)),
    save(project, sources, name) {
      return desktop.rollProjects.save(
        name,
        JSON.stringify(project),
        [...sources].map(([id, source]) =>
          source instanceof File
            ? { id, file: source, recentPath: recentPhotoPaths.get(source) }
            : {
                id,
                projectFile: source.projectFile,
                projectToken: openedRolls.get(source.projectFile),
                frameId: source.frameId,
              },
        ),
      );
    },
    async locateSources(projectFile, frames, signal) {
      const result = new Map<string, RollSource>();
      const token = openedRolls.get(projectFile);
      const ids = new Set(
        await desktop.rollProjects.locate(projectFile, token),
      );
      signal.throwIfAborted();
      for (const { id } of frames) {
        if (!ids.has(id)) continue;
        result.set(id, {
          projectFile,
          frameId: id,
          async read() {
            const { bytes, name, lastModified } =
              await desktop.rollProjects.read(projectFile, id, token);
            return new File([bytes], name, { lastModified });
          },
        });
      }
      return result;
    },
    subscribe(run) {
      return desktop.onCommand((command) => {
        if (
          command === 'new-roll' ||
          command === 'open-roll' ||
          command === 'roll-settings' ||
          command === 'save-roll' ||
          command === 'close-roll'
        )
          run(command);
      });
    },
  },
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
  onFileCommand: (run) =>
    desktop.onCommand((command) => {
      if (command === 'open' || command === 'export') run(command);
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
mountEditor({
  platform: getDesktopPlatform(desktop.platform),
});
