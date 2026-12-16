import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhotoHistogram, TonalInputHistogram } from './photo-histogram';
import { RangeSlider } from '@/components/ui/range-slider';
import { useState } from 'react';
import {
  inputLevelMax,
  tonalInputHistogramBins,
} from '../../../../core/src/color-negative';
import { measurePhotoHistogram } from './photo-histogram-data';
import landscape from '../../../../../tests/fixtures/negative-scans/park-preview.jpg';

const width = 300;
const height = 140;
const rgb = new Uint16Array(width * height * 3);
const rgba = new Uint8ClampedArray(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const pixel = y * width + x;
    const center = 1 - Math.abs((x / width) * 2 - 1);
    for (let channel = 0; channel < 3; channel++) {
      const tone = center * 0.6 + (y / height) * 0.2;
      rgb[pixel * 3 + channel] = Math.round(tone * (35_000 - channel * 14_000));
      rgba[pixel * 4 + channel] = Math.round(
        255 * Math.min(1, (1 - tone) * (1.15 - channel * 0.12)),
      );
    }
    rgba[pixel * 4 + 3] = 255;
  }
}

const meta = {
  title: 'Photo/Histogram',
  component: PhotoHistogram,
  args: {
    hasPhoto: true,
    inverted: true,
    scan: measurePhotoHistogram(rgb, width, height),
    positive: measurePhotoHistogram(rgba, width, height),
  },
  decorators: [
    (Story) => (
      <div className="relative min-h-72 overflow-hidden bg-workspace-base">
        <img
          src={landscape}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <div className="absolute top-3 left-3 w-64 max-w-[calc(100%-1.5rem)]">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof PhotoHistogram>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ScanAndPositive: Story = {};
export const ScanOnly: Story = { args: { inverted: false } };
export const Empty: Story = {
  args: { hasPhoto: false, scan: undefined, positive: undefined },
};

export const TonalInput: Story = {
  render: function Render() {
    const [black, setBlack] = useState(8);
    const [white, setWhite] = useState(185);
    const [midpoint, setMidpoint] = useState(116);
    const bins = Uint32Array.from(
      { length: tonalInputHistogramBins },
      (_, i) => {
        const index = (i * 96) / tonalInputHistogramBins;
        return Math.round(
          320 * Math.exp(-(((index - 20) / 9) ** 2)) +
            110 * Math.exp(-(((index - 47) / 17) ** 2)),
        );
      },
    );
    return (
      <div className="bg-panel-base p-3">
        <TonalInputHistogram bins={bins} />
        <RangeSlider
          label="Input Levels"
          max={inputLevelMax}
          lower={{
            label: 'Black point',
            value: black,
            onValueChange: setBlack,
          }}
          middle={{
            label: 'Midtone gamma',
            value: midpoint,
            onValueChange: setMidpoint,
          }}
          upper={{
            label: 'White point',
            value: white,
            onValueChange: setWhite,
          }}
        />
      </div>
    );
  },
};
