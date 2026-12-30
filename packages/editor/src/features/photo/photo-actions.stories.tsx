import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhotoActions } from './photo-actions';

const meta = {
  title: 'Actions/PhotoActions',
  component: PhotoActions,
  args: { hasPhoto: false, onOpen: () => {}, onClose: () => {} },
} satisfies Meta<typeof PhotoActions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const PhotoLoaded: Story = { args: { hasPhoto: true } };
export const RollLoaded: Story = {
  args: {
    hasPhoto: true,
    hasRoll: true,
    photoCount: 12,
    onSaveEdits: () => {},
    saveLabel: 'Save film roll',
    onDisposeRoll: () => {},
  },
};
export const EmptyActiveRoll: Story = {
  args: { ...RollLoaded.args, hasPhoto: false, photoCount: 0 },
};
export const Importing: Story = { args: { hasPhoto: true, loading: true } };
export const Interactive: Story = {
  render: function Interactive() {
    const [hasPhoto, setHasPhoto] = useState(false);
    return (
      <div className="flex flex-col items-start gap-4">
        <PhotoActions
          hasPhoto={hasPhoto}
          onOpen={() => setHasPhoto(true)}
          onClose={() => setHasPhoto(false)}
        />
        <p role="status">{hasPhoto ? 'Photo loaded' : 'No photo'}</p>
      </div>
    );
  },
};
