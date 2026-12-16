import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentType, SVGProps } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CornerUpLeft,
  CornerUpRight,
  Crop,
  Download,
  ExternalLink,
  Info,
  Lightbulb,
  LoaderCircle,
  Pipette,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react';
import { FrameLabLogo } from '../components/brand/frame-lab-logo';
import { PhotoIcon } from '../components/icons/photo-icon';

const meta = {
  title: 'Foundations/Icon catalog',
  parameters: {
    docs: {
      description: {
        component:
          'Icons used in FrameLab, documented by their purpose. Lucide and custom artwork are grouped together by the tools where they belong. This is not the full Lucide catalog.',
      },
    },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
type IconEntry = {
  name: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  usage: string;
};

const groups: { title: string; icons: IconEntry[] }[] = [
  {
    title: 'Brand and workspace',
    icons: [
      {
        name: 'FrameLabLogo',
        Icon: FrameLabLogo,
        usage: 'About and the empty workspace',
      },
      { name: 'PhotoIcon', Icon: PhotoIcon, usage: 'Photo placeholder' },
      { name: 'Download', Icon: Download, usage: 'Export' },
      {
        name: 'LoaderCircle',
        Icon: LoaderCircle,
        usage: 'Import and export progress',
      },
      { name: 'ExternalLink', Icon: ExternalLink, usage: 'Project links' },
    ],
  },
  {
    title: 'Photo editing',
    icons: [
      { name: 'CornerUpLeft', Icon: CornerUpLeft, usage: 'Rotate frame left' },
      {
        name: 'CornerUpRight',
        Icon: CornerUpRight,
        usage: 'Rotate frame right',
      },
      { name: 'Lightbulb', Icon: Lightbulb, usage: 'Negative Conversion' },
      { name: 'Crop', Icon: Crop, usage: 'Crop controls' },
      {
        name: 'Pipette',
        Icon: Pipette,
        usage: 'Sample the scan or a neutral area',
      },
      { name: 'RotateCcw', Icon: RotateCcw, usage: 'Reset a setting' },
    ],
  },
  {
    title: 'Controls and feedback',
    icons: [
      { name: 'Check', Icon: Check, usage: 'Selected option' },
      {
        name: 'ChevronDown',
        Icon: ChevronDown,
        usage: 'Expand a section or open a menu',
      },
      { name: 'ChevronUp', Icon: ChevronUp, usage: 'Increase a numeric value' },
      { name: 'X', Icon: X, usage: 'Close or dismiss' },
      { name: 'Info', Icon: Info, usage: 'Informational notice' },
      { name: 'TriangleAlert', Icon: TriangleAlert, usage: 'Warning notice' },
    ],
  },
];

function IconRows({ icons }: { icons: IconEntry[] }) {
  return (
    <ul className="divide-y rounded-sm border">
      {icons.map(({ name, Icon, usage }) => (
        <li key={name} className="flex items-center gap-4 p-4">
          <div
            className={
              name === 'FrameLabLogo'
                ? 'flex w-36 shrink-0 justify-center'
                : 'flex w-8 shrink-0 justify-center'
            }
          >
            <Icon
              width={name === 'FrameLabLogo' ? 132 : 24}
              height={name === 'FrameLabLogo' ? 32 : 24}
              aria-hidden="true"
              focusable="false"
            />
          </div>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold">{name}</p>
            <p className="mt-1 text-xs text-content-secondary">{usage}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export const Usage: Story = {
  render: () => (
    <div className="max-w-5xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold">Icons in use</h1>
        <p className="mt-2 text-sm text-content-secondary">
          Lucide and custom icons grouped by their tools and applications.
        </p>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-2">
        {groups.map(({ title, icons }) => (
          <section key={title} aria-label={title} className="space-y-3">
            <h2 className="text-sm font-semibold">{title}</h2>
            <IconRows icons={icons} />
          </section>
        ))}
      </div>
    </div>
  ),
};
