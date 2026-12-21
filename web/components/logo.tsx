/* The InvestOptics marks, drawn by hand: an eye whose pupil holds a rising line with a lightning
 * jag in it, and a wordmark whose "O" holds the same line. */

const PLOT = "M19.5 39L25.5 34.5L29.5 37.5L34.5 27L38 30.5L42 25";

export function LogoMark({ className = "size-7", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path d="M1.5 32C11 9 53 9 62.5 32C53 55 11 55 1.5 32Z" fill="var(--ink)" />
      <circle cx="32" cy="32" r="12.5" fill="var(--paper)" />
      <path d={PLOT} fill="none" stroke="var(--brand)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="41.6" cy="25.4" r="2.3" fill="var(--brand)" />
    </svg>
  );
}

/** The "O" of the wordmark: a ring the height of a capital, holding the plot. */
function PlotO() {
  return (
    <svg viewBox="8 8 48 48" aria-hidden className="mx-[0.02em] inline-block h-[0.8em] w-[0.8em] align-[-0.1em]">
      <circle cx="32" cy="32" r="20.5" fill="none" stroke="currentColor" strokeWidth="5.5" />
      <path d={PLOT} transform="translate(32 32) scale(1.2) translate(-30.75 -32)" fill="none" stroke="currentColor"
        strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <LogoMark className="h-[1.35em] w-[1.35em] shrink-0" />
      <span aria-label="InvestOptics" role="img" className="whitespace-nowrap">
        <span aria-hidden>Invest</span>
        <span aria-hidden className="text-brand"><PlotO />ptics</span>
      </span>
    </span>
  );
}
