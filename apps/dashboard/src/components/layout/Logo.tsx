export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="bomvo-planet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-strong)" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill="var(--bg-elev-solid)" stroke="var(--border-strong)" />
      <circle cx="13" cy="13" r="6.2" fill="url(#bomvo-planet)" />
      <path d="M4 20c4-2.4 7.2-2.2 10 0s6.4 2.6 12-1.2" fill="none" stroke="var(--info)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="23" cy="10" r="2" fill="var(--status-completed)" />
    </svg>
  );
}
