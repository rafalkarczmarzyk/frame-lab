type ProgressBarProps = {
  label: string;
  value: number;
  max?: number;
};

export function ProgressBar({ label, value, max = 100 }: ProgressBarProps) {
  const maximum = Number.isFinite(max) && max > 0 ? max : 100;
  const current = Number.isFinite(value)
    ? Math.min(Math.max(value, 0), maximum)
    : 0;

  return (
    <div
      className="glass-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={maximum}
      aria-valuenow={current}
      data-complete={current === maximum}
    >
      <div
        className="glass-progress-fill"
        style={{ width: `${(current / maximum) * 100}%` }}
      />
    </div>
  );
}
