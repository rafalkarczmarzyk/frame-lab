import { useId, useState } from 'react';
import { Info, FileSearch, FolderOpen, RotateCcw, X } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Switch } from '@/components/ui/switch';
import { Select } from '@/components/ui/select';
import { NumberField } from '@/components/ui/number-field';
import { InlineNotice } from '@/components/ui/inline-notice';

import {
  isAppTheme,
  themeOptions,
  type AppTheme,
} from '../../../../core/src/appearance';
import type { SettingsValues } from '../../../../core/src/desktop-config';
const defaults = {
  history: 100,
  checkUpdates: true,
  window: false,
  editStorage: 'global' as const,
};
function Help({ label, children }: { label: string; children: string }) {
  return (
    <IconButton
      label={`About ${label}`}
      tooltip={children}
      className="text-content-secondary"
    >
      <Info aria-hidden="true" className="size-4" />
    </IconButton>
  );
}
export function SettingsDialog({
  initial,
  theme = initial.theme,
  warning = '',
  onSave,
  onReveal,
  onOpenPhotoEditsFolder,
  onClose,
}: {
  initial: SettingsValues;
  warning?: string;
  theme?: AppTheme;
  onSave(
    values: Omit<SettingsValues, 'theme'> & { theme?: AppTheme },
  ): Promise<void>;
  onReveal?(): Promise<void>;
  onOpenPhotoEditsFolder?(): Promise<void>;
  onClose(): void;
}) {
  const [draft, setDraft] = useState(() => ({
    history: initial.historyLimit,
    checkUpdates: initial.checkUpdatesAtStartup,
    editStorage: initial.editStorage,
    window: initial.rememberWindow,
  }));
  const [draftTheme, setDraftTheme] = useState<AppTheme>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [openingFolder, setOpeningFolder] = useState(false);
  const [folderError, setFolderError] = useState('');
  const title = useId();
  const toggleClass =
    'flex-1 items-center [&_label]:text-sm [&_label]:font-semibold [&_label]:text-content-primary';
  return (
    <Modal
      titleId={title}
      onClose={onClose}
      busy={busy}
      className="w-[min(600px,94vw)]"
    >
      <form
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            await onSave({
              ...(draftTheme ? { theme: draftTheme } : {}),
              historyLimit: draft.history,
              editStorage: draft.editStorage,
              rememberWindow: draft.window,
              checkUpdatesAtStartup: draft.checkUpdates,
            });
            onClose();
          } catch {
            setError(
              onReveal
                ? 'Could not save settings. Check that the configuration file is writable and try again. Your changes have not been applied.'
                : 'Could not save settings. Check that browser storage is available and try again.',
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <header className="relative space-y-2 px-8 pb-6 pt-8">
          <div className="absolute right-3 top-3">
            <IconButton
              label="Close Settings"
              disabled={busy}
              tooltip="Close Settings"
              onClick={() => onClose()}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <h1 id={title} className="pr-12 font-display text-2xl font-semibold">
            Settings
          </h1>
        </header>
        <fieldset disabled={busy} className="space-y-6 border-0 px-8 pb-8">
          {warning && <InlineNotice tone="warning">{warning}</InlineNotice>}
          <section
            aria-labelledby={`${title}-appearance`}
            className="space-y-3"
          >
            <h2
              id={`${title}-appearance`}
              className="text-xs font-semibold uppercase tracking-wider text-content-secondary"
            >
              Appearance
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-panel-border bg-accordion-base p-4">
              <span className="text-sm font-semibold">Theme</span>
              <Select
                aria-label="Theme"
                value={draftTheme ?? theme}
                options={themeOptions}
                onValueChange={(value) => {
                  if (isAppTheme(value)) setDraftTheme(value);
                }}
              />
            </div>
          </section>
          {onReveal && (
            <>
              <section
                aria-labelledby={`${title}-editing`}
                className="space-y-3"
              >
                <h2
                  id={`${title}-editing`}
                  className="text-xs font-semibold uppercase tracking-wider text-content-secondary"
                >
                  Editing
                </h2>
                <div className="flex items-center gap-2 rounded-xl border border-panel-border bg-accordion-base p-4">
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    Undo steps per photo
                  </span>
                  <Help label="undo history">
                    Keep 1–1000 steps per photo. Lowering the limit removes
                    older steps when you save.
                  </Help>
                  <NumberField
                    className="w-28 shrink-0"
                    hideLabel
                    label="Undo steps per photo"
                    value={draft.history}
                    min={1}
                    max={1000}
                    onValueChange={(history) => {
                      if (Number.isInteger(history))
                        setDraft({ ...draft, history });
                    }}
                  />
                </div>
                <div className="space-y-3 rounded-xl border border-panel-border bg-accordion-base p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Edit storage</span>
                    <Select
                      aria-label="Edit storage"
                      value={draft.editStorage}
                      options={[
                        { value: 'adjacent', label: 'Next to the photo' },
                        { value: 'global', label: 'FrameLab folder' },
                      ]}
                      onValueChange={(editStorage) => {
                        if (
                          editStorage === 'adjacent' ||
                          editStorage === 'global'
                        )
                          setDraft({ ...draft, editStorage });
                      }}
                    />
                  </div>
                  {onOpenPhotoEditsFolder && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<FolderOpen aria-hidden="true" />}
                      disabled={openingFolder}
                      onClick={async () => {
                        setOpeningFolder(true);
                        setFolderError('');
                        try {
                          await onOpenPhotoEditsFolder();
                        } catch {
                          setFolderError('Could not open the FrameLab folder.');
                        } finally {
                          setOpeningFolder(false);
                        }
                      }}
                    >
                      Open FrameLab folder
                    </Button>
                  )}
                  {folderError && (
                    <InlineNotice tone="error">{folderError}</InlineNotice>
                  )}
                </div>
              </section>
              <section
                aria-labelledby={`${title}-startup`}
                className="space-y-3"
              >
                <h2
                  id={`${title}-startup`}
                  className="text-xs font-semibold uppercase tracking-wider text-content-secondary"
                >
                  On startup
                </h2>
                <div className="divide-y divide-panel-border rounded-xl border border-panel-border bg-accordion-base">
                  <div className="flex items-center gap-2 p-4">
                    <Switch
                      className={toggleClass}
                      label="Remember window position and size"
                      checked={draft.window}
                      onCheckedChange={(window) =>
                        setDraft({ ...draft, window })
                      }
                    />
                    <Help label="window restoration">
                      Restore the window position, size and maximized state on
                      next startup. Off by default. Turning it off uses the
                      default window layout after restart; your current window
                      stays unchanged.
                    </Help>
                  </div>
                  <div className="flex items-center gap-2 p-4">
                    <Switch
                      className={toggleClass}
                      label="Check for updates at startup"
                      checked={draft.checkUpdates}
                      onCheckedChange={(checkUpdates) =>
                        setDraft({ ...draft, checkUpdates })
                      }
                    />
                    <Help label="update checks">
                      Check GitHub Releases when FrameLab opens. Available
                      updates link to their release page. Check for Updates is
                      also available from the application menu.
                    </Help>
                  </div>
                </div>
              </section>
              <section
                aria-labelledby={`${title}-configuration`}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id={`${title}-configuration`}
                    className="text-xs font-semibold uppercase tracking-wider text-content-secondary"
                  >
                    Configuration
                  </h2>
                  <Help label="configuration file">
                    Restart FrameLab after editing config.json manually. Saving
                    settings or automatic preferences while the app is running
                    may overwrite your file edits.
                  </Help>
                </div>
                <div className="space-y-3 rounded-xl border border-panel-border bg-accordion-base p-4">
                  <p className="break-all font-mono text-xs text-content-secondary">
                    ~/FrameLab/config.json
                  </p>
                  <Button
                    variant="outline"
                    icon={<FileSearch aria-hidden="true" />}
                    onClick={() => {
                      void onReveal().then(
                        () =>
                          setMessage(
                            'Configuration file shown in your file manager.',
                          ),
                        () =>
                          setMessage('Could not show the configuration file.'),
                      );
                    }}
                  >
                    Show configuration file
                  </Button>
                  {message && <InlineNotice>{message}</InlineNotice>}
                </div>
              </section>
            </>
          )}
          {error && <InlineNotice tone="error">{error}</InlineNotice>}
        </fieldset>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-panel-border px-8 py-5">
          <Button
            variant="outline"
            icon={<RotateCcw aria-hidden="true" />}
            disabled={busy}
            onClick={() => {
              setDraft(defaults);
              setDraftTheme('classic');
              setError('');
            }}
          >
            Restore defaults
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
