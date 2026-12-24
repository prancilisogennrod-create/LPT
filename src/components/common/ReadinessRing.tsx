interface ReadinessRingProps {
  percent: number;
  goalPercent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ReadinessRing({
  percent,
  goalPercent,
  size = 116,
  strokeWidth = 10,
  label,
}: ReadinessRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Average score ${clamped}% versus personal goal ${goalPercent}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--ring-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-nums text-2xl font-bold leading-none text-[var(--text-primary)]">
          {clamped}%
        </span>
        <span className="mt-1 text-[10px] font-medium text-[var(--text-muted)]">
          {label ?? `Goal ${goalPercent}%`}
        </span>
      </div>
    </div>
  );
}
