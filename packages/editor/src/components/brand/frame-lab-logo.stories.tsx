import type { Meta, StoryObj } from '@storybook/react-vite';
import { FrameLabLogo } from './frame-lab-logo';
const meta = {
  title: 'Foundations/FrameLabLogo',
  component: FrameLabLogo,
  args: { className: 'h-8 w-auto text-content-primary' },
} satisfies Meta<typeof FrameLabLogo>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Accent: Story = {
  args: { className: 'h-8 w-auto text-accent-color' },
};
