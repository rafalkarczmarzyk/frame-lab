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
    photo?.sourceFile && /\.cr3$/iu.test(photo.sourceFile.name)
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
  const previewHasCurrentBase =
    previewPositive &&
    previewPositive.adjustments.filmBase === adjustments.filmBase &&
    previewPositive.adjustments.areaAnalysis === adjustments.areaAnalysis &&
    previewPositive.adjustments.neutralAnalysis === adjustments.neutralAnalysis;
  const fullHasCurrentBase =
    fullPositive &&
    fullPositive.adjustments.filmBase === adjustments.filmBase &&
    fullPositive.adjustments.areaAnalysis === adjustments.areaAnalysis &&
    fullPositive.adjustments.neutralAnalysis === adjustments.neutralAnalysis;
  const positive =
    previewHasCurrentBase && !fullHasCurrentBase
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
