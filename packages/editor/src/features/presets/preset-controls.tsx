import { isPresetModified } from './preset-modified';
import { platform } from '@/lib/platform';
import { AsyncPresetStore } from './async-preset-store';
import { createId } from '@/lib/create-id';
import { PresetToolbar } from './preset-toolbar';
import { CategoryFilter } from '@/components/ui/category-filter';
import { PickerList } from '@/components/ui/picker-list';
import { builtinPresets } from '@/domain/builtin-presets';
import { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Download,
  Upload,
  Save,
  Copy,
  Trash2,
  Settings2,
  Pencil,
  X,
} from 'lucide-react';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { createPortal } from 'react-dom';
import { FloatingPanel } from '@/components/layout/floating-panel';
import { IconButton } from '@/components/ui/icon-button';
import type { CaptionLayout } from '../../../../core/src/caption-layout';
import type { SvgAsset } from '../../../../core/src/svg-asset';
import {
  createPreset,
  parsePreset,
  copyPresetName,
  presetNameLimit,
  presetStorageKey,
  type LayoutPreset,
} from '../../../../core/src/presets';
import { prepareImageAssets } from '../caption/image-assets';
import { svgIcon } from '../caption/svg-icons';

type PresetIdentity = { id: string; name: string };
type PresetCollection<P> = {
  presets: P[];
  ready: Promise<void>;
  warning: string;
  issues: string[];
  original: string | null;
  commit: (update: (current: P[]) => P[]) => Promise<P[]>;
};
type PresetControlProps<P> = {
  onApply: (preset: P) => void;
  disabled?: boolean;
  panelHost: HTMLElement | null;
  toolbarHost: HTMLElement | null;
  initialPresetId?: string;
  selectedPresetId?: string;
  onSelectedPresetChange?: (id: string) => void;
  onBrowse: () => void;
  onClose: () => void;
};

export function PresetControls({
  layout,
  icons,
  persist = true,
  ...props
}: PresetControlProps<LayoutPreset> & {
  layout: CaptionLayout;
  icons: SvgAsset[];
  persist?: boolean;
}) {
  return (
    <PresetLibraryControls
      {...props}
      builtinPresets={builtinPresets}
      createCollection={() =>
        new AsyncPresetStore(
          persist
            ? (platform().presets ?? {
                read: async () =>
                  platform().storage.getItem(presetStorageKey) ?? '[]',
                write: async (source) =>
                  platform().storage.setItem(presetStorageKey, source),
              })
            : { read: async () => '[]', write: async () => {} },
          svgIcon,
        )
      }
      capture={(id, name, template) =>
        createPreset(id, name, layout, icons, template)
      }
      duplicate={(id, name, source) =>
        createPreset(id, name, source.layout, source.icons, source)
      }
      parse={(source) => parsePreset(source, svgIcon)}
      prepareImport={async (preset) => {
        await Promise.all(
          preset.layout.containers.map((container) =>
            prepareImageAssets(container.images),
          ),
        );
      }}
      isModified={(preset) => isPresetModified(preset, layout, icons)}
      subject="layout"
    />
  );
}

export function PresetLibraryControls<P extends PresetIdentity>({
  onApply,
  disabled: disabledProp = false,
  panelHost,
  toolbarHost,
  initialPresetId = 'builtin-default',
  selectedPresetId,
  onSelectedPresetChange,
  onBrowse,
  onClose,
  builtinPresets,
  createCollection,
  capture,
  duplicate,
  parse,
  prepareImport,
  isModified,
  subject,
}: PresetControlProps<P> & {
  builtinPresets: readonly P[];
  createCollection: () => PresetCollection<P>;
  capture: (id: string, name: string, template?: P) => P;
  duplicate: (id: string, name: string, source: P) => P;
  parse: (source: string) => P;
  prepareImport?: (preset: P) => Promise<void>;
  isModified: (preset: P | undefined) => boolean;
  subject: 'layout' | 'color settings';
}) {
  const actionHost = toolbarHost ?? document.getElementById('preset-actions');
  const importInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [pendingPreset, setPendingPreset] = useState<P | null>(null);
  const [pendingDelete, setPendingDelete] = useState<P | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const revealPresets = () => {
    setQuery('');
    setCategory('all');
  };
  const [collection] = useState(createCollection);
  const [presets, setPresets] = useState(collection.presets);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const disabled = disabledProp || !loaded || saving;
  useEffect(() => {
    let active = true;
    collection.ready
      .then(() => {
        if (active) {
          setPresets(collection.presets);
          setLoaded(true);
        }
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      });
    return () => {
      active = false;
    };
  }, [collection]);
  const [localSelected, setLocalSelected] = useState(initialPresetId);
  const selected = selectedPresetId ?? localSelected;
  const setSelected = (id: string) => {
    if (onSelectedPresetChange) onSelectedPresetChange(id);
    else setLocalSelected(id);
  };
  const [name, setName] = useState('');
  const [naming, setNaming] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [draftPreset, setDraftPreset] = useState<P | null>(null);
  const allPresets = [...builtinPresets, ...presets];
  const search = query.trim().toLocaleLowerCase();
  const visibleGroups = [
    { id: 'builtin', label: 'Built-in', presets: builtinPresets },
    { id: 'user', label: 'Your presets', presets },
  ]
    .filter((group) => category === 'all' || category === group.id)
    .map((group) => ({
      ...group,
      presets: group.presets.filter((preset) =>
        preset.name.toLocaleLowerCase().includes(search),
      ),
    }))
    .filter((group) => group.presets.length > 0);
  const current = allPresets.find((preset) => preset.id === selected);
  const builtin = builtinPresets.some((preset) => preset.id === selected);
  const dirty = isModified(current);
  const startCopy = () => {
    setDraftPreset(null);
    setRenameId(null);
    setName(current ? copyPresetName(current.name) : '');
    setNaming(true);
    onBrowse();
  };
  const startDuplicate = (preset: P) => {
    setDraftPreset(structuredClone(preset));
    setRenameId(null);
    setName(copyPresetName(preset.name));
    setNaming(true);
    setError('');
    onBrowse();
  };
  const store = async (update: (current: P[]) => P[]) => {
    try {
      setSaving(true);
      setPresets(await collection.commit(update));
      setError('');
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save presets.',
      );
      return false;
    } finally {
      setSaving(false);
    }
  };
  const save = async (replace: boolean) => {
    const title = replace && current ? current.name : name.trim();
    if (!title) {
      setError('Enter a preset name.');
      return;
    }
    const id = replace && current && !builtin ? current.id : createId();
    const preset =
      draftPreset && !replace
        ? duplicate(id, title, draftPreset)
        : capture(id, title, current);
    const next = (latest: P[]) =>
      replace && current && !builtin
        ? latest.map((item) => (item.id === current.id ? preset : item))
        : [...latest, preset];
    if (await store(next)) {
      if (!draftPreset || replace) setSelected(preset.id);
      setDraftPreset(null);
      setNaming(false);
      if (!replace) revealPresets();
    }
  };
  const apply = (preset: P) => {
    if (!onSelectedPresetChange) setSelected(preset.id);
    setName(preset.name);
    setDraftPreset(null);
    setNaming(false);
    setError('');
    onApply(structuredClone(preset));
  };
  const requestApply = (preset: P) => {
    if (dirty) setPendingPreset(preset);
    else apply(preset);
  };
  const form = naming && (
    <form
      className="selected-settings-panel space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (renameId) {
          if (!name.trim()) {
            setError('Enter a preset name.');
            return;
          }
          if (
            await store((latest) =>
              latest.map((p) =>
                p.id === renameId ? { ...p, name: name.trim() } : p,
              ),
            )
          ) {
            setNaming(false);
            setRenameId(null);
            revealPresets();
          }
        } else save(false);
      }}
    >
      <Field label="Preset name">
        {(id) => (
          <Input
            id={id}
            className="w-full"
            value={name}
            maxLength={presetNameLimit}
            autoFocus
            data-panel-initial-focus
            disabled={disabled}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" type="submit" disabled={disabled}>
          <Save />
          Save
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setNaming(false);
            setRenameId(null);
            setDraftPreset(null);
            setError('');
          }}
        >
          <X />
          Cancel
        </Button>
      </div>
    </form>
  );
  return (
    <>
      {actionHost &&
        createPortal(
          <PresetToolbar
            subject={subject}
            live
            selected={selected}
            options={allPresets.map((preset, index) => ({
              value: preset.id,
              label: preset.name,
              separatorBefore: index === builtinPresets.length,
            }))}
            onSelect={(id) =>
              requestApply(allPresets.find((preset) => preset.id === id)!)
            }
            modified={!!dirty}
            disabled={disabled}
            saveDisabled={!!current && !builtin && !dirty}
            onSave={() => (current && !builtin ? save(true) : startCopy())}
            items={[
              {
                label: 'Reset to saved',
                icon: <RotateCcw />,
                disabled: disabled || !current || !dirty,
                onSelect: () => {
                  if (current) requestApply(current);
                },
              },
              {
                label: 'Save as new',
                icon: <Save />,
                disabled,
                onSelect: startCopy,
              },
              {
                label: 'Duplicate',
                disabledReason: !current
                  ? 'Select a preset to duplicate it'
                  : undefined,
                icon: <Copy />,
                disabled: disabled || !current,
                onSelect: () => {
                  if (current) startDuplicate(current);
                },
              },
              {
                label: 'Rename',
                disabledReason: !current
                  ? 'Select a user preset to rename it'
                  : builtin
                    ? 'Built-in presets cannot be renamed'
                    : undefined,
                icon: <Pencil />,
                disabled: disabled || !current || builtin,
                onSelect: () => {
                  if (!current || builtin) return;
                  setDraftPreset(null);
                  setRenameId(current.id);
                  setName(current.name);
                  setNaming(true);
                  setError('');
                  onBrowse();
                },
              },
              {
                label: 'Manage presets',
                icon: <Settings2 />,
                disabled,
                separatorBefore: true,
                onSelect: () => {
                  setNaming(false);
                  setRenameId(null);
                  setDraftPreset(null);
                  onBrowse();
                },
              },
            ]}
            warning={
              collection.warning || (!panelHost && error) ? (
                <IconButton
                  label="Preset warning — manage presets"
                  onClick={onBrowse}
                >
                  <Settings2 />
                </IconButton>
              ) : undefined
            }
          />,
          actionHost,
        )}
      {panelHost &&
        createPortal(
          <FloatingPanel
            title="Manage presets"
            description={
              subject === 'layout'
                ? 'Apply a layout or manage your saved presets.'
                : 'Apply color settings or manage your saved presets.'
            }
            onClose={onClose}
            surface="solid"
            className="h-full w-full rounded-none shadow-none"
            toolbar={
              <>
                <Input
                  aria-label="Search presets"
                  placeholder="Search presets…"
                  value={query}
                  data-panel-initial-focus={!naming || undefined}
                  onChange={(event) => setQuery(event.target.value)}
                  className="bg-preview-placeholder"
                />
                <CategoryFilter
                  label="Preset categories"
                  className="mt-2"
                  value={category}
                  onValueChange={setCategory}
                  categories={[
                    { value: 'builtin', label: 'Built-in' },
                    { value: 'user', label: 'Your presets' },
                  ]}
                />
              </>
            }
            footer={
              <div className="space-y-3">
                {collection.warning && (
                  <div className="space-y-2">
                    <p role="alert" className="text-xs text-content-secondary">
                      {collection.warning}
                    </p>
                    {collection.issues.length > 0 && (
                      <details className="text-xs text-content-secondary">
                        <summary>
                          Unreadable presets ({collection.issues.length})
                        </summary>
                        <ul className="max-h-40 space-y-2 overflow-auto pt-2">
                          {collection.issues.map((issue, index) => (
                            <li key={index}>{issue}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {collection.original !== null && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void platform()
                            .saveFile(
                              new Blob([collection.original!], {
                                type: 'application/json',
                              }),
                              'framelab-presets-recovery.json',
                            )
                            .catch((cause) => setError(String(cause)));
                        }}
                      >
                        Download recovery copy
                      </Button>
                    )}
                  </div>
                )}
                {form}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-w-0 gap-1.5 px-2 text-xs whitespace-nowrap"
                    disabled={disabled}
                    onClick={() => {
                      const preset = capture(
                        current && (!builtin || subject === 'layout')
                          ? current.id
                          : createId(),
                        current?.name ?? 'Untitled',
                        current,
                      );
                      try {
                        parse(JSON.stringify(preset));
                      } catch (cause) {
                        setError(
                          cause instanceof Error
                            ? cause.message
                            : 'Invalid preset.',
                        );
                        return;
                      }
                      const blob = new Blob([JSON.stringify(preset, null, 2)], {
                        type: 'application/json',
                      });
                      if (blob.size > 5_000_000) {
                        setError(
                          'Preset exceeds 5 MB. Use smaller image files or fewer images.',
                        );
                        return;
                      }
                      void platform()
                        .saveFile(
                          blob,
                          `${preset.name.replace(/[^a-z0-9_-]/gi, '-')}.framelab.json`,
                        )
                        .catch((cause) => setError(String(cause)));
                    }}
                  >
                    <Download />
                    Export preset
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-w-0 gap-1.5 px-2 text-xs whitespace-nowrap"
                    disabled={disabled}
                    onClick={() => importInput.current?.click()}
                  >
                    <Upload />
                    Import preset
                  </Button>
                </div>
                {error && error !== collection.warning && (
                  <p role="alert" className="text-xs text-content-secondary">
                    {error}
                  </p>
                )}
              </div>
            }
          >
            {visibleGroups.length === 0 && (
              <p role="status" className="p-3 text-xs text-content-secondary">
                {category === 'user' && !presets.length && !search
                  ? 'No saved presets yet.'
                  : 'No presets match your search or filter.'}
              </p>
            )}
            {visibleGroups.map((group) => (
              <section key={group.id} className="mb-4">
                <h3 className="px-3 py-2 text-xs text-label">{group.label}</h3>
                <PickerList
                  selectedLabel=""
                  items={group.presets.map((preset) => ({
                    id: preset.id,
                    label: preset.name,
                    selected: selected === preset.id,
                    actions: (
                      <div className="flex">
                        {' '}
                        <IconButton
                          label={`Duplicate ${preset.name}`}
                          disabled={disabled}
                          onClick={() => startDuplicate(preset)}
                        >
                          <Copy />
                        </IconButton>
                        {group.id === 'user' && (
                          <>
                            <IconButton
                              label={`Rename ${preset.name}`}
                              disabled={disabled}
                              onClick={() => {
                                setDraftPreset(null);
                                setRenameId(preset.id);
                                setName(preset.name);
                                setNaming(true);
                                setError('');
                              }}
                            >
                              <Pencil />
                            </IconButton>
                            <IconButton
                              label={`Delete ${preset.name}`}
                              disabled={disabled}
                              onClick={() => setPendingDelete(preset)}
                            >
                              <Trash2 />
                            </IconButton>
                          </>
                        )}
                      </div>
                    ),
                  }))}
                  onChoose={(id) => {
                    if (!disabled)
                      requestApply(allPresets.find((p) => p.id === id)!);
                  }}
                />
              </section>
            ))}
          </FloatingPanel>,
          panelHost,
        )}
      {pendingPreset && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          description={
            <>
              Unsaved changes will be lost. Apply “{pendingPreset.name}” from
              its saved version?
            </>
          }
          confirmLabel="Discard changes"
          onCancel={() => setPendingPreset(null)}
          onConfirm={() => {
            const preset = pendingPreset;
            setPendingPreset(null);
            apply(preset);
          }}
        />
      )}
      {pendingDelete && (
        <ConfirmationDialog
          title="Delete preset?"
          description={
            <>
              Delete “{pendingDelete.name}” from your saved presets? This cannot
              be undone. The current photo {subject} will be kept.
            </>
          }
          confirmLabel="Delete preset"
          busy={saving}
          onCancel={() => setPendingDelete(null)}
          onConfirm={async () => {
            if (saving) return;
            const preset = pendingDelete;
            if (
              await store((latest) => latest.filter((p) => p.id !== preset.id))
            ) {
              if (selected === preset.id)
                setSelected(builtinPresets[0]?.id ?? '');
              if (renameId === preset.id) {
                setNaming(false);
                setRenameId(null);
              }
              setPendingDelete(null);
              requestAnimationFrame(() =>
                panelHost
                  ?.querySelector<HTMLInputElement>(
                    '[aria-label="Search presets"]',
                  )
                  ?.focus(),
              );
            } else {
              setPendingDelete(null);
            }
          }}
        />
      )}
      <input
        ref={importInput}
        type="file"
        className="sr-only"
        aria-label="Import preset file"
        accept=".json,application/json"
        disabled={disabled}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            if (file.size > 5_000_000)
              throw Error('Preset must be smaller than 5 MB.');
            const preset = {
              ...parse(await file.text()),
              id: createId(),
            };
            if (prepareImport) await prepareImport(preset);
            if (await store((latest) => [...latest, preset])) {
              revealPresets();
              requestApply(preset);
            }
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'Could not import preset.',
            );
          }
        }}
      />
    </>
  );
}
