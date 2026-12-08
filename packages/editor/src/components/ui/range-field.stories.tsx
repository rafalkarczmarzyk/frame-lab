import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { RangeField } from './range-field';

const meta = {
  title: 'Fields/RangeField',
  component: RangeField,
  args: {
    label: 'Exposure',
    min: -4,
    max: 4,
    step: 0.05,
    unit: 'EV',
    value: -1.25,
    resetValue: 0,
    onValueChange: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <div className="w-52 space-y-2">
        <p className="text-xs">{args.label}</p>
        <RangeField {...args} value={value} onValueChange={setValue} />
      </div>
    );
  },
} satisfies Meta<typeof RangeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithUnit: Story = {};
export const CenteredAmount: Story = {
  args: { label: 'Amount', value: 0, thumb: 'ring' },
};
export const Disabled: Story = { args: { disabled: true } };
