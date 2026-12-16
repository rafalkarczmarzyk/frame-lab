import { useEffect, useMemo, useState } from 'react';
import type { FrameCrop } from '../../../../core/src/frame-crop';
import type { PhotoOrientation } from '../../../../core/src/photo-orientation';
import { renderPhotoOverview } from './render-photo-overview';

export function useCroppedOverview(
  image: ImageBitmap | undefined,
  size: { width: number; height: number },
  crop: FrameCrop,
  orientation: PhotoOrientation,
) {
  const request = useMemo(
    () => ({ image, size, crop, orientation }),
    [image, size, crop, orientation],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    src: string;
  }>();
  useEffect(() => {
    const { image, size, crop, orientation } = request;
    if (!image) return;
    const frame = requestAnimationFrame(() => {
      setResult({
        request,
        src: renderPhotoOverview(image, size, crop, orientation),
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [request]);
  return result?.request === request ? result.src : '';
}
