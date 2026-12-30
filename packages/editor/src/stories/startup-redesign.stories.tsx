import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Meta, StoryObj } from '@storybook/react-vite';
import App from '@/App';
import { cacheRecentPreview } from '@/lib/recent-files';
import park from '../../../../tests/fixtures/negative-scans/park-preview.jpg';
import avenue from '../../../../tests/fixtures/negative-scans/avenue-dark.jpg';
import detail from '../../../../tests/fixtures/negative-scans/park-detail.jpg';
import vertical from '../../../../tests/fixtures/negative-scans/park-vertical.jpg';
import { StartScreen } from '@/features/start/start-screen';
import { PhotoLoadingIndicator } from '@/features/photo/photo-loading-indicator';
import { PhotoDropOverlay } from '@/features/photo/photo-drop-overlay';

const meta = {
  title: 'Screens/Empty workspace',
  component: App,
  parameters: {
    layout: 'fullscreen',
    docs: {
      story: { inline: false, height: '800px' },
      description: {
        component:
          'The start screen highlights the last opened roll and places a dedicated scan drop area beside it. Dropping scans opens roll setup.',
      },
    },
  },
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyEditor: Story = {};
export const DraggingPhoto: Story = {
  render: () => <CanvasOverlayPreview kind="drop" />,
};
export const CompactWindow: Story = {
  decorators: [
    (Story) => (
      <div className="h-[600px] max-w-[960px] overflow-hidden [&>div]:h-full">
        <Story />
      </div>
    ),
  ],
};

function CanvasOverlayPreview({ kind }: { kind: 'loading' | 'drop' }) {
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    setCanvas(node?.querySelector('[data-photo-canvas]') ?? null);
  }, []);
  return (
    <div ref={attach}>
      <App />
      {canvas &&
        createPortal(
          kind === 'drop' ? <PhotoDropOverlay /> : <PhotoLoadingIndicator />,
          canvas,
        )}
    </div>
  );
}
export const LoadingPreview: Story = {
  render: () => <CanvasOverlayPreview kind="loading" />,
};

export const ContinueEditing: Story = {
  loaders: [
    () => {
      cacheRecentPreview(
        'storybook:continue-editing:saved',
        [park, avenue, detail, vertical].map((src, index) => ({
          id: String(index),
          name: `Frame ${index + 1}`,
          src,
        })),
      );
      return {};
    },
  ],
  render: () => (
    <div className="flex h-[680px]">
      <StartScreen
        recent={[
          {
            id: 'legacy-scan',
            kind: 'scan',
            name: 'Scan.jpg',
            openedAt: 1767139300000,
          },
          {
            id: 'saved-roll',
            kind: 'roll',
            name: 'ColorPlus',
            openedAt: 1767139200000,
          },
          {
            id: 'opened-roll',
            kind: 'roll',
            name: 'Winter walk',
            openedAt: 1767052800000,
            rollOpenedAt: 1767052800000,
            rollColor: 'film-base',
            previewKey: 'storybook:continue-editing',
          },
        ]}
        onNewRoll={() => {}}
        onChooseScans={() => {}}
        onOpenRoll={() => {}}
        onOpenSettings={() => {}}
        onOpenRecent={() => {}}
        onRemoveRecent={() => {}}
      />
    </div>
  ),
};
