import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { TaskStatus, SessionStatus } from '@/types/domain';

type Variant = 'primary' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

export function Button({ variant = 'ghost', size = 'md', className, children, type, ...rest }: ButtonProps) {
  const classes = ['btn', variant === 'primary' ? 'btn-primary' : '', variant === 'outline' ? 'btn-outline' : '', variant === 'ghost' ? 'btn-ghost' : '', variant === 'danger' ? 'btn-danger' : '', size === 'sm' ? 'btn-sm' : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type ?? 'button'} className={classes} {...rest}>
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  children: ReactNode;
  active?: boolean;
}

export function IconButton({ label, children, className, active, type, ...rest }: IconButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={['icon-btn', className ?? ''].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      aria-pressed={active}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function Dot({ color, pulse, className }: { color: string; pulse?: boolean; className?: string }) {
  return (
    <span
      className={['dot', pulse ? 'dot-pulse' : '', className ?? ''].filter(Boolean).join(' ')}
      style={{ background: color, color }}
      aria-hidden="true"
    />
  );
}

export const TASK_STATUS_META: Record<TaskStatus, { label: string; color: string }> = {
  planned: { label: 'Planned', color: 'var(--status-planned)' },
  working: { label: 'Working', color: 'var(--status-working)' },
  completed: { label: 'Completed', color: 'var(--status-completed)' },
  failed: { label: 'Failed', color: 'var(--status-failed)' },
};

export const SESSION_STATUS_META: Record<SessionStatus, { label: string; color: string }> = {
  active: { label: 'Active', color: 'var(--status-completed)' },
  idle: { label: 'Idle', color: 'var(--info)' },
  completed: { label: 'Completed', color: 'var(--ink-faint)' },
  disconnected: { label: 'Disconnected', color: 'var(--status-failed)' },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status];
  return (
    <span className="badge">
      <Dot color={meta.color} pulse={status === 'working'} />
      {meta.label}
    </span>
  );
}

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const meta = SESSION_STATUS_META[status];
  return (
    <span className="badge">
      <Dot color={meta.color} pulse={status === 'active'} />
      {meta.label}
    </span>
  );
}

export function Badge({ children, color, title }: { children: ReactNode; color?: string; title?: string }) {
  return (
    <span className="badge" title={title}>
      {color && <Dot color={color} />}
      {children}
    </span>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="row-toggle"
      onClick={() => onChange(!checked)}
    >
      <span className="min-w-0">
        <span className="row-toggle-title block text-[13px] font-medium text-ink">{label}</span>
        {description && <span className="block text-[12px] text-faint">{description}</span>}
      </span>
      <span className="switch" aria-hidden="true" data-checked={checked} />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{children}</h3>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-10 px-4 rounded-xl border border-dashed border-line">
      {icon && <div className="text-faint mb-1">{icon}</div>}
      <p className="text-[14px] font-medium text-ink">{title}</p>
      {description && <p className="text-[13px] text-muted max-w-[32ch]">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span role="status" aria-label={label ?? 'Loading'} className="inline-flex items-center gap-2 text-muted text-[13px]">
      <span
        className="inline-block w-3.5 h-3.5 rounded-full border-2 border-line-strong border-t-accent animate-spin"
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      className="h-1.5 w-full rounded-full bg-sunken overflow-hidden"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: color ?? 'var(--accent)' }} />
    </div>
  );
}
