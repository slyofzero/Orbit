"use client";
// The welcome screen (/): 5 string lights with two lit across the top, "Orbit" large above the rooftop wall,
// two short lines, and both buttons ("Come up, with music" and "Come up quietly") always shown.
// With a plan (or setup skipped) they open Today; otherwise they open the first visit (/?start=choose).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FocusLights } from "@/components/focus/FocusLights";
import { Button, Heading, Text } from "@/components/ui";
import { playAmbient, setAmbientVolume } from "@/lib/ambient";
import { useQuery } from "@/lib/db/client";
import { stage } from "@/lib/rooftopStage";
import { SETTING_DEFAULTS } from "@/lib/settings";
import { SOUNDS } from "@/lib/sounds";

const WELCOME_LIGHTS = [true, true, false, false, false];
const FIRST_SONG = SOUNDS.find((sound) => sound.song)?.id ?? SOUNDS[0].id;

export function HomePage() {
  const router = useRouter();
  const { data: status } = useQuery("setup.status");
  const { data: settings } = useQuery("settings.all");
  const [leaving, setLeaving] = useState(false);

  const hasPlan = status?.hasPlan === true;
  const ready = hasPlan || status?.skipped === true;
  const destination = ready ? "/today" : "/?start=choose";

  const enter = (withMusic: boolean) => {
    if (withMusic) {
      const volume = Number(settings?.sound_volume ?? SETTING_DEFAULTS.sound_volume);
      setAmbientVolume(volume);
      playAmbient([FIRST_SONG]);
    }
    setLeaving(true);
    if (ready) stage.go("today");
    window.setTimeout(() => router.push(destination), 180);
  };

  return (
    <section
      className="relative grid min-h-screen w-full content-center justify-items-center gap-4 px-6 pb-[22vh] text-center transition-opacity duration-200 max-[899px]:px-5 max-[899px]:pb-[24vh]"
      style={{ opacity: leaving ? 0 : 1 }}
    >
      <div className="pointer-events-none fixed inset-x-0 top-0 z-0 overflow-visible" aria-hidden="true">
        <FocusLights lit={WELCOME_LIGHTS} />
      </div>

      <Heading
        level={1}
        className="relative z-10 text-[clamp(68px,11vw,150px)]! leading-[0.95]! font-semibold! tracking-normal! text-on-sky!"
      >
        Orbit
      </Heading>

      <Text className="relative z-10 max-w-[32ch] text-[20px]! leading-[1.35] text-on-sky!">
        Your study plan, kept on a rooftop with a good view of the sky.
      </Text>

      <div className="relative z-10 mt-2 flex flex-wrap justify-center gap-3">
        <Button variant="primary" size="lg" onClick={() => enter(true)}>
          Come up, with music
        </Button>
        <Button variant="soft" size="lg" onClick={() => enter(false)}>
          Come up quietly
        </Button>
      </div>
    </section>
  );
}
