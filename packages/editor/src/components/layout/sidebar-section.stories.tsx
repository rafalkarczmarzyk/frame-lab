import { ChartNoAxesColumn, Sun } from 'lucide-react';
import { PhotoIcon } from '../icons/photo-icon';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SidebarSection } from './sidebar-section';
import { NumberField } from '../ui/number-field';
const meta = {
  title: 'Sidebar & panels/SidebarSection',
  component: SidebarSection,
  args: {
    id: 'storybook-section',
    title: 'Tone',
    icon: <Sun />,
    iconTone: 'primary',
    children: (
      <NumberField
        label="Exposure"
        step={0.1}
        value={0}
        onValueChange={() => {}}
        min={-4}
        max={4}
      />
    ),
  },
  parameters: {
    docs: {
      description: {
        component:
          'Native details/summary. Independent sections keep their content mounted. Open state belongs to the current workspace and resets on reload. Module switches sit in the header and can be used while the section is collapsed.',
      },
    },
  },
} satisfies Meta<typeof SidebarSection>;
export default meta;
type Story = StoryObj<typeof meta>;
function AccordionGroup() {
  const [exposure, setExposure] = useState(2);
  return (
    <div className="w-full max-w-xs bg-app-base">
      <SidebarSection
        id="story-group-photo"
        title="Photo"
        iconTone="photo"
        icon={<PhotoIcon />}

        defaultOpen={false}
      >
        <p className="text-xs leading-5">
          park-preview.jpg
          <br />
          2400 × 1600 px
        </p>
      </SidebarSection>
      <SidebarSection
        id="story-group-tone"
        title="Tone"
        iconTone="primary"
        icon={<Sun />}
      >
        <NumberField
          label="Exposure"
          step={0.1}
          value={exposure}
          onValueChange={setExposure}
          min={-4}
          max={4}
        />
      </SidebarSection>
    </div>
  );
}

export const Default: Story = {
  render: () => <AccordionGroup />,
  parameters: {
    docs: {
      description: {
        story:
          'Multiple independent sections with editable content. Open several at once; collapsing a section preserves its values. This preview does not save preferences.',
      },
    },
  },
};
export const Open: Story = {};
export const Collapsed: Story = {
  args: { defaultOpen: false, id: 'storybook-collapsed' },
};

export const WithIcon: Story = { args: { icon: <ChartNoAxesColumn /> } };

export const WithModuleSwitch: Story = {
  render: function ModuleSwitchStory() {
    const [enabled, setEnabled] = useState(true);
    const [exposure, setExposure] = useState(0);
    return (
      <SidebarSection
        id="story-module"
        title="Tone"
        defaultOpen={false}
        moduleSwitch={{ checked: enabled, onCheckedChange: setEnabled }}
      >
        <NumberField
          label="Exposure"
          value={exposure}
          min={-4}
          max={4}
          step={0.05}
          onValueChange={setExposure}
        />
      </SidebarSection>
    );
  },
};
