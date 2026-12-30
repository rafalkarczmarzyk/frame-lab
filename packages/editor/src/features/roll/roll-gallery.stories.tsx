import type { Meta, StoryObj } from '@storybook/react-vite';
import { RollGalleryItem } from './roll-gallery';

const frame = {
  id: 'frame-01',
  source: { name: 'Frame 01.CR3', size: 1024, lastModified: 0 },
  orientation: { quarterTurns: 0, mirrored: false },
};

const meta = {
  title: 'Roll/Gallery',
  component: RollGalleryItem,
  decorators: [
    (Story) => (
      <ul className="grid max-w-64">
        <Story />
      </ul>
    ),
  ],
  args: { frame },
} satisfies Meta<typeof RollGalleryItem>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WaitingForCalibration: Story = {
  args: { status: 'Waiting for film base' },
};
export const MissingSource: Story = {
  args: { status: 'Source missing', onLink: () => {} },
};
export const IncompatibleScan: Story = {
  args: {
    status: 'Scan settings differ from the selected calibration.',
    onRemove: () => {},
  },
};

export const GeneratingPreview: Story = {
  args: { generation: 'generating' },
};

export const QueuedPreview: Story = {
  args: { generation: 'queued' },
};
