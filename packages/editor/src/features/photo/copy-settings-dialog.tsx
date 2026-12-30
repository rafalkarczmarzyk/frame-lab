import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  copySettingGroups,
  rollCopySettingGroups,
  selectCopySettings,
  type CopiedPhotoSettings,
  type CopySetting as Setting,
  type copySettingsSnapshot,
} from './copy-photo-settings';
import type { AutoEnablePhotoModule } from '../../../../core/src/photo-modules';

type SettingNode =
  | { label: string; setting: Setting }
  | { label: string; children: readonly SettingNode[] };

function settingsIn(node: SettingNode): Setting[] {
  return 'setting' in node ? [node.setting] : node.children.flatMap(settingsIn);
}

function SettingRow({
  node,
  selected,
  onSelect,
}: {
  node: SettingNode;
  selected: ReadonlySet<Setting>;
  onSelect: (settings: Setting[], checked: boolean) => void;
}) {
  const children = 'children' in node ? node.children : undefined;
  const settings = settingsIn(node);
  const selectedCount = settings.filter((setting) =>
    selected.has(setting),
  ).length;
  const checked = selectedCount === settings.length;
  const mixed = selectedCount > 0 && !checked;

  return (
    <li>
      <label className="flex min-h-7 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-accent-color focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-input-focus-ring"
          checked={checked}
          ref={(input) => {
            if (input) input.indeterminate = mixed;
          }}
          onChange={(event) => onSelect(settings, event.currentTarget.checked)}
        />
        {node.label}
      </label>
      {children && (
        <ul className="ms-2 border-s border-panel-border ps-3">
          {children.map((child) => (
            <SettingRow
              key={'setting' in child ? child.setting : child.label}
              node={child}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CopySettingsDialog({
  sourceName,
  settings,
  disabledModules,
  rawSource = false,
  rollFrame = false,
  sampleControlled,
  colorBalanceStatus,
  onCancel,
  onCopy,
}: {
  sourceName: string;
  settings: ReturnType<typeof copySettingsSnapshot>;
  disabledModules?: readonly AutoEnablePhotoModule[];
  rawSource?: boolean;
  rollFrame?: boolean;
  sampleControlled?: readonly Setting[];
  colorBalanceStatus?: 'loading' | 'unavailable';
  onCancel: () => void;
  onCopy: (settings: CopiedPhotoSettings) => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const groups = (rollFrame ? rollCopySettingGroups : copySettingGroups)
    .filter((group) => !group.rawOnly || rawSource)
    .map(({ title, module, controls }) => ({
      module,
      node: {
        label: title,
        children: controls
          .filter(([setting]) => !sampleControlled?.includes(setting))
          .map(([setting, label]) => ({ setting, label })),
      },
    }))
    .filter(({ node }) => node.children.length > 0);
  const allSettings = groups.flatMap(({ node }) => settingsIn(node));
  const settingsWithoutCalibration = groups
    .filter(({ module }) => module !== 'inversion')
    .flatMap(({ node }) => settingsIn(node));
  const columns = [groups.slice(0, 5), groups.slice(5)];
  const [selected, setSelected] = useState(
    () =>
      new Set(
        groups
          .filter(({ module }) => !module || !disabledModules?.includes(module))
          .flatMap(({ node }) => settingsIn(node))
          .filter((setting) => !rollFrame || setting !== 'vignetteBounds'),
      ),
  );

  const blockedByColorBalance =
    !!colorBalanceStatus &&
    (selected.has('temperature') || selected.has('tint'));

  function selectSettings(fields: Setting[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const field of fields) {
        if (checked) next.add(field);
        else next.delete(field);
      }
      return next;
    });
  }

  return (
    <Modal
      titleId={titleId}
      descriptionId={descriptionId}
      onClose={onCancel}
      className="w-[min(580px,94vw)] overflow-hidden"
    >
      <div className="flex max-h-[85svh] flex-col">
        <header className="px-4 pb-3 pt-4">
          <h2 id={titleId} className="text-lg font-semibold">
            Copy settings
          </h2>
          <p
            id={descriptionId}
            className="break-all text-sm text-content-secondary"
          >
            Choose settings to copy from {sourceName}. Sample locations stay
            with their original frame.
          </p>
        </header>
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          <Button
            variant="outline"
            onClick={() => setSelected(new Set(allSettings))}
          >
            Select all
          </Button>
          <Button variant="outline" onClick={() => setSelected(new Set())}>
            Select none
          </Button>
          {!rollFrame && (
            <Button
              variant="outline"
              onClick={() => setSelected(new Set(settingsWithoutCalibration))}
            >
              Skip calibration
            </Button>
          )}
        </div>
        <div className="grid min-h-0 items-start gap-3 overflow-y-auto border-y border-panel-border px-4 py-2 text-sm sm:grid-cols-2">
          {columns
            .filter((column) => column.length)
            .map((groups) => (
              <ul key={groups[0]?.node.label} className="min-w-0 space-y-3">
                {groups.map(({ node }) => (
                  <SettingRow
                    key={node.label}
                    node={node}
                    selected={selected}
                    onSelect={selectSettings}
                  />
                ))}
              </ul>
            ))}
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
          {blockedByColorBalance && (
            <p role="status" className="me-auto text-sm text-content-secondary">
              {colorBalanceStatus === 'loading'
                ? 'Reading sampled color balance…'
                : 'Sampled color balance is unavailable.'}
            </p>
          )}
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={selected.size === 0 || blockedByColorBalance}
            onClick={() => onCopy(selectCopySettings(settings, selected))}
          >
            Copy
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
