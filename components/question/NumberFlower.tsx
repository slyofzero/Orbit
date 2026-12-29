// The question's number in the middle of a flower drawn with rangoli petals (practice question cards).

const PETALS = Array.from({ length: 16 }, (_, i) => i * 22.5);

export function NumberFlower({ number }: { number: number }) {
  const big = number > 99;
  return (
    <span className="relative grid size-[70px] shrink-0 place-items-center max-[899px]:size-[60px]">
      <svg viewBox="-50 -50 100 100" aria-hidden="true" className="absolute inset-0 size-full">
        {PETALS.map((angle, i) => (
          <path
            key={angle}
            d="M0 -31Q8 -38 0 -49Q-8 -38 0 -31Z"
            transform={`rotate(${angle})`}
            className={i % 2 ? "fill-ink/25" : "fill-ink/45"}
          />
        ))}
        <circle r="32" className="fill-sheet-2" />
        <circle r="27" className="fill-sheet-2" />
        <circle
          r="23.5"
          fill="none"
          className="stroke-ink/55"
          strokeWidth="1.6"
          strokeDasharray="0.1 4.82"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={
          big
            ? "relative font-display text-xl leading-none font-semibold text-ink tabular-nums"
            : "relative font-display text-[28px] leading-none font-semibold text-ink tabular-nums"
        }
      >
        {number}
      </span>
    </span>
  );
}
