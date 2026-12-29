const SPARKS = Array.from({ length: 8 }, (_, i) => i * 45 + 22);

/** A check that draws itself and throws a few sparks, once. The heading beside it says the same in words. */
export default function SuccessMark() {
  return (
    <span aria-hidden="true" className="relative grid h-11 w-11 place-items-center rounded-full bg-success-soft text-success">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="draw" />
      </svg>
      {SPARKS.map((angle) => (
        <span
          key={angle}
          style={{ "--angle": `${angle}deg` } as React.CSSProperties}
          className="spark absolute top-1/2 left-1/2 -mt-1 -ml-px h-2 w-0.5 rounded-full bg-ember"
        />
      ))}
    </span>
  );
}
