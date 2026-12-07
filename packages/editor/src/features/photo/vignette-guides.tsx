import {
  vignetteGeometry,
  type VignetteCorrection,
} from '../../../../core/src/vignette';

type Size = { width: number; height: number };
type CropTransform = {
  x: number;
  y: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
};

export function VignetteGuides({
  correction,
  scan,
  viewport,
  view,
  crop,
  editing,
}: {
  correction: VignetteCorrection;
  scan: Size;
  viewport: Size;
  view: { x: number; y: number; scale: number };
  crop?: CropTransform;
  editing?: boolean;
}) {
  const { bounds, startRadius, fullStrengthRadius } = correction;
  const { centerX, centerY, cornerRadius } = vignetteGeometry(
    bounds,
    scan.width,
    scan.height,
  );
  const radians = ((crop?.rotation ?? 0) * Math.PI) / 180;
  const dx = centerX - (crop?.offsetX ?? 0);
  const dy = centerY - (crop?.offsetY ?? 0);
  const x =
    view.x +
    view.scale *
      ((crop?.x ?? 0) + dx * Math.cos(radians) - dy * Math.sin(radians));
  const y =
    view.y +
    view.scale *
      ((crop?.y ?? 0) + dx * Math.sin(radians) + dy * Math.cos(radians));
  const halfWidth = (bounds.rect.width * scan.width * view.scale) / 2;
  const halfHeight = (bounds.rect.height * scan.height * view.scale) / 2;
  const radius = (cornerRadius * view.scale) / 100;
  const angle = bounds.angle + (crop?.rotation ?? 0);
  const diagonalX = halfWidth * 1.4;
  const diagonalY = halfHeight * 1.4;
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
      width={viewport.width}
      height={viewport.height}
      style={{ filter: 'drop-shadow(0 0 2px var(--color-caption-black))' }}
    >
      <g transform={`translate(${x} ${y})`} fill="none">
        <g transform={`rotate(${angle})`} stroke="var(--color-caption-white)">
          {!editing && (
            <rect
              x={-halfWidth}
              y={-halfHeight}
              width={2 * halfWidth}
              height={2 * halfHeight}
            />
          )}
          <path
            d={`M ${-diagonalX} ${-diagonalY} L ${diagonalX} ${diagonalY} M ${-diagonalX} ${diagonalY} L ${diagonalX} ${-diagonalY}`}
            strokeDasharray="5 4"
          />
        </g>
        {[25, 50, 75, 100]
          .filter(
            (percent) =>
              Math.abs(percent - startRadius) > 2 &&
              Math.abs(percent - fullStrengthRadius) > 2,
          )
          .map((percent) => (
            <circle
              key={percent}
              r={percent * radius}
              stroke="var(--color-caption-white)"
              strokeOpacity={0.55}
            />
          ))}
        <circle
          r={startRadius * radius}
          stroke="var(--color-caption-white)"
          strokeWidth={2}
        />
        <circle
          r={fullStrengthRadius * radius}
          stroke="var(--accent-color)"
          strokeWidth={2}
        />
        <path
          d="M -7 0 H 7 M 0 -7 V 7"
          stroke="var(--color-caption-white)"
          strokeWidth={2}
        />
      </g>
    </svg>
  );
}
