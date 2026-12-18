import { C, blob, box, cyl, group, lotPad, prism, roundel, type KitBuilder } from "./common";

const CABINET = "#4C4F86";
const SCREEN = "#232742";

/** Pixel heart on the screen, top row first. */
const HEART = ["01010", "11111", "11111", "01110", "00100"];

/** Arcade: the building is a giant arcade cabinet with a joystick, buttons and a lit marquee. */
/** The cabinet read too big next to its neighbors; it's built full size and shrunk around its base. */
const SHRINK = 0.7;
const PAD_TOP = 0.05;

export const arcade: KitBuilder = (ctx) => {
  const g = group(box(ctx, CABINET, [0.84, 0.5, 0.66], [0, 0.05, -0.12]));
  // Way in.
  g.add(box(ctx, C.lit, [0.24, 0.3, 0.03], [0, 0.05, 0.215], { emissive: true }));
  for (const x of [-0.27, 0.27]) g.add(box(ctx, ctx.accent, [0.1, 0.16, 0.03], [x, 0.14, 0.215], { emissive: true }));
  // Control deck, sloping toward the player.
  g.add(prism(ctx, ctx.accent, [[-0.1, 0], [0.4, 0], [0.4, 0.07], [-0.1, 0.17]], 0.94, [0, 0.55, 0]));
  g.add(cyl(ctx, C.dark, 0.085, 0.085, 0.03, 10, [-0.22, 0.64, 0.25]));
  g.add(cyl(ctx, C.metal, 0.025, 0.025, 0.2, 6, [-0.22, 0.66, 0.25]));
  g.add(blob(ctx, "#E5483F", 0.09, [-0.22, 0.9, 0.25]));
  ["#F2C14E", "#8CC7E0", "#8FCB6B"].forEach((c, i) => g.add(cyl(ctx, c, 0.05, 0.05, 0.06, 10, [0.06 + i * 0.14, 0.625, 0.27 - (i % 2) * 0.07])));
  // Screen housing.
  g.add(box(ctx, CABINET, [0.84, 0.66, 0.4], [0, 0.55, -0.25]));
  for (const x of [-0.44, 0.44]) g.add(box(ctx, ctx.accent, [0.05, 1.14, 0.5], [x, 0.55, -0.22]));
  g.add(box(ctx, SCREEN, [0.74, 0.46, 0.03], [0, 0.73, -0.04]));
  const px = 0.068;
  HEART.forEach((row, r) =>
    [...row].forEach((on, c) => {
      if (on === "1") g.add(box(ctx, "#FF8FA3", [px, px, 0.012], [(c - 2) * px, 1.06 - r * px, -0.025], { emissive: true }));
    }),
  );
  // Marquee.
  g.add(box(ctx, CABINET, [0.84, 0.46, 0.42], [0, 1.21, -0.24]));
  g.add(box(ctx, C.lit, [0.8, 0.2, 0.1], [0, 1.31, 0.0], { emissive: true }));
  for (let i = 0; i < 5; i++) g.add(roundel(ctx, i % 2 ? "#8CC7E0" : "#E5483F", 0.05, [-0.28 + i * 0.14, 1.41, 0.055], { emissive: true }));
  // Giant coin out front.
  g.add(roundel(ctx, "#E3B04B", 0.12, [0.62, 0.17, 0.4]));
  g.add(box(ctx, "#F6D98A", [0.03, 0.12, 0.02], [0.62, 0.11, 0.42]));
  g.scale.setScalar(SHRINK);
  g.position.y = PAD_TOP * (1 - SHRINK);
  return { group: group(lotPad(ctx, 0.9), g), height: PAD_TOP + (1.72 - PAD_TOP) * SHRINK };
};
