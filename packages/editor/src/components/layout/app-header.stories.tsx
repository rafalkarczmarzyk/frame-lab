import type { ZoomSetting } from '@/features/photo/navigator-state';
import { PhotoZoomSlider } from '@/features/photo/photo-zoom-slider';
import { HistoryControls } from '@/features/photo/history-controls';
import { ChartNoAxesColumn, Download } from 'lucide-react';
import { PhotoActions } from '@/features/photo/photo-actions';
import { expect, userEvent, within } from 'storybook/test';
import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppHeader } from './app-header';
import { AppMenu } from './app-menu';
import { PlatformProvider } from '../platform-provider';
import type { Platform } from '@/lib/platform-context';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';

function HeaderPreview({
  width = 1100,
  platform = 'web',
}: {
  width?: number;
  platform?: Platform;
}) {
  const [zoomSetting, setZoomSetting] = useState<ZoomSetting>(1);
  const [hasPhoto, setHasPhoto] = useState(true);
  const [histogramVisible, setHistogramVisible] = useState(false);
  const [filmRollVisible, setFilmRollVisible] = useState(true);
  const [exposureAdjusted, setExposureAdjusted] = useState(false);
  return (
    <PlatformProvider platform={platform}>
      <div
        style={{ maxWidth: width }}
        className="min-h-96 bg-workspace-base text-content-primary"
      >
        <AppHeader
          fileMenuItems={[
            { label: 'Open photos…', onSelect: () => setHasPhoto(true) },
            {
              label: 'Open Recent',
              submenu: [
                { label: 'Sample.jpg', onSelect: () => setHasPhoto(true) },
                {
                  label: 'Clear Recent',
                  separatorBefore: true,
                  disabled: true,
                  onSelect: () => {},
                },
              ],
            },
          ]}
          editMenu={
            <AppMenu
              label="Edit"
              items={[
                {
                  label: 'Undo',
                  disabled: !exposureAdjusted,
                  onSelect: () => setExposureAdjusted(false),
                },
              ]}
            />
          }
          viewMenuItems={[
            {
              label: 'Show Film Roll',
              checkRole: 'checkbox',
              checked: filmRollVisible,
              onSelect: () => setFilmRollVisible(!filmRollVisible),
            },
          ]}
          zoomAction={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-80 max-w-full">
                <PhotoZoomSlider
                  compact
                  label="Toolbar zoom"
                  scale={zoomSetting === 'fit' ? 0.5 : zoomSetting}
                  fit={zoomSetting === 'fit'}
                  photo={{ width: 1200, height: 800 }}
                  viewport={{ width: 600, height: 400 }}
                  disabled={!hasPhoto}
                  onZoom={setZoomSetting}
                />
              </div>
              <IconButton
                label="Histogram RGB"
                aria-pressed={histogramVisible && hasPhoto}
                disabled={!hasPhoto}
                className="aria-pressed:bg-tone-hover"
                onClick={() => setHistogramVisible((visible) => !visible)}
              >
                <ChartNoAxesColumn aria-hidden="true" />
              </IconButton>
            </div>
          }
          historyAction={
            <HistoryControls
              status={{
                canUndo: exposureAdjusted,
                canRedo: false,
                truncated: false,
                undoLabel: 'Adjust exposure',
              }}
              onUndo={() => setExposureAdjusted(false)}
              onRedo={() => {}}
            />
          }
          photoAction={
            <PhotoActions
              hasPhoto={hasPhoto}
              onOpen={() => setHasPhoto(true)}
              onClose={() => setHasPhoto(false)}
            />
          }
        >
          <Button size="sm" aria-label="Export JPG">
            <Download className="md:hidden" />
            <span className="hidden md:inline">Export JPG</span>
          </Button>
        </AppHeader>
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setExposureAdjusted(true)}
          >
            Adjust exposure
          </Button>
        </div>
      </div>
    </PlatformProvider>
  );
}

const meta = {
  title: 'Sidebar & panels/AppHeader',
  component: HeaderPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof HeaderPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const About: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: /^FrameLab$/ }),
    );
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await page.findByRole('menuitem', { name: 'About FrameLab' }),
    );
    await expect(await page.findByRole('dialog')).toBeVisible();
  },
};
/** No toolbar logo; About is opened from the native FrameLab menu in Electron. */
export const MacOS: Story = {
  args: { width: 1440, platform: 'macos' },
};
export const MacOSMinimum: Story = {
  args: { width: 800, platform: 'macos' },
};
/** UI preparation only; packaging and native behavior require verification on each OS. */
export const Windows: Story = { args: { width: 1440, platform: 'windows' } };
export const Linux: Story = { args: { width: 1440, platform: 'linux' } };
export const Narrow: Story = {
  args: { width: 640 },
  play: async ({ canvasElement }) => {
    const zoom = within(canvasElement).getByRole('slider', {
      name: 'Toolbar zoom',
    });
    zoom.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(zoom).toHaveAttribute('aria-valuetext', '101%');
    await expect(
      within(canvasElement).queryByRole('button', { name: /^Zoom (in|out)$/ }),
    ).not.toBeInTheDocument();
    const canvas = within(canvasElement);
    const input = canvas.getByRole('spinbutton', {
      name: 'Toolbar zoom percentage',
    });
    await userEvent.clear(input);
    await userEvent.type(input, '125');
    await userEvent.keyboard('{Enter}');
    await expect(zoom).toHaveAttribute('aria-valuetext', '125%');
    const presets = canvas.getByRole('button', { name: 'Zoom presets' });
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(presets);
    await userEvent.click(await page.findByRole('menuitem', { name: 'Fit' }));
    await expect(zoom).toHaveAttribute('aria-valuetext', '50%');
    await userEvent.click(presets);
    await userEvent.click(await page.findByRole('menuitem', { name: '100%' }));
    await expect(zoom).toHaveAttribute('aria-valuetext', '100%');
  },
};
