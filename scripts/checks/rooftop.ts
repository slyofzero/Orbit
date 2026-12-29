// check.ts section: rooftop. Run: bun run check
import { POT_LOOKS, cityBuildings, potLook, skyStars, starPath, stringLightPoints } from "@/lib/rooftop";
import { ok } from "@/scripts/checks/helpers";

console.log("rooftop");
{
  const hasNaN = (value: unknown): boolean => {
    if (typeof value === "number") return !Number.isFinite(value);
    if (typeof value === "string") return value.includes("NaN") || value.includes("Infinity");
    if (Array.isArray(value)) return value.some(hasNaN);
    if (value && typeof value === "object") return Object.values(value).some(hasNaN);
    return false;
  };

  ok(
    JSON.stringify(skyStars(900, 420)) === JSON.stringify(skyStars(900, 420)) &&
      JSON.stringify(cityBuildings(900, 420)) === JSON.stringify(cityBuildings(900, 420)) &&
      JSON.stringify(stringLightPoints(7, 900)) === JSON.stringify(stringLightPoints(7, 900)) &&
      starPath(10, 20, 8) === starPath(10, 20, 8),
    "same input gives the same output",
  );

  const looks = new Set<string>();
  for (let i = 0; i < POT_LOOKS; i++) {
    const look = potLook(i);
    looks.add(`${look.colourIndex}-${look.finishIndex}-${look.shape}`);
  }
  ok(looks.size === POT_LOOKS, "all 210 pot looks differ");

  const lightWidths = [320, 480, 768, 900, 1280, 1920, 2560];
  let allInside = true;
  for (const width of lightWidths) {
    const geometry = stringLightPoints(8, width);
    if (geometry.points.length !== 8 || geometry.points.some((p) => p.x < 0 || p.x > width)) {
      allInside = false;
    }
    const sky = skyStars(width, 420);
    if (sky.stars.some((s) => s.cx < 0 || s.cx > width)) {
      allInside = false;
    }
  }
  ok(allInside, "string-light points and sky stars stay inside the width");

  let cleanNumbers = true;
  for (let width = 320; width <= 2560; width += 80) {
    if (hasNaN(skyStars(width, 420)) || hasNaN(cityBuildings(width, 420)) || hasNaN(stringLightPoints(6, width))) {
      cleanNumbers = false;
    }
  }
  ok(cleanNumbers, "no NaN or Infinity for widths 320 to 2560");
}
