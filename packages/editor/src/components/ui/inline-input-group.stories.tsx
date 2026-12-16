import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { InlineInputGroup } from './inline-input-group';
import { NumberField } from './number-field';
import { SegmentedControl } from './segmented-control';

const meta = {
  title: 'Field groups/InlineInputGroup',
  component: InlineInputGroup,
  parameters: {
    docs: {
      description: {
        component:
          '36 px layout row for related controls. Shared surfaces use control-segments with 4 px padding and 28 px inner controls.',
      },
    },
  },
} satisfies Meta<typeof InlineInputGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

function Examples() {
  const [unit, setUnit] = useState('auto');
  const [height, setHeight] = useState(1.5);
  const [exposure, setExposure] = useState(0);
  return (
    <div className="max-w-md space-y-4">
      <InlineInputGroup label="Input Levels">
        <SegmentedControl
          label="Black point mode"
          value={unit}
          onValueChange={setUnit}
          options={[
            { value: 'auto', label: 'Auto', content: 'Auto' },
            { value: 'manual', label: 'Manual', content: 'Manual' },
          ]}
          className="min-w-0 flex-[1.1]"
        />
        <NumberField
          label="Black point"
          hideLabel
          value={height}
          onValueChange={setHeight}
          min={0.1}
          max={100}
          step={0.1}
          unit="%"
          disabled={unit === 'auto'}
        />
      </InlineInputGroup>
      <InlineInputGroup
        label="Exposure"
        className="grid grid-cols-[1rem_minmax(0,1fr)]"
      >
        <RotateCcw
          className="size-4 text-content-secondary"
          aria-hidden="true"
        />
        <NumberField
          label="Exposure"
          hideLabel
          value={exposure}
          onValueChange={setExposure}
          min={-4}
          max={4}
          step={0.1}
          unit="EV"
        />
      </InlineInputGroup>
    </div>
  );
}

export const CompactControls: Story = {
  args: { children: null },
  render: () => <Examples />,
};
