// The Places pop-up (the mountain button): the places Orbit can be. Rooftop is the only one built; the others are sketches.

import type { ReactNode } from "react";
import { Cat, Chai, Telescope } from "@/components/rooftop";
import { Button, Dialog, Heading, Text } from "@/components/ui";

const PLACES: { name: string; about: string; art: ReactNode }[] = [
  {
    name: "Rooftop",
    about: "String lights, a cat and a telescope",
    art: (
      <>
        <rect x="0" y="0" width="200" height="140" fill="#28315f" />
        <rect x="0" y="62" width="200" height="40" fill="#6d4d77" />
        <circle cx="150" cy="36" r="15" fill="#fbe7bf" />
        <path d="M0 84Q40 60 90 80T200 72V140H0Z" fill="#3b3560" />
        <rect x="0" y="98" width="200" height="42" fill="#5a3d4b" />
        <rect x="0" y="94" width="200" height="8" fill="#96645f" />
        <path
          d="M0 18Q50 42 100 18T200 18"
          fill="none"
          stroke="#42272b"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="30" r="5" fill="#ffc670" />
        <circle cx="60" cy="32" r="5" fill="#ffc670" />
        <circle cx="100" cy="24" r="5" fill="#ffc670" />
        <circle cx="140" cy="32" r="5" fill="#ffc670" />
        <circle cx="178" cy="29" r="5" fill="#ffc670" />
        <g transform="translate(44 122) scale(.34)">
          <Telescope />
        </g>
        <g transform="translate(152 95) scale(.36)">
          <Cat />
        </g>
      </>
    ),
  },
  {
    name: "Mountain tent",
    about: "A lantern, pine trees and snow far off",
    art: (
      <>
        <rect x="0" y="0" width="200" height="140" fill="#17304a" />
        <circle cx="20" cy="12" r="1.3" fill="#fff" />
        <circle cx="60" cy="29" r="1.3" fill="#fff" />
        <circle cx="95" cy="12" r="1.3" fill="#fff" />
        <circle cx="130" cy="29" r="1.3" fill="#fff" />
        <circle cx="175" cy="12" r="1.3" fill="#fff" />
        <circle cx="45" cy="29" r="1.3" fill="#fff" />
        <circle cx="150" cy="12" r="1.3" fill="#fff" />
        <path d="M0 96L46 38L74 74L116 26L200 100V140H0Z" fill="#3f5f7c" />
        <path d="M116 26L98 48L112 44L122 52L136 44Z" fill="#eef4f2" />
        <path d="M46 38L34 53L45 50L56 51Z" fill="#eef4f2" />
        <path d="M0 106Q100 88 200 108V140H0Z" fill="#1d3b3c" />
        <path d="M62 120L104 66L146 120Z" fill="#e2904f" />
        <path d="M104 66L92 120H118Z" fill="#ffdf92" />
        <path d="M14 66L29 122H-1Z" fill="#122b2e" />
        <path d="M32 76L47 122H17Z" fill="#122b2e" />
        <path d="M170 66L185 122H155Z" fill="#122b2e" />
        <path d="M188 76L203 122H173Z" fill="#122b2e" />
      </>
    ),
  },
  {
    name: "Night train",
    about: "A window seat, warm tea and passing lights",
    art: (
      <>
        <rect x="0" y="0" width="200" height="140" fill="#7a3f35" />
        <rect x="18" y="14" width="164" height="84" rx="14" fill="#1d2a4d" />
        <circle cx="142" cy="40" r="11" fill="#fbe7bf" />
        <path d="M18 78Q70 54 120 74T182 66V84A14 14 0 0 1 168 98H32A14 14 0 0 1 18 84Z" fill="#34456b" />
        <circle cx="40" cy="84" r="2" fill="#ffc670" />
        <circle cx="62" cy="84" r="2" fill="#ffc670" />
        <circle cx="78" cy="84" r="2" fill="#ffc670" />
        <circle cx="118" cy="84" r="2" fill="#ffc670" />
        <circle cx="150" cy="84" r="2" fill="#ffc670" />
        <path
          d="M100 14V98"
          fill="none"
          stroke="#5a2b26"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M18 14H44Q40 50 18 72Z" fill="#d9a04e" />
        <path d="M182 14H156Q160 50 182 72Z" fill="#d9a04e" />
        <rect x="0" y="108" width="200" height="9" fill="#d99a63" />
        <rect x="0" y="117" width="200" height="23" fill="#5a2b26" />
        <g transform="translate(60 108) scale(.38)">
          <Chai />
        </g>
      </>
    ),
  },
  {
    name: "Lighthouse",
    about: "Waves, gulls and one turning light",
    art: (
      <>
        <rect x="0" y="0" width="200" height="140" fill="#1f4356" />
        <rect x="0" y="50" width="200" height="50" fill="#47717a" />
        <path d="M126 34L0 8V56Z" fill="#ffe5a4" opacity=".5" />
        <rect x="0" y="92" width="200" height="48" fill="#17394a" />
        <path d="M96 104Q110 80 140 78T200 88V140H84Z" fill="#4d3b3a" />
        <path d="M122 84L127 44H147L152 84Z" fill="#f3e6cf" />
        <path d="M125 62L126 53H148L149 62Z" fill="#d4593a" />
        <path d="M123 76L124 69H150L151 76Z" fill="#d4593a" />
        <rect x="126" y="32" width="22" height="12" rx="2" fill="#ffc670" />
        <path d="M123 32L137 20L151 32Z" fill="#d4593a" />
        <path
          d="M8 108Q20 102 32 108T56 108M30 124Q42 118 54 124T78 124"
          fill="none"
          stroke="#7fb0b4"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
];

export function PlacesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Pick a place to study" size="xl" className="max-w-[860px]!">
      <Text>
        Each one changes the whole scene, with its own day, night and sounds. Rooftop is the one designed so far; the
        others are only sketches.
      </Text>
      <ul className="m-0 mt-1 grid list-none grid-cols-4 gap-4 p-0 max-[900px]:grid-cols-2">
        {PLACES.map((p, i) => (
          <li key={p.name} aria-current={i === 0 ? "true" : undefined}>
            <svg viewBox="0 0 200 140" aria-hidden="true" className="block w-full rounded-lg">
              {p.art}
            </svg>
            <Heading level={3} className="mt-2 text-xl!">
              {p.name}
            </Heading>
            <Text className="text-sm!">{`${i === 0 ? "You are here. " : "Sketch. "}${p.about}.`}</Text>
          </li>
        ))}
      </ul>
      <div className="mt-1">
        <Button variant="primary" onClick={onClose}>
          Back to the rooftop
        </Button>
      </div>
    </Dialog>
  );
}
