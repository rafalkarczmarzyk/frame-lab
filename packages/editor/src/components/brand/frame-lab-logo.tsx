import composerIcon from '@/assets/graphics/framelab-composer-icon.png';

export function FrameLabLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <svg
      viewBox={compact ? '0 0 64 64' : '0 0 270 64'}
      role="img"
      aria-label="FrameLab"
      className={className}
    >
      <image href={composerIcon} width={64} height={64} aria-hidden="true" />
      {!compact && (
        <text
          x="76"
          y="45"
          fill="currentColor"
          className="font-display"
          fontSize="36"
          fontWeight="650"
        >
          FrameLab
        </text>
      )}
    </svg>
  );
}
