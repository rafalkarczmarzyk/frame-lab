import type { Meta, StoryObj } from '@storybook/react-vite';
import { StartScreen } from './start-screen';
import { cacheRecentPreview } from '@/lib/recent-files';
import landscape from '../../../../../tests/fixtures/negative-scans/park-preview.jpg';
import detail from '../../../../../tests/fixtures/negative-scans/park-detail.jpg';
import portrait from '../../../../../tests/fixtures/negative-scans/park-vertical.jpg';

const meta = {
  title: 'Screens/Start',
  component: StartScreen,
  args: {
    recent: [],
    onNewRoll: () => {},
    onChooseScans: () => {},
    onOpenRoll: () => {},
    onOpenSettings: () => {},
    onOpenRecent: () => {},
    onRemoveRecent: () => {},
  },
  decorators: [
    (Story) => (
      <div className="flex min-h-[480px] flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StartScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const RecentFiles: Story = {
  loaders: [
    () => {
      cacheRecentPreview('story:start-roll:saved', [
        { name: 'missing-frame.jpg', src: '' },
        { name: 'park.jpg', src: landscape },
        { name: 'park-vertical.jpg', src: portrait },
        { name: 'park-detail.jpg', src: detail },
        { name: 'park-second.jpg', src: landscape },
        { name: 'park-vertical-second.jpg', src: portrait },
        { name: 'park-detail-second.jpg', src: detail },
      ]);
      cacheRecentPreview('story:start-scan', [
        { name: 'park-vertical.jpg', src: portrait },
      ]);
      return {};
    },
  ],
  args: {
    recent: [
      {
        id: 'example-roll',
        kind: 'roll',
        name: 'Park.framelab-roll.json',
        rollName: 'An afternoon in the park',
        rollColor: 'emerald',
        location: '/Photography/Projects/Winter walks/Film rolls',
        openedAt: Date.UTC(2026, 11, 29),
        previewKey: 'story:start-roll',
      },
      {
        id: 'example-scan',
        kind: 'scan',
        name: 'park-vertical.jpg',
        openedAt: Date.UTC(2026, 11, 28),
        previewKey: 'story:start-scan',
      },
      {
        id: 'without-preview',
        kind: 'scan',
        name: 'Missing preview.jpg',
        openedAt: 0,
      },
    ],
  },
};
