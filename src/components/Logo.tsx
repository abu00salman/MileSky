/** Original MileSky mark: an "M" drawn as twin peaks, crossed by a rising flight path ending in a plane arrow. */
export function LogoMark({ className = "h-8 w-8", mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true" focusable="false">
      <path d="M7 35 L19 11 L31 27 L43 11 L50 24" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 40 C 27 46 45 39 54 18" fill="none" stroke={mono ? "currentColor" : "#48B9FF"} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M59 9 L49.5 15.5 L55.8 20.2 Z" fill={mono ? "currentColor" : "#48B9FF"} />
    </svg>
  );
}

export function Logo({ className = "", showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} dir="ltr">
      <LogoMark className="h-8 w-9 text-[var(--text)]" />
      {showWordmark && (
        <span className="text-xl font-bold tracking-tight">
          Mile<span className="text-sky-ink dark:text-sky">Sky</span>
        </span>
      )}
    </span>
  );
}
