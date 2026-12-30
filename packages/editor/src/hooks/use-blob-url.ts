import { useEffect, useState } from 'react';

export function useBlobUrl(blob?: Blob) {
  const [loaded, setLoaded] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    // Keep ownership of the object URL tied to this mounted image.
    const image = new Image();
    image.onload = () => setLoaded({ blob, url });
    image.onerror = () => setLoaded({ blob, url });
    image.src = url;
    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return loaded && loaded.blob === blob ? loaded.url : '';
}
