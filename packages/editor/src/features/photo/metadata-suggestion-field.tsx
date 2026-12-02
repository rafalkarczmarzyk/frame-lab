import { useId, useState } from 'react';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { platform } from '@/lib/platform';
import catalog from './analog-metadata-catalog.json';

type MetadataField = keyof typeof catalog;
const metadataCatalog: Record<
  MetadataField,
  { name: string; aliases?: string[] }[]
> = catalog;
const historyLimit = 20;
const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/[–—−]/gu, '-').replace(/\s+/gu, ' ');
const withoutCanon = (value: string) =>
  normalize(value).replace(/^canon /u, '');

function historySuggestion(field: MetadataField, value: string) {
  const key = normalize(value);
  if (field === 'camera') {
    const model = metadataCatalog.camera.find(({ name, aliases }) =>
      [name, ...(aliases ?? [])].some(
        (entry) => withoutCanon(entry) === withoutCanon(value),
      ),
    );
    if (model) return model.name;
    if (/^(?:eos\b|canonet\b)/u.test(key)) return `Canon ${value.trim()}`;
  }
  if (
    field === 'lens' &&
    /^(?:(?:canon )?ef\s*)?\d+(?:[.,]\d+)?\s*(?:-\s*\d+(?:[.,]\d+)?\s*)?(?:mm)?$/u.test(
      key,
    )
  )
    return undefined;
  return value.trim();
}
const storageKey = (field: MetadataField) =>
  `framelab.metadata.recent.${field}`;

function readHistory(field: MetadataField): string[] {
  try {
    const data: unknown = JSON.parse(
      platform().storage.getItem(storageKey(field)) ?? '[]',
    );
    return Array.isArray(data)
      ? data
          .filter((item): item is string => typeof item === 'string')
          .slice(0, historyLimit)
      : [];
  } catch {
    return [];
  }
}

export function MetadataSuggestionField({
  field,
  label,
  value,
  disabled,
  onChange,
  onEditStart,
  onEditEnd,
}: {
  field: MetadataField;
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
}) {
  const listId = useId();
  const [history, setHistory] = useState(() => readHistory(field));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = normalize(value);
  const seen = new Set<string>();
  const suggestions = [
    ...history.flatMap((name) => {
      const suggestion = historySuggestion(field, name);
      return suggestion &&
        (normalize(name).includes(query) ||
          normalize(suggestion).includes(query))
        ? [suggestion]
        : [];
    }),
    ...metadataCatalog[field]
      .filter(
        (entry) =>
          normalize(entry.name).includes(query) ||
          entry.aliases?.some((alias) => normalize(alias).includes(query)),
      )
      .map(({ name }) => name),
  ]
    .filter((name) => {
      const key = normalize(name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8);
  const expanded = open && !disabled && suggestions.length > 0;
  const remember = (text: string) => {
    const name = historySuggestion(field, text);
    if (!name) return;
    const next = [
      name,
      ...history.filter((entry) => normalize(entry) !== normalize(name)),
    ].slice(0, historyLimit);
    setHistory(next);
    try {
      platform().storage.setItem(storageKey(field), JSON.stringify(next));
    } catch {
      // Suggestions remain available for the current session.
    }
  };
  const select = (name: string) => {
    onChange(name);
    remember(name);
    setOpen(false);
    setActive(-1);
  };

  return (
    <Field label={label}>
      {(id) => (
        <>
          <Input
            id={id}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={
              expanded && active >= 0 ? `${listId}-${active}` : undefined
            }
            autoComplete="off"
            disabled={disabled}
            value={value}
            onFocus={() => {
              onEditStart?.();
              setOpen(true);
              setActive(-1);
            }}
            onClick={() => setOpen(true)}
            onBlur={(event) => {
              onEditEnd?.();
              if (open) remember(event.currentTarget.value);
              setOpen(false);
              setActive(-1);
            }}
            onChange={(event) => {
              onChange(event.currentTarget.value);
              setOpen(true);
              setActive(-1);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Escape' && open) {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
                setActive(-1);
              } else if (
                ['ArrowDown', 'ArrowUp'].includes(event.key) &&
                suggestions.length
              ) {
                event.preventDefault();
                setOpen(true);
                setActive((index) =>
                  event.key === 'ArrowDown'
                    ? (index + 1) % suggestions.length
                    : index < 0
                      ? suggestions.length - 1
                      : (index - 1 + suggestions.length) % suggestions.length,
                );
              } else if (event.key === 'Enter') {
                event.preventDefault();
                const suggestion = expanded ? suggestions[active] : undefined;
                if (suggestion) select(suggestion);
                else {
                  remember(event.currentTarget.value);
                  setOpen(false);
                }
              }
            }}
          />
          {expanded && (
            <ul
              id={listId}
              role="listbox"
              aria-label={`${label} suggestions`}
              className="control-menu p-1.5 text-xs text-menu-text"
            >
              {suggestions.map((name, index) => (
                <li
                  key={name}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={`control-option cursor-pointer rounded-md px-2 py-1.5 ${index === active ? 'bg-menu-item-selected' : ''}`}
                  onPointerMove={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(name)}
                >
                  {name}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Field>
  );
}
