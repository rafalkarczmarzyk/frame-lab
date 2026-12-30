import { rollColorSchema } from '../../../../core/src/roll-colors';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronDown,
  Images,
  Plus,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { FrameLabLogo } from '@/components/brand/frame-lab-logo';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { photoFormats, platform } from '@/lib/platform';
import { appBuild, appCopyright, appVersion } from '@/lib/build-info';
import type { FrameEdits } from '@/features/photo/use-frame-edits';
import { PhotoDropOverlay } from '@/features/photo/photo-drop-overlay';
import {
  cacheRecentPreview,
  readBrowserRecentFile,
  readRecentPreview,
  savedBrowserRollPreview,
  type RecentFile,
  type RecentFilePreview,
  type RecentPreview,
} from '@/lib/recent-files';

import '@/components/brand/film-roll-label.css';
import './start-screen.css';

const recentDateFormat = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

let previewQueue = Promise.resolve();

function mergePreviews(roster: RecentPreview[], additional: RecentPreview[]) {
  if (!roster.length) return additional;
  const byId = new Map(
    additional.flatMap((frame, i) =>
      frame.src ? [[frame.id ?? `${i}:${frame.name}`, frame.src] as const] : [],
    ),
  );
  return roster.map((frame, i) => ({
    ...frame,
    src: frame.src || byId.get(frame.id ?? `${i}:${frame.name}`) || '',
  }));
}

function queueSourcePreview(
  entry: RecentFile,
  signal: AbortSignal,
  edits: FrameEdits | undefined,
  existing: RecentPreview[],
) {
  const request = previewQueue.then(async () => {
    signal.throwIfAborted();
    const services = platform();
    const service = services.recentFiles;
    if (entry.kind === 'roll' && !services.rollProjects) return existing;
    const file = service
      ? await service.read(entry, true)
      : await readBrowserRecentFile(entry, false);
    if (!file) return existing;
    signal.throwIfAborted();
    const previews = await import('../photo/project-previews');
    if (entry.kind === 'roll') {
      const { parseRollProject, rollProjectByteLimit } =
        await import('../../../../core/src/roll-project');
      if (file.size > rollProjectByteLimit) return existing;
      const project = parseRollProject(await file.text());
      const roster = mergePreviews(
        previews.projectRecentPreviews(project),
        existing,
      );
      if (!roster.length || roster.some(({ src }) => src)) return roster;
      const sources = await services.rollProjects?.locateSources(
        file,
        project.frames,
        signal,
      );
      if (!sources) return roster;
      const generated = await previews.renderProjectPreviews(project, sources, {
        signal,
        byteBudget: rollProjectByteLimit,
      });
      if (!generated) return roster;
      return mergePreviews(
        roster,
        generated.map(({ frameId, jpeg }) => ({
          id: frameId,
          name: '',
          src: jpeg,
        })),
      );
    }
    const browserEdits = !service
      ? await import('../photo/photo-edit-storage')
          .then((storage) => storage.readBrowserRecentEdits(file))
          .catch(() => undefined)
      : undefined;
    const src = await previews.renderRecentScanPreview(
      file,
      signal,
      edits ?? browserEdits,
    );
    signal.throwIfAborted();
    return [{ name: entry.name, src }];
  });
  previewQueue = request.then(
    () => {},
    () => {},
  );
  return request;
}

function RollPreviewGrid({
  frames,
  featured,
}: {
  frames: readonly RecentPreview[];
  featured?: boolean;
}) {
  const thumbnails = frames.filter(({ src }) => src);
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = viewport.current;
    if (!featured || !element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [featured]);

  const maximumFrameWidth = 192;
  const targetGridHeight = 320;
  let columns = Math.ceil(Math.sqrt(thumbnails.length));
  if (featured && width > 0 && thumbnails.length) {
    columns = Math.min(thumbnails.length, Math.ceil(width / maximumFrameWidth));
    while (
      columns < thumbnails.length &&
      (Math.ceil(thumbnails.length / columns) * (width / columns)) / 1.5 >
        targetGridHeight
    ) {
      columns++;
    }
  }

  return (
    <div
      ref={viewport}
      aria-hidden="true"
      className={
        featured
          ? 'relative flex min-h-24 w-full items-center overflow-hidden rounded-lg bg-workspace-base'
          : 'relative isolate flex aspect-[3/2] shrink-0 items-center justify-center overflow-hidden bg-workspace-base'
      }
    >
      {thumbnails.length ? (
        <div
          className={
            featured ? 'grid w-full' : 'absolute inset-0 grid auto-rows-fr'
          }
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            maxWidth: featured ? columns * maximumFrameWidth : undefined,
          }}
        >
          {thumbnails.map(({ id, src }, index) => (
            <img
              key={id ?? index}
              src={src}
              alt=""
              className={
                featured
                  ? 'aspect-[3/2] w-full object-cover'
                  : 'h-full min-h-0 w-full min-w-0 object-cover'
              }
            />
          ))}
        </div>
      ) : (
        <span className="mx-auto text-sm text-content-muted">No thumbnail</span>
      )}
    </div>
  );
}

function RecentCard({
  entry,
  featuredHost,
  disabled,
  onOpen,
  onRemove,
}: {
  entry: RecentFile;
  featuredHost?: HTMLElement | null;
  disabled?: boolean;
  onOpen(): void;
  onRemove?(): void;
}) {
  const card = useRef<HTMLLIElement>(null);
  const [gridFrames, setGridFrames] = useState<RecentPreview[]>([]);
  const isRoll = entry.kind === 'roll';
  const [frameCount, setFrameCount] = useState<number>();
  const scanCount =
    frameCount === undefined
      ? undefined
      : `${frameCount} ${frameCount === 1 ? 'scan' : 'scans'}`;
  const [savedRollColor, setSavedRollColor] =
    useState<RecentFile['rollColor']>();
  const rollColor =
    savedRollColor ??
    rollColorSchema.safeParse(entry.rollColor).data ??
    'film-base';
  const [rollName, setRollName] = useState<string>();
  const cachedRollName =
    typeof entry.rollName === 'string' ? entry.rollName.trim() : '';
  const title = rollName || cachedRollName || entry.name;
  const rollBadge = `film-roll-label film-roll-label-${rollColor} recent-entry-roll-label w-fit max-w-full wrap-anywhere rounded-md px-2 py-1 text-base font-semibold`;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const element = card.current;
    const coverPreviews = new Map<string, Promise<string>>();
    const showFrames = async (previews: RecentPreview[]) => {
      if (signal.aborted) return;
      const { coverRollPreview } = await import('../photo/project-previews');
      if (signal.aborted) return;
      const covered = await Promise.all(
        previews.map(async (frame) => {
          if (!frame.src) return frame;
          let preview = coverPreviews.get(frame.src);
          if (!preview) {
            preview = coverRollPreview(frame.src).catch(() => frame.src);
            coverPreviews.set(frame.src, preview);
          }
          return { ...frame, src: await preview };
        }),
      );
      if (!signal.aborted) setGridFrames(covered);
    };
    const load = async () => {
      const service = platform().recentFiles;
      const key = entry.previewKey ?? `history:${entry.id}`;
      const pendingSaved: Promise<RecentFilePreview> = (
        service ? service.preview(entry.id) : savedBrowserRollPreview(entry)
      ).catch(() => ({ frames: [] }));
      const [cached, live] = await Promise.all([
        readRecentPreview(`${key}:saved`),
        readRecentPreview(key),
      ]);
      if (signal.aborted) return;
      const local = mergePreviews(cached, live);
      if (local.length) await showFrames(local);
      const saved = await pendingSaved;
      if (signal.aborted) return;
      setFrameCount(saved.frameCount ?? (cached.length || undefined));
      setRollName(saved.rollName?.trim());
      setSavedRollColor(rollColorSchema.safeParse(saved.rollColor).data);
      const available = mergePreviews(
        mergePreviews(saved.frames, cached),
        live,
      );
      await showFrames(available);
      if (available.some(({ src }) => src)) return;
      const generated = await queueSourcePreview(
        entry,
        signal,
        saved.edits,
        available,
      ).catch(() => available);
      if (signal.aborted) return;
      cacheRecentPreview(key, generated);
      await showFrames(generated);
    };
    const observer = new IntersectionObserver(
      (items) => {
        if (!items.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: '120px' },
    );
    if (element) observer.observe(element);
    if (featuredHost) observer.observe(featuredHost);
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, [entry, featuredHost]);
  const date = entry.openedAt ? new Date(entry.openedAt) : undefined;

  return (
    <li
      ref={card}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-subtle bg-sidebar-base"
    >
      <RollPreviewGrid frames={gridFrames} />
      <div className="flex flex-1 flex-col gap-1 px-2 py-3 text-sm">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p
            className={
              isRoll ? `${rollBadge} min-w-0 truncate` : 'truncate font-medium'
            }
            title={title}
          >
            {title}
          </p>
          {scanCount && (
            <p className="recent-entry-label-detail shrink-0 text-xs">
              {scanCount}
            </p>
          )}
        </div>
        {date && (
          <time
            className="recent-entry-label-detail mt-auto block truncate text-xs"
            dateTime={date.toISOString()}
          >
            {isRoll ? 'Last opened or saved' : 'Last opened'}{' '}
            <span className="whitespace-nowrap">
              {recentDateFormat.format(date)}
            </span>
          </time>
        )}
      </div>
      <button
        type="button"
        className="absolute inset-0 z-10 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-input-focus-ring disabled:cursor-default"
        disabled={disabled}
        onClick={onOpen}
        aria-label={`Open ${entry.kind === 'roll' ? 'roll' : 'scan'}: ${title}`}
      />
      {featuredHost &&
        createPortal(
          <div className="space-y-3">
            <RollPreviewGrid frames={gridFrames} featured />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className={rollBadge}>{title}</p>
                <p className="text-sm text-content-secondary">
                  {scanCount && <>{scanCount} · </>}
                  {entry.rollOpenedAt
                    ? 'Last opened'
                    : 'Last opened or saved'}{' '}
                  {recentDateFormat.format(
                    entry.rollOpenedAt ?? entry.openedAt,
                  )}
                </p>
              </div>
              <Button variant="outline" disabled={disabled} onClick={onOpen}>
                Open roll
              </Button>
            </div>
          </div>,
          featuredHost,
        )}
      {onRemove && (
        <IconButton
          className="absolute right-2 top-2 z-20"
          label={`Remove ${title} from history`}
          tooltip="Remove from history"
          disabled={disabled}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </IconButton>
      )}
    </li>
  );
}

function RecentGrid({
  title,
  emptyLabel,
  entries,
  featuredId,
  featuredHost,
  disabled,
  actions,
  onOpen,
  onRemove,
}: {
  title: string;
  emptyLabel: string;
  entries: readonly RecentFile[];
  featuredId?: string;
  featuredHost: HTMLElement | null;
  disabled?: boolean;
  actions?: ReactNode;
  onOpen(entry: RecentFile): void;
  onRemove?(id: string): void;
}) {
  return (
    <div className="relative">
      {actions && <div className="absolute right-0 top-0">{actions}</div>}
      <details open className="group space-y-3">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 border-b border-border-subtle pb-2 pr-12 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-input-focus-ring [&::-webkit-details-marker]:hidden">
          <ChevronDown
            aria-hidden="true"
            className="size-4 -rotate-90 text-content-secondary group-open:rotate-0"
          />
          {title}
        </summary>
        {entries.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {entries.map((entry) => (
              <RecentCard
                key={entry.id}
                entry={entry}
                featuredHost={
                  entry.id === featuredId ? featuredHost : undefined
                }
                disabled={disabled}
                onOpen={() => onOpen(entry)}
                onRemove={onRemove ? () => onRemove(entry.id) : undefined}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-content-secondary">{emptyLabel}</p>
        )}
      </details>
    </div>
  );
}

export function StartScreen({
  recent,
  disabled,
  dragging,
  onNewRoll,
  onChooseScans,
  onOpenRoll,
  onOpenSettings,
  onOpenRecent,
  onRemoveRecent,
}: {
  recent: readonly RecentFile[];
  disabled?: boolean;
  dragging?: boolean;
  onNewRoll(): void;
  onChooseScans(): void;
  onOpenRoll(): void;
  onOpenSettings(): void;
  onOpenRecent(entry: RecentFile): void;
  onRemoveRecent?(id?: string): void;
}) {
  const [featuredHost, setFeaturedHost] = useState<HTMLDivElement | null>(null);
  const rolls = recent.filter(({ kind }) => kind === 'roll');
  const lastOpened = rolls.reduce<RecentFile | undefined>((latest, entry) => {
    const opened = entry.rollOpenedAt;
    return opened &&
      Number.isFinite(opened) &&
      opened > (latest?.rollOpenedAt ?? 0)
      ? entry
      : latest;
  }, undefined);
  const featured = lastOpened ?? rolls[0];
  return (
    <div
      data-photo-canvas
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-start-screen-base"
    >
      {dragging && <PhotoDropOverlay />}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto flex min-h-full w-full max-w-[96rem] flex-col gap-8 sm:gap-10">
          <div className="flex flex-col gap-6 border-b border-border-subtle pb-6 lg:flex-row lg:items-center lg:justify-between">
            <h1 className="max-w-full">
              <FrameLabLogo className="h-auto w-64 max-w-full text-content-primary sm:w-80" />
            </h1>
            <div className="flex flex-wrap items-start gap-3">
              <Button
                icon={<Plus />}
                className="min-h-12 min-w-40 px-6 text-base"
                disabled={disabled}
                onClick={onNewRoll}
              >
                Create roll
              </Button>
              <Button
                icon={<Images />}
                className="min-h-12 min-w-40 px-6 text-base"
                disabled={disabled}
                variant="outline"
                onClick={onOpenRoll}
              >
                Open roll…
              </Button>
            </div>
          </div>
          <div
            className={
              featured
                ? 'grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
                : ''
            }
          >
            {featured && (
              <section
                aria-labelledby="continue-editing-title"
                className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-subtle bg-sidebar-base p-4"
              >
                <h2
                  id="continue-editing-title"
                  className="text-2xl font-semibold"
                >
                  Continue editing
                </h2>
                <div ref={setFeaturedHost} className="min-h-24" />
              </section>
            )}
            <section
              aria-labelledby="start-drop-title"
              className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-subtle bg-sidebar-base p-6 text-center"
            >
              <Upload
                aria-hidden="true"
                className="size-6 text-content-secondary"
              />
              <h2 id="start-drop-title" className="text-sm font-semibold">
                Drop scans anywhere on this screen to create a roll
              </h2>
              <p className="text-xs text-content-secondary">{photoFormats()}</p>
              <Button
                variant="outline"
                disabled={disabled}
                onClick={onChooseScans}
              >
                Choose files…
              </Button>
            </section>
          </div>
          <RecentGrid
            title="Recent rolls"
            emptyLabel="No recent rolls yet."
            entries={rolls}
            featuredId={featured?.id}
            featuredHost={featuredHost}
            disabled={disabled}
            actions={
              onRemoveRecent && (
                <ActionMenu
                  label="Manage recent rolls"
                  disabled={disabled}
                  items={[
                    {
                      label: 'Clear Recent',
                      disabled: recent.length === 0,
                      onSelect: () => onRemoveRecent(),
                    },
                  ]}
                />
              )
            }
            onOpen={onOpenRecent}
            onRemove={onRemoveRecent}
          />
          <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
            <Button
              variant="outline"
              size="sm"
              icon={<Settings aria-hidden="true" />}
              onClick={onOpenSettings}
            >
              Settings
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a
                href="https://github.com/rafalkarczmarzyk/frame-lab/blob/master/docs/USER_GUIDE.md"
                target="_blank"
                rel="noopener noreferrer"
              >
                <BookOpen aria-hidden="true" />
                User guide
              </a>
            </Button>
          </div>
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-x-4 gap-y-1 px-4 pb-3 text-xs text-content-secondary sm:px-8">
        <p data-build-info>
          v{appVersion} · build {appBuild}
        </p>
        <p>{appCopyright}</p>
      </footer>
    </div>
  );
}
