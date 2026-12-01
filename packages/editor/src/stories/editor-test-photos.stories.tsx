import {
  createColorLayerBackground,
  createGlassLayerBackground,
} from '../../../core/src/layer-background';
import { builtinPresets } from '@/domain/builtin-presets';
import { createMetadataField } from '../../../core/src/metadata';
import { Button } from '@/components/ui/button';
import { brandIcons } from '@/features/caption/brand-icons';
import { Aperture, Camera } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SvgIcon } from '@/features/caption/svg-icons';
import wildlifeUrl from '../../../../tests/fixtures/20260520-IMG_3843.jpg';
import portraitUrl from '../../../../tests/fixtures/20261021-IMG_0469.jpg';
import { createCaption } from '../../../core/src/document';
import {
  createCaptionLayout,
  addCaption,
  addLogo,
  type CaptionLayout,
} from '../../../core/src/caption-layout';
import xmpPortraitUrl from '../../../../tests/fixtures/Agata-104.jpg';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState, type ReactNode } from 'react';
import { AppHeader } from '@/components/layout/app-header';
import { PhotoWorkspace } from '@/features/photo/photo-workspace';
import { loadPhoto, type LoadedPhoto } from '@/features/photo/load-photo';
import brightUrl from '../../../../tests/fixtures/20260405-K89A0565.jpg';
import macroUrl from '../../../../tests/fixtures/20261021-IMG_9959.jpg';
import heliconUrl from '../../../../tests/fixtures/20261020-2026-10-20 14-06-39 (A,R8,S4).jpg';
import nightUrl from '../../../../tests/fixtures/20210228-IMG_3200.jpg';

function TestPhotoEditor({
  src,
  name,
  initialLayout,
  initialIcons,
  toolbar,
  presetId,
  exposureSeconds,
}: {
  src: string;
  name: string;
  initialLayout?: CaptionLayout;
  initialIcons?: SvgIcon[];
  toolbar?: ReactNode;
  presetId?: string;
  exposureSeconds?: number;
}) {
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let loaded: LoadedPhoto | undefined;
    const abort = new AbortController();
    void (async () => {
      const response = await fetch(src, { signal: abort.signal });
      if (!response.ok) throw new Error('Could not load test photo.');
      const result = await loadPhoto(
        new File([await response.blob()], name, { type: 'image/jpeg' }),
      );
      if (!active) {
        result.dispose();
        return;
      }
      if (exposureSeconds !== undefined) {
        result.document.photo.metadata = [
          ...result.document.photo.metadata.filter(
            (field) => field.key !== 'exif:ExposureTime',
          ),
          createMetadataField({
            group: 'exif',
            name: 'ExposureTime',
            rawValue: exposureSeconds,
            displayValue: String(exposureSeconds),
          }),
        ];
      }
      loaded = result;
      setPhoto(result);
    })().catch((cause: unknown) => {
      if (active)
        setError(
          cause instanceof Error ? cause.message : 'Could not load test photo.',
        );
    });
    return () => {
      active = false;
      abort.abort();
      loaded?.dispose();
    };
  }, [src, name, exposureSeconds]);
  const preset = builtinPresets.find((preset) => preset.id === presetId);
  return (
    <div className="relative flex h-svh min-h-0 flex-col overflow-hidden bg-app-base text-content-primary">
      <AppHeader>
        <div id="export-actions" />
      </AppHeader>
      {toolbar}
      {error ? (
        <p role="alert" className="p-6">
          {error}
        </p>
      ) : photo ? (
        <PhotoWorkspace
          photo={photo}
          initialLayout={preset?.layout ?? initialLayout}
          initialIcons={preset?.icons ?? initialIcons}
          initialPresetId={preset?.id}
        />
      ) : (
        <p role="status" className="p-6">
          Opening test photo…
        </p>
      )}
    </div>
  );
}
const meta = {
  title: 'Screens/TestPhotos',
  component: TestPhotoEditor,
  args: { src: brightUrl, name: '20260405-K89A0565.jpg' },
  render: (args) => (
    <TestPhotoEditor
      key={`${args.src}-${args.presetId ?? ''}-${args.exposureSeconds ?? ''}`}
      {...args}
    />
  ),
  parameters: {
    layout: 'fullscreen',
    docs: {
      story: { inline: false, height: '760px' },
      description: {
        component:
          'Original user photos in the production editor, with real EXIF fields, caption preview and JPG export. Bright Background intentionally keeps white text to expose contrast issues.',
      },
    },
  },
} satisfies Meta<typeof TestPhotoEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const BrightBackground: Story = {};
export const Macro: Story = {
  args: { src: macroUrl, name: '20261021-IMG_9959.jpg' },
};
export const HeliconStack: Story = {
  args: { src: heliconUrl, name: '20261020-2026-10-20 14-06-39 (A,R8,S4).jpg' },
};
export const NightPortrait: Story = {
  args: { src: nightUrl, name: '20210228-IMG_3200.jpg' },
};

export const XmpPortrait: Story = {
  args: { src: xmpPortraitUrl, name: 'Agata-104.jpg' },
};

const multipleLayout = addCaption(
  addCaption(
    createCaptionLayout({ ...createCaption(), template: '{author}' }),
    'technical',
  ),
  'title',
);
multipleLayout.containers[1]!.template = '{exposure}';
multipleLayout.containers[1]!.position.anchor = 'bottom-right';
multipleLayout.containers[2]!.template = 'A closer look';
multipleLayout.containers[2]!.position.anchor = 'top-center';
multipleLayout.containers[2]!.style.fontFamily = 'Playfair Display';
multipleLayout.containers[2]!.style.fontSize = 4;

export const MultipleCaptions: Story = {
  args: {
    src: macroUrl,
    name: '20261021-IMG_9959.jpg',
    initialLayout: multipleLayout,
  },
};

const testPhotos = [
  { src: wildlifeUrl, name: '20260520-IMG_3843.jpg', label: 'Wildlife' },
  {
    src: portraitUrl,
    name: '20261021-IMG_0469.jpg',
    label: 'Wildlife portrait',
  },
  { src: brightUrl, name: '20260405-K89A0565.jpg', label: 'Bright background' },
  { src: macroUrl, name: '20261021-IMG_9959.jpg', label: 'Macro' },
  {
    src: heliconUrl,
    name: '20261020-2026-10-20 14-06-39 (A,R8,S4).jpg',
    label: 'Helicon stack',
  },
  { src: nightUrl, name: '20210228-IMG_3200.jpg', label: 'Night portrait' },
  { src: xmpPortraitUrl, name: 'Agata-104.jpg', label: 'XMP portrait' },
];

function AllTestPhotos() {
  const [selected, setSelected] = useState(testPhotos[0]!);
  return (
    <TestPhotoEditor
      key={selected.src}
      {...selected}
      toolbar={
        <nav
          aria-label="Test photos"
          className="flex shrink-0 gap-2 overflow-x-auto bg-sidebar-base p-3"
        >
          {testPhotos.map((photo) => (
            <button
              key={photo.src}
              type="button"
              aria-pressed={selected.src === photo.src}
              onClick={() => setSelected(photo)}
              title={photo.name}
              className="control-button control-neutral flex w-28 shrink-0 flex-col gap-1 p-2 text-xs aria-pressed:outline-2 aria-pressed:outline-input-focus-ring"
            >
              <img
                src={photo.src}
                alt=""
                className="h-16 w-full rounded object-contain"
              />
              <span>{photo.label}</span>
            </button>
          ))}
        </nav>
      }
    />
  );
}

export const AllPhotos: Story = {
  render: () => <AllTestPhotos />,
  parameters: {
    docs: {
      description: {
        story:
          'All seven original test photos. Select a thumbnail to open it in the real editor. Switching photos starts a fresh editor session.',
      },
    },
  },
};

const customLayout = structuredClone(multipleLayout);
customLayout.containers[2]!.position.custom = { x: 65, y: 22 };
export const CustomPosition: Story = {
  args: {
    src: macroUrl,
    name: '20261021-IMG_9959.jpg',
    initialLayout: customLayout,
  },
};

const inlineIcons: SvgIcon[] = [
  { name: 'aperture', svg: renderToStaticMarkup(<Aperture />), aspect: 1 },
  { name: 'camera', svg: renderToStaticMarkup(<Camera />), aspect: 1 },
];
const inlineLayoutExample = createCaptionLayout({
  ...createCaption(),
  template: '{icon:aperture} {aperture}   {icon:camera} {camera}\n{author}',
});
export const InlineIcons: Story = {
  args: {
    src: macroUrl,
    name: '20261021-IMG_9959.jpg',
    initialLayout: inlineLayoutExample,
    initialIcons: inlineIcons,
  },
};

const standaloneLogoLayout = addLogo(
  createCaptionLayout({ ...createCaption(), template: '{author}' }),
  'logo-demo',
  { ...brandIcons[0]!, name: 'FrameLab.svg' },
  { width: 3908, height: 2605 },
);
standaloneLogoLayout.containers[1]!.logo!.colorMode = 'single';
standaloneLogoLayout.containers[1]!.logo!.width = 25;
export const StandaloneLogo: Story = {
  args: {
    src: macroUrl,
    name: '20261021-IMG_9959.jpg',
    initialLayout: standaloneLogoLayout,
  },
};

export const Presets: Story = {
  args: {
    src: macroUrl,
    name: '20261021-IMG_9959.jpg',
    initialLayout: standaloneLogoLayout,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Save, update and transfer full layouts, including SVG logos. Select a preset and edit its layout to see the unsaved asterisk. Switching presets or choosing Reset to saved asks before discarding edits; Cancel keeps them. Presets in this story stay in memory so examples do not modify application storage.',
      },
    },
  },
};

/** Hover rulers or focus margin fields to compare the shared guides. */
export const MarginRulers: Story = {
  args: {
    initialLayout: {
      ...createCaptionLayout(),
      margins: { top: 4, bottom: 4, left: 8, right: 8 },
      marginLinkMode: 'pairs',
    },
  },
};

function MixedImageExample() {
  const [layout, setLayout] = useState<CaptionLayout | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void (async () => {
      const [{ importImage }, { imageToken }, svgUrl, pngUrl] =
        await Promise.all([
          import('@/features/caption/image-assets'),
          import('../../../core/src/inline-image'),
          import('../../../../tests/fixtures/logos/frame-lab-logo.svg'),
          import('../../../../tests/fixtures/logos/rt.png'),
        ]);
      const images = await Promise.all(
        [
          [svgUrl.default, 'FrameLab.svg'],
          [pngUrl.default, 'rt.png'],
        ].map(async ([url, name], index) => {
          const response = await fetch(url!);
          return importImage(
            new File([await response.blob()], name!),
            `demo-${index}`,
          );
        }),
      );
      const template = `{${imageToken({ assetId: 'demo-0', height: 2, unit: 'font', colorMode: 'original' })}} {author}\n{camera}\n{${imageToken({ assetId: 'demo-1', height: 3, unit: 'font', colorMode: 'original' })}}`;
      if (active)
        setLayout(
          createCaptionLayout({ ...createCaption(), template, images }),
        );
    })().catch((cause: unknown) => {
      if (active) setError(String(cause));
    });
    return () => {
      active = false;
    };
  }, []);
  return layout ? (
    <TestPhotoEditor
      src={macroUrl}
      name="20261021-IMG_9959.jpg"
      initialLayout={layout}
    />
  ) : (
    <p role="status">{error || 'Opening images…'}</p>
  );
}
export const MixedImages: Story = { render: () => <MixedImageExample /> };

function BuiltinPresetReview({
  src,
  name,
  exposureSeconds,
}: {
  src: string;
  name: string;
  exposureSeconds?: number;
}) {
  const [id, setId] = useState('builtin-default');
  const preset = builtinPresets.find((preset) => preset.id === id)!;
  return (
    <TestPhotoEditor
      key={`${src}-${id}-${exposureSeconds}`}
      src={src}
      name={name}
      presetId={id}
      exposureSeconds={exposureSeconds}
      toolbar={
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-border-subtle bg-header-base p-3">
          {builtinPresets.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={id === preset.id ? 'default' : 'outline'}
              onClick={() => setId(preset.id)}
            >
              {preset.name}
            </Button>
          ))}
          <span className="self-center text-xs text-content-secondary">
            {preset.name} · {preset.layout.containers.length} layer(s)
          </span>
        </div>
      }
    />
  );
}
export const BuiltinPresetLibrary: Story = {
  args: { src: wildlifeUrl, name: '20260520-IMG_3843.jpg' },
  render: (args) => <BuiltinPresetReview {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'Compare all seven production presets on the same photo. Buttons switch isolated layouts; changing the photo source lets you review portrait, bright and night fixtures. Does not write application preset storage.',
      },
    },
  },
};
export const PresetPhotoDetails: Story = {
  args: { src: wildlifeUrl, name: 'Wildlife.jpg', presetId: 'builtin-default' },
};
export const PresetSignature: Story = {
  args: {
    src: portraitUrl,
    name: 'Portrait.jpg',
    presetId: 'builtin-signature',
  },
};
export const PresetFocusStack: Story = {
  args: { src: heliconUrl, name: 'Helicon.jpg', presetId: 'builtin-macro' },
};
export const PresetGlassCaption: Story = {
  args: { presetId: 'builtin-glass-caption' },
};
export const PresetProofWatermark: Story = {
  args: { presetId: 'builtin-proof-watermark' },
};
export const PresetQuartzDate: Story = {
  args: { src: nightUrl, name: 'Night.jpg', presetId: 'builtin-quartz-date' },
};
export const PresetDigitalDate: Story = {
  args: { src: nightUrl, name: 'Night.jpg', presetId: 'builtin-digital-date' },
};
export const LongExposureTenMinutes: Story = {
  args: {
    src: nightUrl,
    name: 'Duration demo.jpg',
    presetId: 'builtin-default',
    exposureSeconds: 600,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Demonstration override: ExposureTime is set to 600 seconds in memory to preview 10 min. This is not the actual exposure recorded in the fixture. The source file is unchanged.',
      },
    },
  },
};

function backgroundExample(type: 'color' | 'glass') {
  const caption = createCaption();
  caption.template = '{author}\n{lens}\n{exposure}';
  caption.background =
    type === 'glass'
      ? createGlassLayerBackground()
      : createColorLayerBackground();
  return createCaptionLayout(caption);
}
export const ColorLayerBackground: Story = {
  args: {
    src: wildlifeUrl,
    name: 'Wildlife.jpg',
    initialLayout: backgroundExample('color'),
  },
};
export const GlassLayerBackground: Story = {
  args: {
    src: wildlifeUrl,
    name: 'Wildlife.jpg',
    initialLayout: backgroundExample('glass'),
  },
};
export const GlassPortraitBackground: Story = {
  args: {
    src: portraitUrl,
    name: 'Portrait.jpg',
    initialLayout: backgroundExample('glass'),
  },
};

export const TiledWatermark: Story = {
  args: {
    initialLayout: (() => {
      const caption = createCaption();
      caption.template = 'FrameLab · Proof';
      caption.style.opacity = 0.35;
      caption.position.tiled = {
        enabled: true,
        pattern: 'staggered',
        angle: 30,
        spacing: 12,
        offset: { x: 0, y: 0 },
      };
      return createCaptionLayout(caption);
    })(),
  },
};
