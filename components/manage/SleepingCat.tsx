// Orbit's cat asleep: it lies on top of whatever comes right below it (a suspended question's card). Animations:
// styles/animations/nap.css.

export function SleepingCat() {
  return (
    <span className="relative -mb-[14px]">
      <svg viewBox="0 0 132 64" aria-hidden="true" className="block h-[62px] w-auto flex-none">
        <g className="nap-breath">
          <path d="M22 62C6 62 6 34 34 24C60 12 98 18 110 42C114 52 112 62 104 62Z" fill="var(--cat)" />
          <path d="M58 18L62 31L70 17ZM76 18L79 31L88 21ZM93 25L92 37L103 33Z" fill="var(--cat-dark)" />
        </g>
        <path
          d="M104 62C122 64 128 50 117 45C112 43 108 47 111 51"
          fill="none"
          stroke="var(--cat-dark)"
          strokeWidth={9}
          strokeLinecap="round"
        />
        <path d="M12 42L14 24L26 33H40L51 24L54 43C55 56 46 62 33 62S11 55 12 42Z" fill="var(--cat)" />
        <path d="M17 30L18 35L23 34ZM48 30L47 35L42 34Z" fill="var(--brick-dark)" />
        <path
          d="M19 46Q23 50 27 46M38 46Q42 50 46 46"
          fill="none"
          stroke="var(--book-ink)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path d="M30.500 50H35.500L33 53Z" fill="var(--brick-dark)" />
        <path d="M40 62C40 55 62 55 64 62Z" fill="var(--cream)" />
      </svg>
      <svg
        viewBox="0 0 40 44"
        aria-hidden="true"
        className="absolute -top-2.5 left-1 h-8 w-auto fill-none stroke-on-sky-2"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="nap-z" d="M6 30H14L6 40H14" />
        <path className="nap-z [animation-delay:0.5s]" d="M21 12H32L21 25H32" />
      </svg>
    </span>
  );
}
