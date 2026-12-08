import {
  AppNotification,
  AppNotificationStack,
} from '@/components/ui/app-notification';
import type { FilmRollPhoto } from '@/components/ui/film-roll';
import { Check, CircleAlert } from 'lucide-react';
import type { MouseEvent } from 'react';
import { type ReactNode } from 'react';
import { Image as CanvasImage, Group, Layer, Rect, Stage } from 'react-konva';
import {
  type ColorPickerMode,
  type NeutralPoint,
} from '../../../../core/src/color-negative';
import { type CropRect, type FrameCrop } from '../../../../core/src/frame-crop';
import {
  orientPoint,
  type PhotoOrientation,
} from '../../../../core/src/photo-orientation';
import { CropOverlay } from './crop-overlay';
import { cropFromPreview, type CropPreviewAnchor } from './crop-preview';
import { EmptyPhotoCanvas } from './empty-workspace';
import { type LoadedPhoto } from './load-photo';
import type { PhotoFeedback } from './negative-workspace';
import { PhotoDropOverlay } from './photo-drop-overlay';
import { PhotoHistogram } from './photo-histogram';
import { PhotoLoadingIndicator } from './photo-loading-indicator';
import type {
  AreaDraft,
  ConversionResult,
  Preview,
  VignetteDraft,
} from './photo-sidebar-types';
import pipetteCursorSvg from './pipette-cursor.svg?raw';
import { type CropSettings } from './use-frame-edits';
import { usePhotoView } from './use-photo-view';
import { type RollThumbnail } from './use-roll-thumbnails';
import { vignetteControls } from './vignette-controls';
import { VignetteGuides, type VignetteControl } from './vignette-guides';
const pipetteCursor = `url("${new URL('./pipette-cursor.svg', import.meta.url).href}") 8 8, crosshair`;
const neutralSampleCursors = [
  'M25 4l2-2v7m-2 0h4',
  'M24 4l2-2h2l1 1v2l-5 3v1h5',
].map((digit) => {
  const svg = pipetteCursorSvg
    .replace('width="32"', 'width="38"')
    .replace('viewBox="0 0 32 32"', 'viewBox="0 0 38 32"')
    .replace(
      '</svg>',
      `<g transform="translate(6 0)"><path d="${digit}" stroke="black" stroke-width="3"/><path d="${digit}" stroke="white"/></g></svg>`,
    );
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 8 8, crosshair`;
});
export function PhotoCanvas({
  host,
  navigation,
  scale,
  sourceDimensions,
  x,
  y,
  fit,
  photo,
  neutralPicker,
  activeColorPicker,
  pickingFilmBase,
  pickPhotoSample,
  compareImage,
  adjustments,
  orientation,
  displayCropTransform,
  cropAngle,
  width,
  cropCenterX,
  height,
  cropCenterY,
  output,
  displaySize,
  photoFeedback,
  detailLoading,
  rawDetailPending,
  loadingLabel,
  onCancelLoading,
  draggingPhoto,
  embeddedLabel,
  size,
  layer,
  draftPreview,
  alphaMatte,
  comparisonRaw,
  displayImage,
  positive,
  comparisonSplit,
  embeddedSideLabel,
  draggingComparison,
  viewport,
  setDraggingComparison,
  updateComparisonSplit,
  setComparisonFile,
  editingArea,
  areaViewKey,
  displayCrop,
  draftArea,
  showPreviousArea,
  previousArea,
  rotateAnalysisArea,
  setAreaDraft,
  sourceCrop,
  editingVignette,
  boundsViewKey,
  displayedVignette,
  setVignetteDraft,
  loading,
  editingCrop,
  showVignetteGuides,
  renderAdjustments,
  documentKey,
  dimensions,
  disabled,
  beginEdit,
  changeVignette,
  cancelEdit,
  commitEdit,
  ratioFor,
  draftAngle,
  rotateCropDraft,
  setCropDraft,
  histogramId,
  histogramVisible,
  scanHistogram,
  previewPositive,
  conversion,
  filmRoll,
  rollThumbnails,
  settingsActions,
}: {
  host: import('react').RefObject<HTMLDivElement | null>;
  navigation: ReturnType<typeof usePhotoView>;
  scale: number;
  sourceDimensions: { width: number; height: number };
  x: number;
  y: number;
  fit: boolean;
  photo: LoadedPhoto | null;
  neutralPicker: { first?: NeutralPoint } | undefined;
  activeColorPicker: ColorPickerMode | null;
  pickingFilmBase: boolean;
  pickPhotoSample: (event: MouseEvent<HTMLDivElement>) => void;
  compareImage: ImageBitmap | HTMLImageElement | undefined;
  adjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
  orientation: PhotoOrientation;
  displayCropTransform: boolean;
  cropAngle: number;
  width: number;
  cropCenterX: number;
  height: number;
  cropCenterY: number;
  output: { width: number; height: number };
  displaySize: { width: number; height: number };
  photoFeedback: PhotoFeedback | undefined;
  detailLoading: LoadedPhoto | null | undefined;
  rawDetailPending: boolean;
  loadingLabel: string | undefined;
  onCancelLoading: (() => void) | undefined;
  draggingPhoto: boolean;
  embeddedLabel: 'Embedded JPG' | 'Embedded Preview';
  size: { width: number; height: number };
  layer: import('react').RefObject<import('konva/lib/Layer').Layer | null>;
  draftPreview:
    | {
        anchor: CropPreviewAnchor;
        sourceCenter: { x: number; y: number };
        viewCenter: { x: number; y: number };
        rect: { x: number; y: number; width: number; height: number };
      }
    | undefined;
  alphaMatte: string;
  comparisonRaw:
    | {
        draft: boolean;
        image: ImageBitmap;
        overviewUrl: string;
        adjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
        sourceDimensions: { width: number; height: number };
        defaultAnalysis: import('../../../../core/src/color-negative').AnalysisLevels;
        scanHistogram?: import('./photo-histogram-data').PhotoHistogram;
        positiveHistogram?: import('./photo-histogram-data').PhotoHistogram;
        tonalInputHistogram?: Uint32Array;
        rawMatch?: import('../../../../core/src/raw-preview-match').RawPreviewMatch;
        embeddedPreviewType?: string;
        resolvedAdjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
        sampleStatus: Extract<
          import('./color-negative.worker').NegativeWorkerResult,
          { image: ImageBitmap }
        >['sampleStatus'];
      }
    | undefined;
  displayImage: ImageBitmap | HTMLImageElement | undefined;
  positive: Preview | undefined;
  comparisonSplit: number;
  embeddedSideLabel: 'JPG' | 'Preview';
  draggingComparison: boolean;
  viewport: { width: number; height: number };
  setDraggingComparison: import('react').Dispatch<
    import('react').SetStateAction<boolean>
  >;
  updateComparisonSplit: (value: number) => void;
  setComparisonFile: import('react').Dispatch<
    import('react').SetStateAction<File | undefined>
  >;
  editingArea: AreaDraft | undefined;
  areaViewKey: string;
  displayCrop: (rect: CropRect) => CropRect;
  draftArea: FrameCrop;
  showPreviousArea: boolean;
  previousArea: FrameCrop;
  rotateAnalysisArea: (angle: number) => void;
  setAreaDraft: import('react').Dispatch<
    import('react').SetStateAction<
      | {
          scope: {
            documentKey: string;
            negativeConversion: boolean;
            loading: boolean;
            source: File | undefined;
            filmBasePoint: NeutralPoint | undefined;
            referenceExponent: number;
            analysisArea: FrameCrop | undefined;
            neutralPoints: readonly [NeutralPoint, NeutralPoint] | undefined;
          };
          original: FrameCrop;
          area?: FrameCrop;
          edited?: boolean;
        }
      | undefined
    >
  >;
  sourceCrop: (rect: CropRect) => CropRect;
  editingVignette: VignetteDraft | undefined;
  boundsViewKey: string;
  displayedVignette: {
    bounds: { rect: CropRect; angle: number };
    amount: number;
    startRadius: number;
    fullStrengthRadius: number;
  };
  setVignetteDraft: import('react').Dispatch<
    import('react').SetStateAction<
      | {
          scope: { documentKey: string; loading: boolean; bounds: FrameCrop };
          bounds: FrameCrop;
        }
      | undefined
    >
  >;
  loading: boolean;
  editingCrop:
    (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null;
  showVignetteGuides: boolean;
  renderAdjustments: import('../../../../core/src/color-negative').NegativeAdjustments;
  documentKey: string;
  dimensions: { width: number; height: number };
  disabled: boolean;
  beginEdit: (label: string) => void;
  changeVignette: (field: VignetteControl, value: number) => void;
  cancelEdit: () => void;
  commitEdit: () => void;
  ratioFor: (settings: CropSettings) => number | undefined;
  draftAngle: number;
  rotateCropDraft: (angle: number) => void;
  setCropDraft: import('react').Dispatch<
    import('react').SetStateAction<
      (CropSettings & { key: string; previewAnchor?: CropPreviewAnchor }) | null
    >
  >;
  histogramId: string;
  histogramVisible: boolean;
  scanHistogram:
    | {
        bins: Uint32Array<ArrayBuffer>[];
        black: Uint32Array<ArrayBuffer>;
        white: Uint32Array<ArrayBuffer>;
        samples: number;
      }
    | undefined;
  previewPositive: Preview | undefined;
  conversion: ConversionResult | undefined;
  filmRoll:
    | ((
        thumbnails: ReadonlyMap<string, RollThumbnail>,
        renderPhotoActions: (item: FilmRollPhoto) => ReactNode,
      ) => ReactNode)
    | undefined;
  rollThumbnails: Map<string, RollThumbnail>;
  settingsActions: (
    placement: 'sidebar' | 'film',
    id: string,
    name: string,
  ) => import('react').JSX.Element;
}) {
  const { pixelRatio } = navigation;
  // Keep the matte inside the image edge so the two rasterized bounds
  // cannot reveal a bright fringe when the image falls between device pixels.
  const matteInset = 1 / (scale * pixelRatio);
  const showMatte =
    photo?.mayHaveTransparency && matteInset * 2 < Math.min(width, height);
  const imageTransform = displayCropTransform
    ? {
        x: output.width / 2,
        y: output.height / 2,
        rotation: -cropAngle,
        offsetX: cropCenterX,
        offsetY: cropCenterY,
      }
    : draftPreview
      ? {
          x: draftPreview.anchor.view.x * width,
          y: draftPreview.anchor.view.y * height,
          rotation: -draftAngle,
          offsetX: draftPreview.anchor.source.x * width,
          offsetY: draftPreview.anchor.source.y * height,
        }
      : undefined;
  const renderSource = (
    source: CanvasImageSource | undefined,
    embedded = false,
  ) => {
    const { width: sourceWidth, height: sourceHeight } = sourceDimensions;
    let crop:
      { x: number; y: number; width: number; height: number } | undefined;
    if (
      embedded &&
      (source instanceof ImageBitmap || source instanceof HTMLImageElement)
    ) {
      const imageWidth =
        source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const imageHeight =
        source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height;
      const aspect = sourceWidth / sourceHeight;
      const cropWidth = Math.min(imageWidth, imageHeight * aspect);
      const cropHeight = Math.min(imageHeight, imageWidth / aspect);
      crop = {
        x: (imageWidth - cropWidth) / 2,
        y: (imageHeight - cropHeight) / 2,
        width: cropWidth,
        height: cropHeight,
      };
    }
    return (
      <Group
        x={width / 2}
        y={height / 2}
        scaleX={orientation.mirrored ? -1 : 1}
      >
        <Group rotation={orientation.quarterTurns * 90}>
          <CanvasImage
            image={source}
            x={-sourceWidth / 2}
            y={-sourceHeight / 2}
            width={sourceWidth}
            height={sourceHeight}
            crop={crop}
          />
        </Group>
      </Group>
    );
  };
  const displayScale = scale;
  const displayX = x;
  const displayY = y;
  const comparisonWidth = displaySize.width * displayScale;
  const comparisonX = displayX + (comparisonWidth * comparisonSplit) / 100;
  const comparisonTop = Math.max(0, displayY);
  const comparisonBottom = Math.min(
    viewport.height,
    displayY + displaySize.height * displayScale,
  );
  const comparisonLabelTop = comparisonTop + 16;
  const comparisonLabels = (
    [
      [embeddedSideLabel, displayX, comparisonX],
      ['RAW', comparisonX, displayX + comparisonWidth],
    ] as const
  ).map(([label, start, end]) => {
    const left = Math.max(0, start);
    return { label, left, width: Math.min(viewport.width, end) - left };
  });

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-workspace-base">
      <div
        ref={host}
        data-photo-canvas
        data-view-pan-intent={!!navigation.cursor}
        data-view-scale={scale}
        data-view-x={x}
        data-view-y={y}
        data-view-mode={fit ? 'fit' : 'manual'}
        tabIndex={photo ? 0 : undefined}
        aria-label="Photo viewport"
        style={{
          cursor:
            navigation.cursor ??
            (neutralPicker
              ? neutralSampleCursors[neutralPicker.first ? 1 : 0]
              : activeColorPicker || pickingFilmBase
                ? pipetteCursor
                : undefined),
        }}
        onClick={pickPhotoSample}
        className={`relative flex min-h-[40vh] min-w-0 flex-1 flex-col overflow-hidden outline-none md:min-h-0 ${compareImage ? 'select-none' : ''}`}
      >
        {(neutralPicker
          ? neutralPicker.first
            ? [neutralPicker.first]
            : adjustments.neutralPoints
          : [
              pickingFilmBase
                ? adjustments.filmBasePoint
                : activeColorPicker
                  ? adjustments.colorSample?.mode === activeColorPicker
                    ? adjustments.colorSample?.point
                    : undefined
                  : undefined,
            ]
        )?.map((point, index) => {
          if (!point) return null;
          const oriented = orientPoint(point, orientation);
          let u = oriented.x;
          let v = oriented.y;
          if (displayCropTransform) {
            const radians = (cropAngle * Math.PI) / 180;
            const dx = u * width - cropCenterX;
            const dy = v * height - cropCenterY;
            u =
              0.5 +
              (dx * Math.cos(radians) + dy * Math.sin(radians)) / output.width;
            v =
              0.5 +
              (-dx * Math.sin(radians) + dy * Math.cos(radians)) /
                output.height;
          }
          if (!pickingFilmBase && (u < 0 || u >= 1 || v < 0 || v >= 1))
            return null;
          return (
            <span
              key={index}
              aria-hidden="true"
              className="pointer-events-none absolute z-10 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-sample-marker-base ring-1 ring-sample-marker-ring"
              style={{
                left: displayX + u * displaySize.width * displayScale,
                top: displayY + v * displaySize.height * displayScale,
              }}
            >
              {neutralPicker && (
                <span className="absolute -top-2.5 left-2.5 text-xs leading-none font-semibold text-white [text-shadow:0_0_2px_black,0_1px_2px_black]">
                  {index + 1}
                </span>
              )}
            </span>
          );
        })}
        {photoFeedback && (
          <div
            key={photoFeedback.revision}
            className="photo-settings-feedback"
            data-tone={photoFeedback.tone}
            role={photoFeedback.tone === 'error' ? 'alert' : 'status'}
          >
            <div className="settings-feedback-toast flex items-center gap-3 text-2xl font-medium">
              {photoFeedback.tone === 'error' ? (
                <CircleAlert className="size-6 shrink-0" aria-hidden="true" />
              ) : (
                <Check className="size-6 shrink-0" aria-hidden="true" />
              )}
              <span>{photoFeedback.message}</span>
            </div>
          </div>
        )}
        {photo ? (
          <>
            {(detailLoading === photo || rawDetailPending) && (
              <div
                role="status"
                className="pointer-events-none absolute bottom-3 right-3 z-20 w-40 rounded-md bg-panel-base px-3 py-2 text-xs text-content-primary"
              >
                <p>Loading RAW detail…</p>
                <div
                  aria-hidden="true"
                  className="mt-1.5 h-1 overflow-hidden rounded-full bg-input-base"
                >
                  <div className="h-full w-1/3 rounded-full bg-accent-color motion-safe:animate-[raw-detail-progress_1.2s_ease-in-out_infinite_alternate]" />
                </div>
              </div>
            )}
            {loadingLabel && (
              <PhotoLoadingIndicator
                label={loadingLabel}
                onCancel={onCancelLoading}
              />
            )}
            {draggingPhoto && <PhotoDropOverlay />}
            <div
              role="img"
              aria-label={
                compareImage
                  ? `${embeddedLabel} on the left and RAW on the right: ${photo.document.photo.name}`
                  : `Photo preview: ${photo.document.photo.name}`
              }
            >
              <Stage width={size.width} height={size.height}>
                <Layer ref={layer} listening={false}>
                  <Group
                    x={displayX}
                    y={displayY}
                    scaleX={displayScale}
                    scaleY={displayScale}
                    clipWidth={
                      pickingFilmBase || draftPreview
                        ? undefined
                        : displaySize.width
                    }
                    clipHeight={
                      pickingFilmBase || draftPreview
                        ? undefined
                        : displaySize.height
                    }
                  >
                    {displayCropTransform && (
                      <Rect
                        width={output.width}
                        height={output.height}
                        fill="black"
                      />
                    )}
                    {draftPreview && (
                      <Rect
                        x={draftPreview.rect.x * width}
                        y={draftPreview.rect.y * height}
                        width={draftPreview.rect.width * width}
                        height={draftPreview.rect.height * height}
                        fill="black"
                      />
                    )}
                    <Group {...imageTransform}>
                      {showMatte && (
                        <Rect
                          x={matteInset}
                          y={matteInset}
                          width={width - matteInset * 2}
                          height={height - matteInset * 2}
                          fill={alphaMatte}
                        />
                      )}
                      {renderSource(
                        compareImage ? comparisonRaw?.image : displayImage,
                        !compareImage && !positive && !!photo.embeddedPreview,
                      )}
                    </Group>
                    {compareImage && (
                      <>
                        <Group
                          clipWidth={
                            (displaySize.width * comparisonSplit) / 100
                          }
                          clipHeight={displaySize.height}
                        >
                          {displayCropTransform && (
                            <Rect
                              width={output.width}
                              height={output.height}
                              fill="black"
                            />
                          )}
                          <Group {...imageTransform}>
                            {renderSource(compareImage, true)}
                          </Group>
                        </Group>
                      </>
                    )}
                  </Group>
                </Layer>
              </Stage>
            </div>
            {compareImage &&
              comparisonLabelTop + 32 <= comparisonBottom &&
              comparisonLabels.map(
                ({ label, left, width }) =>
                  width >= 88 && (
                    <div
                      key={label}
                      aria-hidden="true"
                      className={`pointer-events-none absolute z-10 flex px-4 ${label === 'RAW' ? 'justify-end' : ''}`}
                      style={{ left, top: comparisonLabelTop, width }}
                    >
                      <span className="settings-feedback-toast text-2xl font-medium">
                        {label}
                      </span>
                    </div>
                  ),
              )}
            {compareImage && comparisonBottom > comparisonTop && (
              <div
                role="slider"
                tabIndex={0}
                aria-label={`${embeddedLabel} comparison split`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={comparisonSplit}
                aria-valuetext={`${comparisonSplit}% ${embeddedSideLabel}`}
                data-dragging={draggingComparison}
                className="group absolute z-10 flex w-6 -translate-x-1/2 touch-none cursor-ew-resize items-center justify-center outline-none"
                style={{
                  left: Math.max(1, Math.min(viewport.width - 1, comparisonX)),
                  top: comparisonTop,
                  height: comparisonBottom - comparisonTop,
                  visibility:
                    !draggingComparison &&
                    (comparisonX < 0 || comparisonX > viewport.width)
                      ? 'hidden'
                      : undefined,
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0 || !event.isPrimary) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDraggingComparison(true);
                }}
                onPointerMove={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId))
                    return;
                  const bounds = host.current?.getBoundingClientRect();
                  if (bounds && comparisonWidth > 0) {
                    updateComparisonSplit(
                      ((event.clientX - bounds.left - displayX) /
                        comparisonWidth) *
                        100,
                    );
                  }
                }}
                onLostPointerCapture={() => setDraggingComparison(false)}
                onKeyDown={(event) => {
                  const values: Record<string, number> = {
                    ArrowLeft: comparisonSplit - 1,
                    ArrowDown: comparisonSplit - 1,
                    ArrowRight: comparisonSplit + 1,
                    ArrowUp: comparisonSplit + 1,
                    Home: 0,
                    End: 100,
                  };
                  const value = values[event.key];
                  if (typeof value !== 'number') return;
                  event.preventDefault();
                  event.stopPropagation();
                  updateComparisonSplit(value);
                }}
              >
                <div className="pointer-events-none absolute inset-y-0 w-px bg-content-primary opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[dragging=true]:opacity-100" />
                <div className="pointer-events-none relative size-4 rounded-full border border-content-primary bg-panel-base opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[dragging=true]:opacity-100" />
              </div>
            )}
            {compareImage && (
              <AppNotificationStack>
                <AppNotification
                  action={{
                    label: 'Close comparison',
                    onClick: () => setComparisonFile(undefined),
                  }}
                >
                  RAW Decoder vs. {embeddedLabel} (Preview Only)
                </AppNotification>
              </AppNotificationStack>
            )}
            {editingArea && (
              <CropOverlay
                key={areaViewKey}
                label="Analysis area selection"
                overscan={0}
                rect={displayCrop(draftArea.rect)}
                referenceArea={
                  showPreviousArea
                    ? {
                        rect: displayCrop(previousArea.rect),
                        angle:
                          previousArea.angle * (orientation.mirrored ? -1 : 1),
                      }
                    : undefined
                }
                angle={draftArea.angle * (orientation.mirrored ? -1 : 1)}
                onRotate={rotateAnalysisArea}
                width={width * scale}
                height={height * scale}
                x={x}
                y={y}
                onChange={(rect) => {
                  setAreaDraft({
                    ...editingArea,
                    edited: true,
                    area: {
                      ...draftArea,
                      rect: sourceCrop(rect),
                    },
                  });
                }}
              />
            )}
            {editingVignette && (
              <CropOverlay
                key={boundsViewKey}
                label="Exposed frame bounds"
                rect={displayedVignette.bounds.rect}
                angle={displayedVignette.bounds.angle}
                maskBounds={{ x: -x, y: -y, ...size }}
                width={width * scale}
                height={height * scale}
                x={x}
                y={y}
                onRotate={(angle) =>
                  setVignetteDraft({
                    ...editingVignette,
                    bounds: {
                      ...editingVignette.bounds,
                      angle: angle * (orientation.mirrored ? -1 : 1),
                    },
                  })
                }
                onChange={(rect) =>
                  setVignetteDraft({
                    ...editingVignette,
                    bounds: {
                      ...editingVignette.bounds,
                      rect: sourceCrop(rect),
                    },
                  })
                }
              />
            )}
            {!loading &&
              !editingArea &&
              !editingCrop &&
              !pickingFilmBase &&
              !activeColorPicker &&
              !neutralPicker &&
              (editingVignette ||
                (showVignetteGuides && renderAdjustments.vignette)) && (
                <VignetteGuides
                  key={documentKey}
                  correction={displayedVignette}
                  scan={dimensions}
                  image={displaySize}
                  viewport={size}
                  view={{ x, y, scale }}
                  crop={imageTransform}
                  editing={!!editingVignette}
                  interaction={
                    editingVignette || disabled
                      ? undefined
                      : {
                          begin: (field) =>
                            beginEdit(
                              vignetteControls.find(
                                ([control]) => control === field,
                              )![1],
                            ),
                          change: changeVignette,
                          finish: (cancel) =>
                            cancel ? cancelEdit() : commitEdit(),
                        }
                  }
                />
              )}
            {editingCrop && draftPreview && (
              <CropOverlay
                key={documentKey}
                fixedFrame
                showThirds
                maskBounds={{
                  x: -x,
                  y: -y,
                  width: size.width,
                  height: size.height,
                }}
                rect={draftPreview.rect}
                ratio={ratioFor(editingCrop)}
                angle={draftAngle}
                onRotate={rotateCropDraft}
                width={width * scale}
                height={height * scale}
                x={x}
                y={y}
                onChange={(rect) =>
                  setCropDraft({
                    ...editingCrop,
                    previewAnchor: draftPreview.anchor,
                    rect: sourceCrop(
                      cropFromPreview(
                        rect,
                        -draftAngle,
                        dimensions,
                        draftPreview.anchor,
                      ),
                    ),
                  })
                }
              />
            )}
          </>
        ) : (
          <EmptyPhotoCanvas
            {...{ loadingLabel, onCancelLoading, draggingPhoto }}
          />
        )}
      </div>
      <div
        id={histogramId}
        hidden={!histogramVisible || !photo}
        className="pointer-events-none absolute top-3 left-3 z-10 w-64 max-w-[calc(100%-1.5rem)]"
      >
        <PhotoHistogram
          scan={scanHistogram}
          positive={previewPositive?.positiveHistogram}
          hasPhoto={!!photo}
          inverted={true}
          scanEdits={!!renderAdjustments.bypassInversion}
          error={
            conversion && 'error' in conversion ? conversion.error : undefined
          }
        />
      </div>
      {filmRoll?.(rollThumbnails, (item) =>
        settingsActions('film', item.id, item.name),
      )}
    </div>
  );
}
