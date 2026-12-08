import { useEffect, useState } from 'react';

export type PresetCollection<P> = {
  presets: P[];
  ready: Promise<void>;
  warning: string;
  issues: string[];
  original: string | null;
  commit: (update: (current: P[]) => P[]) => Promise<P[]>;
};

export function usePresetLibrary<P>({
  createCollection,
  initialPresetId,
  selectedPresetId,
  onSelectedPresetChange,
}: {
  createCollection: () => PresetCollection<P>;
  initialPresetId: string;
  selectedPresetId?: string;
  onSelectedPresetChange?: (id: string) => void;
}) {
  const [error, setError] = useState('');
  const [collection] = useState(createCollection);
  const [presets, setPresets] = useState(collection.presets);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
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

  return {
    collection,
    presets,
    loaded,
    saving,
    selected,
    setSelected,
    error,
    setError,
    store,
  };
}
