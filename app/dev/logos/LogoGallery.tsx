"use client";
import { Button, Callout, Card, Heading, Text } from "@/components/ui";
import { LOGOS, O_MARKS, type LogoIdea } from "@/components/brand";
import { OrbitLogo } from "@/components/brand/OrbitLogo";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";
import { useLogo } from "@/lib/global";
import { nextLogo } from "@/lib/logoCycle";

const SIZES = [48, 32, 24, 16];

/** Mark + the name. */
function Lockup({ logo, size, className }: { logo: LogoIdea; size: number; className?: string }) {
  const { Mark } = logo;
  return (
    <div className={cx("flex items-center gap-3", className)}>
      <Mark size={size} />
      <span className="font-display font-extrabold tracking-[-0.02em]" style={{ fontSize: size * 0.8 }}>
        {txt("Orbit")}
      </span>
    </div>
  );
}

/** The mark standing in for the O: "◯rbit". Sized from the font size and lifted so its centre sits at the
 *  middle of the capitals (about 0.36 em above the baseline), unless the logo says otherwise (asOMiddle). */
function AsO({ logo, font, className }: { logo: LogoIdea; font: number; className?: string }) {
  const { Mark } = logo;
  const m = Math.round(font * (logo.asO ?? 1));
  return (
    <span
      className={cx("inline-block font-display leading-none font-extrabold tracking-[-0.02em]", className)}
      style={{ fontSize: font }}
    >
      <Mark
        bare
        size={m}
        className="inline-block"
        style={{ verticalAlign: Math.round(font * (logo.asOMiddle ?? 0.36) - m / 2) }}
      />
      {txt("rbit")}
    </span>
  );
}

function LogoCard({ logo, n }: { logo: LogoIdea; n: number }) {
  const { Mark } = logo;
  return (
    <Card title={`${n} · ${logo.name}`} subtitle={logo.idea}>
      <div className="grid gap-5">
        <div className="flex flex-wrap items-end gap-6 text-ink">
          <Mark size={128} />
          {SIZES.map((s) => (
            <div key={s} className="grid justify-items-center gap-1.5">
              <Mark size={s} />
              <Text variant="hint" as="span">{`${s}px`}</Text>
            </div>
          ))}
        </div>
        <Lockup logo={logo} size={44} className="text-ink" />
        {logo.asO && <AsO logo={logo} font={52} className="text-ink" />}
        <div className="grid gap-3 rounded-md bg-hero px-5 py-4 text-on-hero">
          <Lockup logo={logo} size={36} />
          {logo.asO && <AsO logo={logo} font={44} />}
        </div>
      </div>
    </Card>
  );
}

export function LogoGallery() {
  const { logo, setLogo } = useLogo();
  return (
    <>
      <Heading level={1}>Logo ideas</Heading>
      <Callout tone="info" title="The sidebar uses all of them through `OrbitLogo`.">
        Each idea is shown large, at icon sizes down to 16px (a browser tab), beside the name, and on the dark panel.
        The logos use fixed brand colours, so they look the same in light and dark; only the name beside them follows
        the theme.
      </Callout>
      <Card
        title="The logo"
        subtitle="`OrbitLogo`: the O changes to a random mark every 10 to 25 minutes, the favicon with it. Used in the sidebar."
      >
        <div className="flex flex-wrap items-center gap-x-12 gap-y-4">
          <OrbitLogo font={72} className="text-ink" />
          <OrbitLogo font={36} className="text-ink" />
          <OrbitLogo font={20} className="text-ink" />
          <div className="rounded-md bg-hero px-5 py-3 text-on-hero">
            <OrbitLogo font={48} />
          </div>
          <Button onClick={() => setLogo(nextLogo(logo ?? 0, O_MARKS.length, Math.random()))}>Next logo now</Button>
        </div>
      </Card>
      <Card
        title="As the O in Orbit"
        subtitle="The marks that can stand in for the letter O, at heading and nav sizes."
      >
        <div className="grid gap-5">
          {LOGOS.filter((l) => l.asO).map((logo) => (
            <div key={logo.key} className="flex flex-wrap items-center gap-x-10 gap-y-3">
              <AsO logo={logo} font={72} className="text-ink" />
              <AsO logo={logo} font={36} className="text-ink" />
              <AsO logo={logo} font={20} className="text-ink" />
              <div className="rounded-md bg-hero px-5 py-3 text-on-hero">
                <AsO logo={logo} font={48} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {LOGOS.map((logo, i) => (
          <LogoCard key={logo.key} logo={logo} n={i + 1} />
        ))}
      </div>
    </>
  );
}
