import { useId } from 'react';
import frameLabIcon from '@/assets/graphics/framelab-brand-icon.png';
import frameLabWordmark from '@/assets/graphics/framelab-wordmark.svg';

export function FrameLabLogo({ className }: { className?: string }) {
  const wordmarkMask = useId();
  return (
    <svg
      viewBox="0 0 320 64"
      role="img"
      aria-label="FrameLab"
      className={className}
    >
      <defs>
        <mask id={wordmarkMask} style={{ maskType: 'alpha' }}>
          <image href={frameLabWordmark} x={80} y={5} width={240} height={54} />
        </mask>
      </defs>
      <image href={frameLabIcon} width={64} height={64} aria-hidden="true" />
      <rect
        x={80}
        width={240}
        height={64}
        fill="currentColor"
        mask={`url(#${wordmarkMask})`}
      />
    </svg>
  );
}
