import { useEffect, useMemo, useState } from 'react';
import {
  defaultNegativeAdjustments,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import { defaultRawDecoder } from '../../../../core/src/raw-preview-match';
import { type LoadedPhoto } from './load-photo';
import type { Preview } from './photo-sidebar-types';
import { readRawEmbeddedPreview } from './raw-embedded-preview';
import { useColorNegative } from './use-color-negative';
export function useRawComparison({
  photo,
  previewPositive,
  rawFile,
  adjustments,
}: {
  photo: LoadedPhoto | null;
  previewPositive: Preview | undefined;
  rawFile: File | undefined;
  adjustments: NegativeAdjustments;
}) {
  const embeddedPreviewType =
    photo?.embeddedPreviewType ?? previewPositive?.embeddedPreviewType;
  const embeddedIsJpeg = embeddedPreviewType === 'image/jpeg';
  const embeddedLabel: 'Embedded JPG' | 'Embedded Preview' = embeddedIsJpeg
    ? 'Embedded JPG'
    : 'Embedded Preview';
  const embeddedSideLabel: 'JPG' | 'Preview' = embeddedIsJpeg
    ? 'JPG'
    : 'Preview';
  const [comparisonFile, setComparisonFile] = useState<File>();
  const [comparisonSplit, setComparisonSplit] = useState(50);
  const [draggingComparison, setDraggingComparison] = useState(false);
  const [comparisonBitmap, setComparisonBitmap] = useState<{
    file: File;
    image: ImageBitmap;
  }>();
  const compareRequested =
    !!rawFile && comparisonFile === rawFile && !!embeddedPreviewType;
  const embeddedImage = photo?.embeddedPreview
    ? photo.image
    : comparisonBitmap?.file === rawFile
      ? comparisonBitmap?.image
      : undefined;
  useEffect(() => {
    if (!compareRequested || !rawFile || photo?.embeddedPreview) return;
    let active = true;
    let bitmap: ImageBitmap | undefined;
    void readRawEmbeddedPreview(rawFile)
      .then(async (reference) => {
        if (!active) return;
        if (!reference) throw Error('The embedded preview is unavailable.');
        bitmap = await createImageBitmap(reference.image);
        if (active) setComparisonBitmap({ file: rawFile, image: bitmap });
        else bitmap.close();
      })
      .catch(() => {
        if (active) setComparisonFile(undefined);
      });
    return () => {
      active = false;
      bitmap?.close();
      setComparisonBitmap(undefined);
    };
  }, [compareRequested, rawFile, photo?.embeddedPreview]);
  const rawDecoder = adjustments.rawDecoder ?? defaultRawDecoder;
  const comparisonAdjustments = useMemo(
    () => ({
      ...defaultNegativeAdjustments,
      bypassInversion: true,
      rawDecoder,
    }),
    [rawDecoder],
  );
  const { result: comparisonResult } = useColorNegative(
    compareRequested ? rawFile : undefined,
    comparisonAdjustments,
  );
  const comparisonRaw =
    comparisonResult && 'image' in comparisonResult
      ? comparisonResult
      : undefined;
  const decoderPreview = compareRequested ? comparisonRaw : previewPositive;
  const updateComparisonSplit = (value: number) =>
    setComparisonSplit(Math.max(0, Math.min(100, Math.round(value))));
  const setComparisonEnabled = (checked: boolean) => {
    if (checked) {
      setComparisonSplit(50);
      setDraggingComparison(false);
    }
    setComparisonFile(checked ? rawFile : undefined);
  };
  const closeComparison = () => setComparisonFile(undefined);

  return {
    embeddedPreviewType,
    embeddedIsJpeg,
    embeddedLabel,
    embeddedSideLabel,
    comparisonSplit,
    draggingComparison,
    setDraggingComparison,
    compareRequested,
    embeddedImage,
    rawDecoder,
    comparisonResult,
    comparisonRaw,
    decoderPreview,
    updateComparisonSplit,
    setComparisonEnabled,
    closeComparison,
  };
}
