import type { Meta, StoryObj } from '@storybook/react-vite';
import { FrameLabIcon } from './frame-lab-icon';

const meta = {
  title: 'Foundations/FrameLabIcon',
  component: FrameLabIcon,
  args: { width: 32, height: 32, className: 'size-8 text-content-primary' },
} satisfies Meta<typeof FrameLabIcon>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Accent: Story = {
  args: { className: 'size-8 text-accent-color' },
};
