import { useId, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Modal } from '@/components/ui/modal';
import type { ColorSettings } from '../../../../core/src/color-negative';

type Setting = keyof ColorSettings;
type SettingNode =
  | { label: string; setting: Setting }
  | { label: string; children: readonly SettingNode[] };

const settingsTree: SettingNode = {
  label: 'All settings',
  children: [
    {
      label: 'Inversion',
      children: [
        { label: 'Reference exponent', setting: 'referenceExponent' },
        { label: 'Red Ratio', setting: 'redRatio' },
        { label: 'Blue Ratio', setting: 'blueRatio' },
      ],
    },
    {
      label: 'Tone',
      children: [
        { label: 'Exposure', setting: 'exposure' },
        { label: 'Contrast', setting: 'contrast' },
        { label: 'Highlights', setting: 'highlights' },
        { label: 'Shadows', setting: 'shadows' },
        { label: 'Whites', setting: 'whites' },
        { label: 'Blacks', setting: 'blacks' },
      ],
    },
    {
      label: 'Color',
      children: [
        { label: 'Temperature', setting: 'temperature' },
        { label: 'Tint', setting: 'tint' },
        { label: 'Saturation', setting: 'saturation' },
        {
          label: 'Color by tone',
          children: [
            {
              label: 'Shadows',
              children: [
                { label: 'Temperature', setting: 'shadowTemperature' },
                { label: 'Tint', setting: 'shadowTint' },
              ],
            },
            {
              label: 'Highlights',
              children: [
                { label: 'Temperature', setting: 'highlightTemperature' },
                { label: 'Tint', setting: 'highlightTint' },
              ],
            },
          ],
        },
      ],
    },
  ],
};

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
  const [expanded, setExpanded] = useState(true);
  const childrenId = useId();
  const children = 'children' in node ? node.children : undefined;
  const settings = settingsIn(node);
  const selectedCount = settings.filter((setting) =>
    selected.has(setting),
  ).length;
  const checked = selectedCount === settings.length;
  const mixed = selectedCount > 0 && !checked;

  return (
    <li>
      <div className="flex items-center gap-1">
        {children ? (
          <IconButton
            label={`${expanded ? 'Collapse' : 'Expand'} ${node.label}`}
            tooltip={false}
            aria-expanded={expanded}
            aria-controls={childrenId}
            className="size-7 min-w-0 px-0"
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronRight
              className={expanded ? 'size-4 rotate-90' : 'size-4'}
              aria-hidden="true"
            />
          </IconButton>
        ) : (
          <span className="w-7 shrink-0" />
        )}
        <label className="flex min-h-7 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-accent-color focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-input-focus-ring"
            checked={checked}
            ref={(input) => {
              if (input) input.indeterminate = mixed;
            }}
            onChange={(event) =>
              onSelect(settings, event.currentTarget.checked)
            }
          />
          {node.label}
        </label>
      </div>
      {children && (
        <ul
          id={childrenId}
          hidden={!expanded}
          className="ms-4 border-s border-panel-border ps-1"
        >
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
  onCancel,
  onCopy,
}: {
  sourceName: string;
  settings: ColorSettings;
  onCancel: () => void;
  onCopy: (settings: Partial<ColorSettings>) => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const [selected, setSelected] = useState(
    () => new Set(settingsIn(settingsTree)),
  );

  return (
    <Modal
      titleId={titleId}
      descriptionId={descriptionId}
      onClose={onCancel}
      className="w-[min(420px,94vw)] overflow-hidden"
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
            Choose settings to copy from {sourceName}.
          </p>
        </header>
        <ul className="min-h-0 overflow-y-auto border-y border-panel-border px-4 py-2 text-sm">
          <SettingRow
            node={settingsTree}
            selected={selected}
            onSelect={(fields, checked) => {
              setSelected((previous) => {
                const next = new Set(previous);
                for (const field of fields) {
                  if (checked) next.add(field);
                  else next.delete(field);
                }
                return next;
              });
            }}
          />
        </ul>
        <footer className="flex justify-end gap-2 px-4 py-3">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            disabled={selected.size === 0}
            onClick={() => {
              const copied: Partial<ColorSettings> = {};
              for (const field of selected) copied[field] = settings[field];
              onCopy(copied);
            }}
          >
            Copy
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
