interface BarProps {
  label: string;
  value: number;
  max: number;
  color: string;
}

function Bar({ label, value, max, color }: BarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between text-[10px] uppercase leading-tight tracking-wider text-mist">
        <span>{label}</span>
        <span className="tabular-nums text-white/90">
          {value} / {max}
        </span>
      </div>
      <div
        className="mt-0.5 h-2 overflow-hidden rounded-full bg-ink-950 ring-1 ring-white/10"
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 10px ${color}` }}
        />
      </div>
    </div>
  );
}

interface ResourceBarsProps {
  hp: number;
  maxHp: number;
  essence: number;
  maxEssence: number;
}

export function ResourceBars({ hp, maxHp, essence, maxEssence }: ResourceBarsProps) {
  const ratio = hp / maxHp;
  const hpColor = ratio > 0.5 ? 'var(--color-vital)' : ratio > 0.25 ? '#facc15' : '#f87171';
  return (
    <div className="space-y-1">
      <Bar label="HP" value={hp} max={maxHp} color={hpColor} />
      <Bar label="Essence" value={essence} max={maxEssence} color="var(--color-essence)" />
    </div>
  );
}
