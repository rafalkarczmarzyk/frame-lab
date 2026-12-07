import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SidebarSection } from '../components/layout/sidebar-section';
import { Pipette } from 'lucide-react';
import { Field } from '../components/ui/field';
import { InlineInputGroup } from '../components/ui/inline-input-group';
import { IconButton } from '../components/ui/icon-button';
import { Button } from '../components/ui/button';
import { Slider } from '../components/ui/slider';
import photo from '../../../../public/images/start-screen-bird.jpg';
import { themeOptions, type AppTheme } from '../../../core/src/appearance';

const meta = {
  title: 'Foundations/Film palette',
  tags: ['!autodocs'],
} satisfies Meta;

export default meta;

function PalettePreview({ title, theme }: { title: string; theme: AppTheme }) {
  const [contrast, setContrast] = useState(58);
  const [sampled, setSampled] = useState(false);

  return (
    <section data-theme={theme} className="text-content-primary">
      <div className="overflow-hidden rounded-xl border border-border-subtle bg-app-base">
        <h2 className="px-4 py-3 text-sm font-semibold">{title}</h2>
        <div className="grid h-52 place-items-center bg-workspace-base p-4">
          <img
            src={photo}
            alt="Sample photograph"
            className="h-full min-h-0 max-w-full object-contain"
          />
        </div>
        <SidebarSection id="tone" title="Tone" collapsible={false}>
          <div className="flex justify-between gap-3 text-xs">
            <span>Contrast</span>
            <span className="tabular-nums">{contrast}</span>
          </div>
          <Slider
            label={`${title} contrast`}
            value={contrast}
            onValueChange={setContrast}
            resetValue={58}
          />
          <Field label="Pick film base" className="mt-3">
            {(id) => (
              <InlineInputGroup className="control-segments w-full justify-between">
                <IconButton
                  id={id}
                  label="Pick film base"
                  className="control-segment"
                  aria-pressed={sampled}
                  onClick={() => setSampled(true)}
                >
                  <Pipette aria-hidden="true" />
                </IconButton>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!sampled}
                  onClick={() => setSampled(false)}
                >
                  Clear sample
                </Button>
              </InlineInputGroup>
            )}
          </Field>
        </SidebarSection>
        <div className="flex flex-wrap gap-2 px-3 pb-3">
          <Button>Export frame</Button>
          <Button variant="outline" onClick={() => setContrast(58)}>
            Reset
          </Button>
          <Button color="crimson">Clear edits</Button>
        </div>
      </div>
    </section>
  );
}

export const Comparison: StoryObj<typeof meta> = {
  render: () => (
    <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-3">
      {themeOptions.map(({ value, label }) => (
        <PalettePreview key={value} title={label} theme={value} />
      ))}
    </div>
  ),
};
