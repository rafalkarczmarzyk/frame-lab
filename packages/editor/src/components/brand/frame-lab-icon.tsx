import type { SVGProps } from 'react';

export function FrameLabIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="FrameLab" {...props}>
      <rect x="3" y="3" width="58" height="58" rx="14" fill="var(--color-emulsion)" />
      <rect x="11" y="14" width="42" height="36" rx="4" fill="var(--color-film-base)" />
      <rect x="17" y="23" width="30" height="18" rx="2" fill="var(--color-emulsion)" />
      <path d="M17 18h5v2h-5zm12 0h6v2h-6zm13 0h5v2h-5zM17 44h5v2h-5zm12 0h6v2h-6zm13 0h5v2h-5z" fill="var(--color-emulsion)" />
    </svg>
  );
}
