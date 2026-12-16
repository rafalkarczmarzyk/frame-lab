import { expect, userEvent, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Select } from './select';
const meta = {
  title: 'Fields/Select',
  component: Select,
  args: {
    'aria-label': 'Image format',
    value: 'jpeg',
    onValueChange: () => {},
    options: [
      { value: 'jpeg', label: 'JPEG' },
      { value: 'png', label: 'PNG' },
      { value: 'tiff', label: 'TIFF', disabled: true },
    ],
  },
  parameters: {
    docs: {
      description: {
        component:
          'Custom Radix select: portal, keyboard navigation, selected indicator and disabled options. Same primitive is used in the application.',
      },
    },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <Select {...args} value={value} onValueChange={setValue} />;
  },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('combobox'));
    await userEvent.click(
      within(document.body).getByRole('option', { name: /^PNG$/ }),
    );
    await expect(canvas.getByRole('combobox')).toHaveTextContent('PNG');
  },
};
export const Disabled: Story = { args: { disabled: true } };
