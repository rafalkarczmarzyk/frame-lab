import { isRawSource } from './load-photo';
import { useMemo, useState } from 'react';
import type { NegativeAdjustments } from '../../../../core/src/color-negative';
import type { LoadedPhoto } from './load-photo';
import { useColorNegative } from './use-color-negative';

export function useNegativePreview(
  photo: LoadedPhoto | null,
  frames: readonly { file: File }[],
  invert: boolean,
  adjustments: NegativeAdjustments,
  histogramVisible: boolean,
) {
  const liveFiles = useMemo(
    () => new Set(frames.map(({ file }) => file)),
    [frames],
  );
  const rawFile =
    photo?.sourceFile && isRawSource(photo.sourceFile)
      ? photo.sourceFile
      : undefined;
  const {
    result: conversion,
    requestFilmBase,
    requestNeutralCalibration,
    requestAreaAnalysis,
    scanHistogram,
  } = useColorNegative(
    invert || histogramVisible ? photo?.sourceFile : undefined,
    adjustments,
    {
      liveFiles,
      raster: rawFile ? undefined : photo?.image,
      histogramMode: invert ? 'both' : 'scan',
    },
  );
  const [detailFile, setDetailFile] = useState<File>();
  const needsRawDetail = !!rawFile && detailFile === rawFile;
  const { result: fullResult, requestFilmBase: requestFullFilmBase } =
    useColorNegative(
      invert && needsRawDetail && conversion ? rawFile : undefined,
      adjustments,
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
  const previewPositive =
    conversion && 'image' in conversion ? conversion : undefined;
  // Show a fresh draft while the full-resolution RAW render catches up.
  const hasCurrentCalibration = (rendered: NegativeAdjustments) =>
    rendered.filmBase === adjustments.filmBase &&
    rendered.areaAnalysis === adjustments.areaAnalysis &&
    rendered.neutralAnalysis === adjustments.neutralAnalysis &&
    rendered.tonalAnalysis === adjustments.tonalAnalysis &&
    rendered.blackPoint === adjustments.blackPoint &&
    rendered.whitePoint === adjustments.whitePoint &&
    rendered.midtoneGamma === adjustments.midtoneGamma &&
    rendered.vignette === adjustments.vignette &&
    rendered.bypassInversion === adjustments.bypassInversion;
  const previewHasCurrentBase =
    previewPositive && hasCurrentCalibration(previewPositive.adjustments);
  const fullHasCurrentBase =
    fullPositive && hasCurrentCalibration(fullPositive.adjustments);
  const positive =
    fullPositive?.adjustments === adjustments
      ? fullPositive
      : previewPositive?.adjustments === adjustments ||
          (previewHasCurrentBase && !fullHasCurrentBase)
        ? previewPositive
        : (fullPositive ?? previewPositive);
  const rawDetailPending =
    invert && needsRawDetail && !!conversion && !fullResult;
  return {
    rawFile,
    conversion,
    fullResult,
    fullPositive,
    fullDimensions,
    previewPositive,
    positive,
    rawDetailPending,
    requestFilmBase,
    requestNeutralCalibration,
    requestAreaAnalysis,
    requestFullFilmBase,
    scanHistogram,
    detailFile,
    setDetailFile,
  };
}
