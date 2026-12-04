import { SettingsDialog } from '@/features/settings/settings-dialog';
import { Tooltip } from '@/components/ui/tooltip';
import { useEffect, useState, type ReactNode } from 'react';
import { platform as platformServices } from '@/lib/platform';
import { useConfigurationValue } from '@/hooks/use-configuration-value';
import { usePlatform } from '@/hooks/use-platform';
import { MacOSTitleBar } from './macos-title-bar';
import { cn } from '@/lib/utils';
import { AboutSplash } from '@/features/about/about-splash';
import { FrameLabLogo } from '@/components/brand/frame-lab-logo';
import { readBrowserTheme, saveBrowserTheme } from '@/lib/appearance';
import { defaultDesktopConfig } from '../../../../core/src/desktop-config';
import { Button } from '@/components/ui/button';

export function AppHeader({
  children,
  photoAction,
  presetAction,
  historyAction,
  zoomAction,
}: {
  children?: ReactNode;
  photoAction?: ReactNode;
  presetAction?: ReactNode;
  historyAction?: ReactNode;
  zoomAction?: ReactNode;
}) {
  const [aboutOpen, setAboutOpen] = useState(
    () => platformServices().startupAbout?.show ?? false,
  );
  useEffect(() => {
    if (aboutOpen) platformServices().startupAbout?.markShown();
  }, [aboutOpen]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const configuration = platformServices().configuration;
  const theme = useConfigurationValue('theme', readBrowserTheme());
  useEffect(() => {
    const show = () => {
      setAboutOpen(false);
      setSettingsOpen(true);
    };
    const unsubscribe = platformServices().onSettings?.(show);
    window.addEventListener('framelab-open-settings', show);
    return () => {
      unsubscribe?.();
      window.removeEventListener('framelab-open-settings', show);
    };
  }, []);
  const { platform, isWeb, isMacOS } = usePlatform();
  useEffect(
    () =>
      platformServices().onAbout?.(() => {
        setSettingsOpen(false);
        setAboutOpen(true);
      }),
    [],
  );
  return (
    <>
      {settingsOpen && (
        <SettingsDialog
          initial={configuration?.current() ?? defaultDesktopConfig()}
          theme={theme}
          warning={configuration?.warning()}
          onSave={async (values) => {
            if (configuration) await configuration.save(values);
            else if (values.theme) saveBrowserTheme(values.theme);
          }}
          onReveal={configuration?.reveal}
          onOpenPhotoEditsFolder={platformServices().openPhotoEditsFolder}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {isMacOS && <MacOSTitleBar />}
      <header
        data-platform={platform}
        className={cn(
          '@container flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-header-base text-content-primary sm:gap-4',
          isWeb ? 'min-h-12 px-3 sm:px-5' : 'p-1.5',
        )}
      >
        {isWeb && (
          <div className="flex shrink-0 items-center gap-1">
            <Tooltip content="About FrameLab">
              <button
                type="button"
                aria-label="About FrameLab"
                className="control-button control-height inline-flex min-w-10 shrink-0 items-center justify-center px-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus-ring"
                onClick={() => setAboutOpen(true)}
              >
                <span className="inline-flex shrink-0 items-center">
                  <FrameLabLogo className="hidden h-[22px] w-auto sm:block" />
                  <FrameLabLogo compact className="size-[22px] sm:hidden" />
                </span>
              </button>
            </Tooltip>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAboutOpen(true)}
            >
              About
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSettingsOpen(true)}
            >
              Settings
            </Button>
          </div>
        )}
        {aboutOpen && <AboutSplash onClose={() => setAboutOpen(false)} />}
        {(photoAction || historyAction) && (
          <div className="flex shrink-0 items-center gap-1">
            {photoAction}
            {historyAction}
          </div>
        )}
        {zoomAction && (
          <div className="order-last min-w-0 basis-full @min-[1280px]:order-none @min-[1280px]:basis-auto">
            {zoomAction}
          </div>
        )}
        <div className="min-w-0 flex-1" />
        {presetAction}
        {children && (
          <div className="flex shrink-0 items-center">{children}</div>
        )}
      </header>
    </>
  );
}
