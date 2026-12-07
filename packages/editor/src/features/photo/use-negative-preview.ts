import { isRawSource } from './load-photo';
import { useMemo, useState } from 'react';
import {
  hasPhotoSamples,
  type NegativeAdjustments,
} from '../../../../core/src/color-negative';
import type { LoadedPhoto } from './load-photo';
import { useColorNegative } from './use-color-negative';

export function useNegativePreview(
  photo: LoadedPhoto | null,
  frames: readonly { file: File }[],
  adjustments: NegativeAdjustments,
) {
  const liveFiles = useMemo(
    () => new Set(frames.map(({ file }) => file)),
    [frames],
  );
  const rawFile =
    photo?.sourceFile && isRawSource(photo.sourceFile)
      ? photo.sourceFile
      : undefined;
  const { result: conversion, scanHistogram } = useColorNegative(
    photo?.sourceFile,
    adjustments,
    {
      liveFiles,
      histogramMode: 'both',
    },
  );
  const previewPositive =
    conversion && 'image' in conversion ? conversion : undefined;
  const automaticAnalysis = previewPositive?.defaultAnalysis;
  const rawMatch = previewPositive?.rawMatch;
  const samples = hasPhotoSamples(adjustments);
  const resolvedSamples =
    samples && previewPositive?.adjustments === adjustments
      ? previewPositive.resolvedAdjustments
      : undefined;
  const fullAdjustments = useMemo(
    () => ({
      ...(resolvedSamples ?? adjustments),
      automaticAnalysis,
      rawMatch,
    }),
    [adjustments, automaticAnalysis, rawMatch, resolvedSamples],
  );
  const [detailFile, setDetailFile] = useState<File>();
  const needsRawDetail = !!rawFile && detailFile === rawFile;
  const { result: fullResult } = useColorNegative(
    needsRawDetail && automaticAnalysis ? rawFile : undefined,
    fullAdjustments,
    { fullResolution: true },
  );
  const fullPositive =
    fullResult && 'image' in fullResult ? fullResult : undefined;
  const fullWidth = fullPositive?.image.width;
  const fullHeight = fullPositive?.image.height;
  const fullDimensions = useMemo(
    () =>
      fullWidth && fullHeight
        ? { width: fullWidth, height: fullHeight }
        : undefined,
    [fullWidth, fullHeight],
  );
  // Show a fresh draft while the full-resolution RAW render catches up.
  const hasCurrentCalibration = (rendered: NegativeAdjustments) =>
    rendered.filmBase === adjustments.filmBase &&
    rendered.filmBasePoint === adjustments.filmBasePoint &&
    rendered.analysisArea === adjustments.analysisArea &&
    rendered.neutralPoints === adjustments.neutralPoints &&
    rendered.colorSample === adjustments.colorSample &&
    rendered.areaAnalysis === adjustments.areaAnalysis &&
    rendered.neutralAnalysis === adjustments.neutralAnalysis &&
    rendered.tonalAnalysis === adjustments.tonalAnalysis &&
    rendered.blackPoint === adjustments.blackPoint &&
    rendered.whitePoint === adjustments.whitePoint &&
    rendered.midtoneGamma === adjustments.midtoneGamma &&
    rendered.vignette === adjustments.vignette &&
    rendered.bypassInversion === adjustments.bypassInversion &&
    rendered.rawDecoder === adjustments.rawDecoder;
  const previewHasCurrentBase =
    previewPositive && hasCurrentCalibration(previewPositive.adjustments);
  const fullHasCurrentBase =
    fullPositive && hasCurrentCalibration(fullPositive.adjustments);
  const fullIsCurrent =
    (!samples || resolvedSamples) &&
    fullPositive?.adjustments === fullAdjustments &&
    previewPositive?.adjustments.filmBase === adjustments.filmBase;
  const positive = fullIsCurrent
    ? fullPositive
    : samples ||
        previewPositive?.adjustments === adjustments ||
        (previewHasCurrentBase && !fullHasCurrentBase)
      ? (previewPositive ?? fullPositive)
      : (fullPositive ?? previewPositive);
  const rawDetailPending = needsRawDetail && !!conversion && !fullResult;
  return {
    rawFile,
    conversion,
    fullResult,
    fullPositive,
    fullDimensions,
    previewPositive,
    positive,
    rawDetailPending,
    scanHistogram,
    detailFile,
    setDetailFile,
  };
}
