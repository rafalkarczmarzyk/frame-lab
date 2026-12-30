import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '@/components/ui/button';
import { copySettingsSnapshot } from './copy-photo-settings';
import { CopySettingsDialog } from './copy-settings-dialog';

function Preview({ rollFrame = false }: { rollFrame?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} aria-haspopup="dialog">
        Copy settings
      </Button>
      {open && (
        <CopySettingsDialog
          sourceName="Frame 01.CR3"
          settings={copySettingsSnapshot(
            {},
            rollFrame ? { temperature: 24, tint: -12 } : undefined,
          )}
          rollFrame={rollFrame}
          rawSource
          onCancel={() => setOpen(false)}
          onCopy={() => setOpen(false)}
        />
      )}
    </>
  );
}

const meta = {
  title: 'Photo/Copy settings',
  component: Preview,
  parameters: {
    docs: {
      story: { inline: false, height: '540px' },
      description: {
        component:
          'Open the dialog and choose Select none, then select Exposure to see the partial state. Skip calibration selects settings outside Negative Conversion. Use Tab to move through visible controls, Space to toggle a checkbox, and Escape to close.',
      },
    },
  },
} satisfies Meta<typeof Preview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Playground: Story = {};

export const RollColorBalance: Story = { args: { rollFrame: true } };
