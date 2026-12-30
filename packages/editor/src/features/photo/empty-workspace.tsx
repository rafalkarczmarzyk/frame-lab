import type { ReactNode } from 'react';
import { FrameLabLogo } from '@/components/brand/frame-lab-logo';
import { PhotoDropOverlay } from './photo-drop-overlay';
import { PhotoLoadingIndicator } from './photo-loading-indicator';
import { appVersion as version, appBuild } from '@/lib/build-info';
import { PhotoIcon } from '@/components/icons/photo-icon';
import {
  EditorWorkspace,
  ToolSidebar,
} from '@/components/layout/editor-workspace';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { photoFormats } from '@/lib/platform';

function EmptyTools() {
  return (
    <ToolSidebar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarSection
          id="startup-photo"
          title="Photo"
          icon={<PhotoIcon />}
          iconTone="photo"
        >
          <p className="text-xs text-content-muted">No photo open</p>
          <dl className="mt-4 grid grid-cols-2 gap-y-3 text-xs text-content-muted">
            <dt>Dimensions</dt>
            <dd className="text-right">—</dd>
            <dt>File size</dt>
            <dd className="text-right">—</dd>
          </dl>
        </SidebarSection>
      </div>
    </ToolSidebar>
  );
}

export function EmptyPhotoCanvas({
  loadingLabel,
  onCancelLoading,
  draggingPhoto = false,
  addToRoll = false,
}: {
  loadingLabel?: string;
  onCancelLoading?: () => void;
  draggingPhoto?: boolean;
  addToRoll?: boolean;
}) {
  return (
    <div
      data-photo-canvas
      className="relative flex min-h-[40vh] min-w-0 flex-1 flex-col overflow-auto bg-workspace-base md:min-h-0"
    >
      {loadingLabel && (
        <PhotoLoadingIndicator
          label={loadingLabel}
          onCancel={onCancelLoading}
        />
      )}
      {draggingPhoto && <PhotoDropOverlay addToRoll={addToRoll} />}
      <div className="flex flex-1 items-center justify-center p-8">
        <section
          className="flex max-w-sm flex-col items-center text-center"
          aria-labelledby="empty-workspace-title"
        >
          <FrameLabLogo className="h-auto w-80 max-w-full text-content-muted" />
          <p className="mb-6 mt-3 text-[11px] text-content-muted">
            v{version}
            <span data-build-info> · build {appBuild}</span>
          </p>
          <h1
            id="empty-workspace-title"
            className="text-sm font-medium text-content-muted"
          >
            Drop photos here
          </h1>
          <p className="mt-2 text-xs text-content-muted">
            {photoFormats()} · or use Add photos above
          </p>
        </section>
      </div>
    </div>
  );
}

export function EmptyWorkspace({
  filmRoll,
  ...props
}: Parameters<typeof EmptyPhotoCanvas>[0] & { filmRoll: ReactNode }) {
  return (
    <EditorWorkspace>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <EmptyPhotoCanvas {...props} />
        {filmRoll}
      </div>
      <EmptyTools />
    </EditorWorkspace>
  );
}
