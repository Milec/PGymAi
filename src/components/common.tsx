import type { ReactNode } from 'react';
import { HudPanel } from '@/components/hud';

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1
          className="break-words text-xl font-black tracking-[0.18em] text-[var(--ink)] md:text-2xl"
          style={{ textShadow: '0 0 16px rgba(56,225,255,0.35)' }}
        >
          {title}
        </h1>
        {sub && <p className="mt-1 text-[12px] text-[var(--ink-dim)]">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <HudPanel className="p-8 text-center" bracketColor="var(--violet)">
      <div className="font-head mb-2 text-sm tracking-[0.2em] text-[var(--violet)]">{title}</div>
      <div className="mx-auto max-w-sm text-[13px] leading-relaxed text-[var(--ink-dim)]">
        {children}
      </div>
    </HudPanel>
  );
}

export function StatTile({
  label,
  value,
  unit,
  color = 'var(--cyan)',
  icon,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  color?: string;
  icon?: ReactNode;
}) {
  return (
    <HudPanel className="min-w-0 p-3.5 sm:p-4" bracketColor={color}>
      <div className="flex items-start justify-between gap-1">
        <span className="font-head text-[9px] tracking-[0.2em] text-[var(--ink-faint)]">{label}</span>
        {icon && <span className="shrink-0" style={{ color }}>{icon}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1">
        <span className="mono text-xl font-semibold sm:text-2xl" style={{ color }}>
          {value}
        </span>
        {unit && <span className="mono text-[11px] text-[var(--ink-dim)]">{unit}</span>}
      </div>
    </HudPanel>
  );
}
