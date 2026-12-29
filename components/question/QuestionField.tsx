"use client";
// Subtle drawn landscape (concentric rings, hills, far temple, banyan, elephants, reeds) shown behind question and start cards.

export function QuestionField() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <svg
        className="absolute -top-[120px] -right-[110px] size-[420px] fill-none stroke-ink/12"
        viewBox="0 0 420 420"
        aria-hidden="true"
      >
        <circle cx="210" cy="210" r="92" />
        <circle cx="210" cy="210" r="146" strokeDasharray="2 7" />
        <circle cx="210" cy="210" r="200" />
        <circle cx="210" cy="356" r="5" className="fill-ink/20 stroke-none" />
        <circle cx="10" cy="210" r="7" className="fill-ink/20 stroke-none" />
      </svg>
      <svg
        className="absolute inset-x-0 -bottom-6 h-[190px] w-full fill-ink text-ink opacity-70"
        viewBox="0 0 800 210"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <path opacity="0.06" d="M0 118Q90 72 190 102T390 92T590 104T800 78V210H0Z" />
        <g opacity="0.09">
          <path d="M150 116V98H158Q160 72 170 58Q180 72 182 98H190V116ZM169 58V48H171V58ZM128 116V104H133Q135 90 141 82Q147 90 149 104V116ZM191 116V104H193Q195 90 201 82Q207 90 209 104V116Z" />
        </g>
        <path opacity="0.08" d="M0 150Q140 112 300 138T560 132T800 142V210H0Z" />
        <g opacity="0.14">
          <path d="M640 146Q650 112 644 88Q600 96 588 76Q576 54 606 46Q612 22 646 26Q672 8 700 26Q736 24 738 50Q764 62 746 82Q724 96 684 88Q680 114 692 146Z" />
          <path
            d="M606 84V126M618 88V136M628 88V120M706 88V130M718 88V138M732 84V122"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </g>
        <g opacity="0.22">
          <g transform="translate(60 104)">
            <path d="M16 39V22Q16 11 30 11H44Q48 7 55 9Q64 12 64 22Q64 30 67 33Q69 35 71 32L73 34Q70 39 65 37Q59 34 58 27Q55 28 52 27V39H45V31H27V39Z" />
            <path d="M17 18Q11 22 13 30" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </g>
          <g transform="translate(20 122) scale(0.56)">
            <path d="M16 39V22Q16 11 30 11H44Q48 7 55 9Q64 12 64 22Q64 30 67 33Q69 35 71 32L73 34Q70 39 65 37Q59 34 58 27Q55 28 52 27V39H45V31H27V39Z" />
            <path d="M17 18Q11 22 13 30" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </g>
        </g>
        <path opacity="0.11" d="M0 168Q160 142 330 160T640 156T800 164V210H0Z" />
        <g opacity="0.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M24 210Q25 190 18 170" />
          <path d="M34 210Q35 185 41 161" />
          <path d="M248 210Q249 188 255 170" />
          <path d="M430 210Q431 190 424 170" />
          <path d="M560 210Q561 186 567 161" />
          <path d="M768 210Q769 189 762 170" />
        </g>
        <g className="fill-glow" opacity="0.45">
          <circle cx="70" cy="140" r="2" />
          <circle cx="236" cy="120" r="2.5" />
          <circle cx="402" cy="132" r="2" />
          <circle cx="596" cy="112" r="2.4" />
          <circle cx="756" cy="124" r="2" />
        </g>
      </svg>
    </div>
  );
}
