import type { RecentFile } from '@/lib/recent-files';
import { SettingsDialog } from '@/features/settings/settings-dialog';
import { useEffect, useState, type ReactNode } from 'react';
import { platform as platformServices } from '@/lib/platform';
import { useConfigurationValue } from '@/hooks/use-configuration-value';
import { usePlatform } from '@/hooks/use-platform';
import { MacOSTitleBar } from './macos-title-bar';
import { cn } from '@/lib/utils';
import { AboutSplash } from '@/features/about/about-splash';
import { readBrowserTheme, saveBrowserTheme } from '@/lib/appearance';
import { themeOptions, type AppTheme } from '../../../../core/src/appearance';
import { defaultDesktopConfig } from '../../../../core/src/desktop-config';
import type { ActionMenuItem } from '@/components/ui/action-menu';
import { AppMenu } from './app-menu';
import frameLabIcon from '@/assets/graphics/framelab-brand-icon.png';

const entryScript = (page: Document) =>
  page
    .querySelector<HTMLScriptElement>('script[type="module"][src]')
    ?.getAttribute('src');

async function checkWebUpdate() {
  const runningEntry = entryScript(document);
  const response = await fetch(window.location.href, { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not read the deployed app.');
  const latestEntry = entryScript(
    new DOMParser().parseFromString(await response.text(), 'text/html'),
  );
  if (!runningEntry || !latestEntry)
    throw new Error('Could not identify the web build.');
  return latestEntry !== runningEntry;
}

export function AppHeader({
  children,
  photoAction,
  presetAction,
  historyAction,
  zoomAction,
  fileMenuItems,
  editMenu,
  viewMenuItems,
  showToolbar = true,
  hideAppMenu = false,
  recentFiles,
  onOpenRecent,
  onRemoveRecent,
}: {
  children?: ReactNode;
  photoAction?: ReactNode;
  presetAction?: ReactNode;
  historyAction?: ReactNode;
  zoomAction?: ReactNode;
  fileMenuItems?: readonly ActionMenuItem[];
  editMenu?: ReactNode;
  viewMenuItems?: readonly ActionMenuItem[];
  showToolbar?: boolean;
  hideAppMenu?: boolean;
  recentFiles?: readonly RecentFile[];
  onOpenRecent?(entry: RecentFile): void;
  onRemoveRecent?(id?: string): void;
}) {
  const [aboutOpen, setAboutOpen] = useState(
    () => showToolbar && (platformServices().startupAbout?.show ?? false),
  );
  useEffect(() => {
    if (aboutOpen) platformServices().startupAbout?.markShown();
  }, [aboutOpen]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const configuration = platformServices().configuration;
  const [browserTheme, setBrowserTheme] = useState(readBrowserTheme);
  const theme = useConfigurationValue('theme', browserTheme);
  const [menuError, setMenuError] = useState('');
  const [updateStatus, setUpdateStatus] = useState('');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const checkForUpdates = async () => {
    setCheckingUpdates(true);
    setUpdateStatus('');
    try {
      setUpdateStatus(
        (await checkWebUpdate())
          ? 'A new web version is available. Save your work and reload to update.'
          : 'You’re using the latest web version.',
      );
    } catch {
      setUpdateStatus('Could not check for updates. Try again later.');
    } finally {
      setCheckingUpdates(false);
    }
  };
  const [fullscreen, setFullscreen] = useState(
    () => !!document.fullscreenElement,
  );
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const selectTheme = (value: AppTheme) => {
    saveBrowserTheme(value);
    setBrowserTheme(value);
  };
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
            if (configuration) await configuration.save(values, 'settings');
            else if (values.theme) selectTheme(values.theme);
          }}
          onReveal={configuration?.reveal}
          recentFiles={recentFiles}
          onOpenRecent={
            onOpenRecent &&
            ((entry) => {
              setSettingsOpen(false);
              onOpenRecent(entry);
            })
          }
          onRemoveRecent={onRemoveRecent}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {isMacOS && <MacOSTitleBar />}
      {isWeb && !fullscreen && !hideAppMenu && (
        <nav
          aria-label="Application menu"
          className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border-subtle bg-header-base px-3 py-1 text-content-primary sm:px-5"
        >
          <AppMenu
            label="FrameLab"
            icon={<img src={frameLabIcon} alt="" className="size-4" />}
            items={[
              { label: 'About FrameLab', onSelect: () => setAboutOpen(true) },
              ...(import.meta.env.PROD
                ? [
                    {
                      label: 'Check for Updates…',
                      disabled: checkingUpdates,
                      onSelect: () => void checkForUpdates(),
                    },
                  ]
                : []),
              { label: 'Settings…', onSelect: () => setSettingsOpen(true) },
            ]}
          />
          {fileMenuItems && <AppMenu label="File" items={fileMenuItems} />}
          {editMenu}
          {viewMenuItems && <AppMenu label="View" items={viewMenuItems} />}
          <AppMenu
            label="Appearance"
            items={themeOptions.map(({ value, label }) => ({
              label,
              checkRole: 'radio',
              checked: theme === value,
              onSelect: () => selectTheme(value),
            }))}
          />
          {document.fullscreenEnabled && (
            <AppMenu
              label="Window"
              items={[
                {
                  label: 'Enter Full Screen',
                  onSelect: () => {
                    setMenuError('');
                    const change = document.fullscreenElement
                      ? document.exitFullscreen()
                      : document.documentElement.requestFullscreen();
                    void change.catch(() =>
                      setMenuError('Could not change full screen mode.'),
                    );
                  },
                },
              ]}
            />
          )}
          {updateStatus && (
            <span role="status" className="text-xs">
              {updateStatus}
            </span>
          )}
          {menuError && (
            <span role="alert" className="text-xs">
              {menuError}
            </span>
          )}
        </nav>
      )}
      {aboutOpen && <AboutSplash onClose={() => setAboutOpen(false)} />}
      {showToolbar && (
        <header
          data-platform={platform}
          className={cn(
            '@container flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-header-base text-content-primary sm:gap-4',
            isWeb ? 'min-h-12 px-3 sm:px-5' : 'p-1.5',
          )}
        >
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
      )}
    </>
  );
}
