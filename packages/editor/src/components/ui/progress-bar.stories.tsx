import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProgressBar } from './progress-bar';

const meta = {
  title: 'Selection & feedback/Progress bar',
  component: ProgressBar,
  args: {
    label: 'Scans checked for starting brightness',
    value: 3,
    max: 36,
  },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 36, step: 1 } },
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ProgressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CheckingScans: Story = {};
export const Halfway: Story = { args: { value: 18 } };
export const Empty: Story = { args: { value: 0 } };
export const Complete: Story = { args: { value: 36 } };
