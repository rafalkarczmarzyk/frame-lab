import {
  prepareRollFrame,
  resolveRollPhotoEdits,
  type RollConversion,
} from '../../../../core/src/roll-development';
import { preparePhotoFrame } from '../../../../core/src/prepare-photo-frame';
import {
  matchRawEmbeddedPreview,
  type RawEmbeddedPreview,
} from './raw-embedded-preview';
import { embedRasterXmp } from '../../lib/embed-raster-xmp';
import { analogXmp, type AnalogMetadata } from './analog-export-metadata';
import {
  orientedCropGeometry,
  type FrameCrop,
} from '../../../../core/src/frame-crop';
import {
  adjustmentAnalysis,
  analysisLevels,
  renderColorNegative,
  renderColorNegative16,
  hasPhotoSamples,
  resolvePhotoSamples,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { readLinearPpm, readRaster } from './read-negative-source';
import { encodeTiff16, type TiffCompression } from './export-tiff';

type Format = 'tiff' | 'png' | 'jpg';
type Input = {
  file?: File;
  linearPpm?: ArrayBuffer;
  previewPpm?: ArrayBuffer;
  embeddedReference?: RawEmbeddedPreview;
  format: Format;
  quality: number;
  compression: TiffCompression;
  adjustments: NegativeAdjustments;
  roll?: RollConversion;
  preview?: number;
  orientation: PhotoOrientation;
  crop?: FrameCrop;
  metadata?: AnalogMetadata;
};

function orientRgb16(
  sourceRgb: Uint16Array,
  width: number,
  height: number,
  orientation: PhotoOrientation,
) {
  const quarterTurns = ((orientation.quarterTurns % 4) + 4) % 4;
  if (!quarterTurns && !orientation.mirrored)
    return { rgb: sourceRgb, width, height };
  const outWidth = quarterTurns % 2 ? height : width;
  const outHeight = quarterTurns % 2 ? width : height;
  const rgb = new Uint16Array(outWidth * outHeight * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let targetX = x;
      let targetY = y;
      if (quarterTurns === 1) {
        targetX = height - 1 - y;
        targetY = x;
      } else if (quarterTurns === 2) {
        targetX = width - 1 - x;
        targetY = height - 1 - y;
      } else if (quarterTurns === 3) {
        targetX = y;
        targetY = width - 1 - x;
      }
      if (orientation.mirrored) targetX = outWidth - 1 - targetX;
      const source = (y * width + x) * 3;
      const target = (targetY * outWidth + targetX) * 3;
      rgb[target] = sourceRgb[source] ?? 0;
      rgb[target + 1] = sourceRgb[source + 1] ?? 0;
      rgb[target + 2] = sourceRgb[source + 2] ?? 0;
    }
  }
  return { rgb, width: outWidth, height: outHeight };
}

function exportGeometry(
  width: number,
  height: number,
  orientation: PhotoOrientation,
  crop?: FrameCrop,
) {
  const geometry = orientedCropGeometry({ width, height }, orientation, crop);
  const angle = (geometry.angle * Math.PI) / 180;
  const outputWidth = Math.max(1, Math.round(geometry.width));
  const outputHeight = Math.max(1, Math.round(geometry.height));
  return {
    width: outputWidth,
    height: outputHeight,
    angle,
    centerX: angle
      ? geometry.centerX
      : Math.round(geometry.left) + outputWidth / 2,
    centerY: angle
      ? geometry.centerY
      : Math.round(geometry.top) + outputHeight / 2,
    size: geometry.size,
  };
}

function cropRgb16(
  source: ReturnType<typeof orientRgb16>,
  geometry: ReturnType<typeof exportGeometry>,
) {
  const { width, height, angle, centerX, centerY } = geometry;
  if (
    !angle &&
    width === source.width &&
    height === source.height &&
    centerX === width / 2 &&
    centerY === height / 2
  )
    return source.rgb;
  const output = new Uint16Array(width * height * 3);
  if (!angle) {
    const left = centerX - width / 2;
    const top = centerY - height / 2;
    const startX = Math.max(0, left);
    const endX = Math.min(source.width, left + width);
    if (startX >= endX) return output;
    for (
      let y = Math.max(0, top);
      y < Math.min(source.height, top + height);
      y++
    ) {
      const row = y * source.width;
      const target = ((y - top) * width + startX - left) * 3;
      output.set(
        source.rgb.subarray((row + startX) * 3, (row + endX) * 3),
        target,
      );
    }
    return output;
  }

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - height / 2;
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - width / 2;
      const sx = centerX + dx * cos - dy * sin - 0.5;
      const sy = centerY + dx * sin + dy * cos - 0.5;
      if (
        sx < -0.5 ||
        sy < -0.5 ||
        sx >= source.width - 0.5 ||
        sy >= source.height - 0.5
      )
        continue;
      const px = Math.max(0, sx);
      const py = Math.max(0, sy);
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const x1 = Math.min(x0 + 1, source.width - 1);
      const y1 = Math.min(y0 + 1, source.height - 1);
      const fx = px - x0;
      const fy = py - y0;
      const a = (y0 * source.width + x0) * 3;
      const b = (y0 * source.width + x1) * 3;
      const c = (y1 * source.width + x0) * 3;
      const d = (y1 * source.width + x1) * 3;
      const target = (y * width + x) * 3;
      for (let channel = 0; channel < 3; channel++) {
        const top =
          source.rgb[a + channel]! * (1 - fx) + source.rgb[b + channel]! * fx;
        const bottom =
          source.rgb[c + channel]! * (1 - fx) + source.rgb[d + channel]! * fx;
        output[target + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return output;
}

function compositeWhiteRgb16(rgb: Uint16Array, alpha?: Uint8Array) {
  if (!alpha) return;
  for (let pixel = 0, index = 0; pixel < alpha.length; pixel++, index += 3) {
    const opacity = alpha[pixel]! / 255;
    if (opacity === 1) continue;
    const white = 65_535 * (1 - opacity);
    rgb[index] = Math.round(rgb[index]! * opacity + white);
    rgb[index + 1] = Math.round(rgb[index + 1]! * opacity + white);
    rgb[index + 2] = Math.round(rgb[index + 2]! * opacity + white);
  }
}

async function prepareLegacyExport(
  input: Input,
  source:
    Awaited<ReturnType<typeof readRaster>> | ReturnType<typeof readLinearPpm>,
) {
  let adjustments = input.adjustments;
  const raw = input.linearPpm !== undefined;
  const preview = input.previewPpm
    ? readLinearPpm(input.previewPpm)
    : undefined;
  const rawMatch =
    input.embeddedReference && preview
      ? await matchRawEmbeddedPreview(preview, input.embeddedReference)
      : undefined;
  input.previewPpm = undefined;
  const rawDecoder = raw
    ? { settings: adjustments.rawDecoder, match: rawMatch }
    : undefined;
  const negative = !adjustments.bypassInversion;

  let reference = adjustmentAnalysis(adjustments);
  const samples = hasPhotoSamples(adjustments);
  if (samples || (!adjustments.bypassInversion && !reference)) {
    const calibrationSource =
      preview ?? (input.file ? await readRaster(input.file) : undefined);
    if (!calibrationSource)
      throw Error('The preview calibration source is missing.');
    let workingFrame = preparePhotoFrame(calibrationSource, {
      raw: rawDecoder,
      negative,
      base: adjustments.filmBase,
      reference,
    });
    if (samples) {
      const resolved = resolvePhotoSamples(workingFrame, adjustments);
      adjustments = resolved.adjustments;
      workingFrame = resolved.frame;
    }
    reference = analysisLevels(workingFrame);
  }
  const frame = preparePhotoFrame(source, {
    raw: rawDecoder,
    negative,
    base: input.adjustments.filmBase,
    reference,
  });
  return { frame, adjustments };
}

async function render(input: Input) {
  const source = input.linearPpm
    ? readLinearPpm(input.linearPpm)
    : input.file
      ? await readRaster(input.file, !input.preview)
      : undefined;
  if (!source) throw Error('The photo source is missing.');
  const prepared = input.roll
    ? prepareRollFrame(
        { ...source, ...input.roll.scan },
        input.roll.profile,
        input.roll.calibration,
        (input.roll.exposureOffset ?? 0) +
          (input.adjustments.scanExposureOffset ?? 0),
        input.roll.brightness,
      )
    : undefined;
  if (prepared && !prepared.frame)
    throw Error('This scan needs a compatible film calibration.');
  const rollEdits = prepared?.frame
    ? resolveRollPhotoEdits(prepared.frame, input.adjustments)
    : undefined;
  const legacy = prepared
    ? undefined
    : await prepareLegacyExport(input, source);
  input.linearPpm = undefined;
  const step = input.preview
    ? Math.max(
        1,
        Math.ceil(Math.max(source.width, source.height) / input.preview),
      )
    : 1;
  const rasterSize = {
    width: Math.ceil(source.width / step),
    height: Math.ceil(source.height / step),
  };
  const geometry = exportGeometry(
    rasterSize.width,
    rasterSize.height,
    input.orientation,
    input.crop,
  );
  const { width, height, angle, centerX, centerY, size } = geometry;
  if (input.format === 'tiff') {
    const { rgb } = rollEdits
      ? renderColorNegative16(rollEdits.frame, rollEdits.adjustments)
      : renderColorNegative16(legacy!.frame, legacy!.adjustments);
    compositeWhiteRgb16(rgb, source.alpha);
    const oriented = orientRgb16(
      rgb,
      source.width,
      source.height,
      input.orientation,
    );
    return encodeTiff16(
      cropRgb16(oriented, geometry),
      width,
      height,
      input.compression,
      input.metadata,
    );
  }
  const { rgba } = rollEdits
    ? renderColorNegative(rollEdits.frame, rollEdits.adjustments, step)
    : renderColorNegative(legacy!.frame, legacy!.adjustments, step);
  const sourceCanvas = new OffscreenCanvas(rasterSize.width, rasterSize.height);
  const sourceContext = sourceCanvas.getContext('2d');
  if (!sourceContext) throw Error('Could not prepare the exported image.');
  sourceContext.putImageData(
    new ImageData(rgba, rasterSize.width, rasterSize.height),
    0,
    0,
  );
  const quarterTurns = ((input.orientation.quarterTurns % 4) + 4) % 4;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw Error('Could not orient the exported image.');
  const hasPadding =
    angle !== 0 ||
    centerX - width / 2 < 0 ||
    centerY - height / 2 < 0 ||
    centerX + width / 2 > size.width ||
    centerY + height / 2 > size.height;
  if (input.format === 'jpg' && hasPadding) {
    context.fillStyle = 'black';
    context.fillRect(0, 0, width, height);
  }
  context.translate(width / 2, height / 2);
  context.rotate(-angle);
  context.translate(size.width / 2 - centerX, size.height / 2 - centerY);
  context.scale(input.orientation.mirrored ? -1 : 1, 1);
  context.rotate((quarterTurns * Math.PI) / 2);
  const left = -rasterSize.width / 2;
  const top = -rasterSize.height / 2;
  if (input.format === 'jpg' && source.alpha) {
    context.fillStyle = 'white';
    context.fillRect(left, top, rasterSize.width, rasterSize.height);
  } else if (input.format === 'png' && hasPadding) {
    // Fill only the area outside the transformed scan so PNG keeps source alpha.
    const outside = new Path2D();
    outside.rect(0, 0, width, height);
    const imageBounds = new Path2D();
    imageBounds.rect(left, top, rasterSize.width, rasterSize.height);
    outside.addPath(imageBounds, context.getTransform());
    context.save();
    context.resetTransform();
    context.fillStyle = 'black';
    context.fill(outside, 'evenodd');
    context.restore();
  }
  context.drawImage(sourceCanvas, left, top);
  sourceCanvas.width = sourceCanvas.height = 0;
  const mimeType = input.format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await canvas.convertToBlob({
    type: mimeType,
    ...(input.format === 'jpg' ? { quality: input.quality } : {}),
  });
  if (blob.type !== mimeType)
    throw Error('The browser could not encode this format.');
  return embedRasterXmp(blob, analogXmp(input.metadata));
}

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    const blob = await render(data);
    self.postMessage({ blob } satisfies { blob: Blob });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Could not render photo.',
    } satisfies { error: string });
  }
};
