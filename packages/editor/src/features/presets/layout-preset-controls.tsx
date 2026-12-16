import { builtinPresets } from '@/domain/builtin-presets';
import { platform } from '@/lib/platform';
import type { CaptionLayout } from '../../../../core/src/caption-layout';
import {
  createPreset,
  parsePreset,
  presetStorageKey,
  type LayoutPreset,
} from '../../../../core/src/presets';
import type { SvgAsset } from '../../../../core/src/svg-asset';
import { prepareImageAssets } from '../caption/image-assets';
import { svgIcon } from '../caption/svg-icons';
import { AsyncPresetStore } from './async-preset-store';
import { isPresetModified } from './preset-modified';
import {
  PresetLibraryControls,
  type PresetControlProps,
} from './preset-controls';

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
