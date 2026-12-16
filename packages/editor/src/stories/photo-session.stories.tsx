import type { Meta, StoryObj } from '@storybook/react-vite';
import App from '../App';
import wildlifeUrl from '../../../../tests/fixtures/negative-scans/park-preview.jpg';
import portraitUrl from '../../../../tests/fixtures/negative-scans/park-vertical.jpg';
import macroUrl from '../../../../tests/fixtures/negative-scans/park-detail.jpg';

const meta = {
  title: 'Photo session/Full session',
  component: App,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const ImportedSeries: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Loads three scans into the photo session. Orientation and Crop follow Negative Conversion so you can prepare the frame before adjusting color and tone. Copy settings in the sidebar footer and film roll uses that same group order. Enable Negative Conversion on the active frame. Use Pick film base or Pick neutral spots to sample the scan, and Clear sample to reset the corresponding group. Activate a sample field in Negative Conversion or Color and move the pointer over the image. Below 200% zoom, the loupe magnifies the area under the pointer and marks the point the next click will sample. Adjust Reference Exponent, then switch frames to see the independent conversion settings. The Reference Exponent numeric field supports 0.01 steps. Open Crop and choose Edit crop to inspect the rule-of-thirds overlay. Open Vignette Correction and choose Set Frame Bounds to move, resize, or rotate the exposed frame. Apply the bounds, turn on Show Guides, then drag the diagonal Amount slider through its center to darken or brighten the edges. Compare its readout with the sidebar and use Hide guides above the photo.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const files = await Promise.all(
      [
        [wildlifeUrl, 'park-preview.jpg'],
        [portraitUrl, 'park-vertical.jpg'],
        [macroUrl, 'park-detail.jpg'],
      ].map(
        async ([url, name]) =>
          new File([await (await fetch(url!)).blob()], name!, {
            type: 'image/jpeg',
          }),
      ),
    );
    const input = canvasElement.querySelector<HTMLInputElement>(
      'input[type="file"][multiple]',
    );
    if (!input) throw Error('The session photo input was not mounted.');
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  },
};
