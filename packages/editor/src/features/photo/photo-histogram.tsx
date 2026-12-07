import { useState } from 'react';
import {
  inputLevelMax,
  tonalInputHistogramBins,
} from '../../../../core/src/color-negative';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { PhotoHistogram as Histogram } from './photo-histogram-data';

const sources = [
  { value: 'scan', label: 'Scan' },
  { value: 'positive', label: 'Positive' },
] as const;
const scanEditSources = [
  sources[0],
  { value: 'positive', label: 'Edited scan' },
] as const;
const channels = [
  { name: 'Red', stroke: 'stroke-histogram-red' },
  { name: 'Green', stroke: 'stroke-histogram-green' },
  { name: 'Blue', stroke: 'stroke-histogram-blue' },
] as const;

function percentage(count: number, total: number) {
  const value = (count / total) * 100;
  return value > 0 && value < 0.1 ? '<0.1%' : `${value.toFixed(1)}%`;
}

export function PhotoHistogram({
  scan,
  positive,
  hasPhoto,
  inverted,
  scanEdits = false,
  error,
}: {
  scan?: Histogram;
  positive?: Histogram;
  hasPhoto: boolean;
  inverted: boolean;
  scanEdits?: boolean;
  error?: string;
}) {
  const [preferredSource, setPreferredSource] = useState<'scan' | 'positive'>(
    'positive',
  );
  const source = inverted ? preferredSource : 'scan';
  const histogram = source === 'scan' ? scan : positive;
  const peak = histogram
    ? Math.max(1, ...histogram.bins.flatMap((bins) => [...bins]))
    : 1;
  return (
    <section
      aria-label="Histogram"
      className="glass-popover space-y-2 rounded-lg border border-border-subtle p-2 text-content-primary"
    >
      <SegmentedControl
        className="pointer-events-auto"
        label="Histogram source"
        value={source}
        options={scanEdits ? scanEditSources : sources}
        onValueChange={setPreferredSource}
        disabled={!hasPhoto || !inverted}
      />
      {histogram && histogram.samples > 0 ? (
        <>
          <svg
            viewBox="0 0 256 120"
            role="img"
            aria-label={
              source === 'scan'
                ? 'Linear scan RGB histogram'
                : scanEdits
                  ? 'Edited scan RGB histogram'
                  : 'Positive RGB histogram'
            }
            className="block h-auto max-h-40 w-full rounded-lg"
          >
            <path
              d="M2 31h252 M2 60h252 M2 89h252 M65 2v116 M128 2v116 M191 2v116"
              fill="none"
              className="stroke-border-subtle"
            />
            {channels.map(({ name, stroke }, channel) => {
              const bins = histogram.bins[channel];
              if (!bins) return null;
              const points = Array.from(bins, (count, index) => {
                const x = 2 + (252 * index) / (bins.length - 1);
                const y = 118 - (116 * Math.log1p(count)) / Math.log1p(peak);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              }).join(' ');
              return (
                <polyline
                  key={name}
                  points={points}
                  className={stroke}
                  fill="none"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
          <details className="pointer-events-auto">
            <summary className="control-disclosure cursor-pointer text-xs text-content-secondary">
              Clipping details
            </summary>
            <div className="mt-2 space-y-2">
              <table className="w-full text-xs text-content-secondary">
                <caption className="sr-only">
                  Sampled pixels at each channel limit
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="text-left font-medium">
                      Channel
                    </th>
                    <th scope="col" className="text-right font-medium">
                      At black
                    </th>
                    <th scope="col" className="text-right font-medium">
                      At white
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {channels.map(({ name }, channel) => (
                    <tr key={name}>
                      <th scope="row" className="text-left font-normal">
                        {name}
                      </th>
                      <td className="text-right">
                        {percentage(
                          histogram.black[channel] ?? 0,
                          histogram.samples,
                        )}
                      </td>
                      <td className="text-right">
                        {percentage(
                          histogram.white[channel] ?? 0,
                          histogram.samples,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-content-muted">
                Full preview · Log scale
              </p>
            </div>
          </details>
        </>
      ) : (
        <p role="status" className="text-xs text-content-muted">
          {!hasPhoto
            ? 'Open a photo to see its histogram.'
            : error
              ? 'Could not measure the histogram.'
              : histogram
                ? 'No opaque pixels to measure.'
                : 'Measuring histogram…'}
        </p>
      )}
    </section>
  );
}

export function TonalInputHistogram({ bins }: { bins?: Uint32Array }) {
  const height = 60;
  const count = bins?.length ?? tonalInputHistogramBins;
  const frequencies = Array.from(bins ?? []).filter(
    (frequency) => frequency > 0,
  );
  frequencies.sort((a, b) => a - b);
  const peak = frequencies[Math.floor((frequencies.length - 1) * 0.99)] ?? 1;
  const edges = Array.from(bins ?? [], (frequency, index) => {
    const y = height * (1 - Math.sqrt(Math.min(frequency / peak, 1)));
    return `L${index} ${y.toFixed(2)}h1`;
  }).join('');
  const scale = [0, 64, 128, 192, inputLevelMax];
  return (
    <div className="mx-2.5">
      <div
        aria-hidden="true"
        className="relative h-5 text-xs text-content-secondary"
      >
        {scale.map((level) => (
          <span
            key={level}
            className={`absolute top-0 ${level === 0 ? '' : level === inputLevelMax ? '-translate-x-full' : '-translate-x-1/2'}`}
            style={{ left: `${(level / inputLevelMax) * 100}%` }}
          >
            {level}
          </span>
        ))}
      </div>
      <svg
        role="img"
        aria-label="Histogram of the whole scan after inversion and before black and white point mapping"
        viewBox={`0 0 ${count} ${height}`}
        preserveAspectRatio="none"
        className="block h-24 w-full overflow-hidden rounded-t-sm border border-border-subtle bg-input-base"
      >
        <path
          d={scale
            .slice(1, -1)
            .map((level) => `M${(level / inputLevelMax) * count} 0v${height}`)
            .join(' ')}
          fill="none"
          className="stroke-border-subtle"
          vectorEffect="non-scaling-stroke"
        />
        {bins && (
          <path
            d={`M0 ${height}${edges}L${count} ${height}Z`}
            className="fill-input-histogram-fill"
          />
        )}
      </svg>
    </div>
  );
}
