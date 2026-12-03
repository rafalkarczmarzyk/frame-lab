import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { RangeSlider } from './range-slider';

const meta = {
  title: 'Selection & feedback/Range slider',
  component: RangeSlider,
  args: {
    label: 'Tonal range',
    lower: { label: 'Black point', value: 5, onValueChange: () => {} },
    upper: { label: 'White point', value: 100, onValueChange: () => {} },
    max: 200,
  },
  render: function Render(args) {
    const [lower, setLower] = useState(args.lower.value);
    const [upper, setUpper] = useState(args.upper.value);
    return (
      <div className="max-w-sm">
        <RangeSlider
          {...args}
          lower={{ ...args.lower, value: lower, onValueChange: setLower }}
          upper={{ ...args.upper, value: upper, onValueChange: setUpper }}
        />
      </div>
    );
  },
} satisfies Meta<typeof RangeSlider>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
