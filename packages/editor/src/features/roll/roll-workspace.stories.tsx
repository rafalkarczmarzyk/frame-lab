import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  colorPlus200Candidate,
  colorPlus200EosRpCalibration,
} from '../../../../core/src/roll-development';
import { newRoll } from './roll-project-files';
import { RollWorkspace } from './roll-workspace';

const meta = {
  title: 'Screens/Roll project',
  component: RollWorkspace,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof RollWorkspace>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyProject: Story = {};

export const StartingBrightness: Story = {
  args: {
    initialProject: {
      project: {
        ...newRoll('ColorPlus 200'),
        profile: colorPlus200Candidate,
        calibration: colorPlus200EosRpCalibration,
        startingBrightness: 0.75,
      },
      sources: new Map(),
    },
  },
};

export const CustomCalibration: Story = {
  args: {
    initialProject: {
      project: {
        ...newRoll('ColorPlus 200'),
        profile: colorPlus200Candidate,
        calibration: {
          ...colorPlus200EosRpCalibration,
          base: [10100, 11650, 4700],
        },
      },
      sources: new Map(),
    },
  },
};
