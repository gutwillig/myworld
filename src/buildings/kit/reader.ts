import { C, box, cyl, group, lotPad, shrub, type KitBuilder } from "./common";

const BODY = "#3C4254";
const KEY = "#E9E6DC";

/** Payments: the whole building is a card reader, with a card tapped in at the top and a receipt curling out. */
export const reader: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9), box(ctx, C.stone, [0.98, 0.06, 0.66], [0, 0.05, -0.1]));
  // Body, with an accent band round its waist.
  g.add(box(ctx, BODY, [0.74, 1.02, 0.4], [0, 0.11, -0.14]));
  g.add(box(ctx, ctx.accent, [0.78, 0.06, 0.44], [0, 0.66, -0.14]));
  g.add(box(ctx, C.trim, [0.68, 0.05, 0.34], [0, 1.13, -0.14]));
  // Screen: a lit total, a line of small print and a green tick bar.
  g.add(box(ctx, C.trim, [0.6, 0.32, 0.03], [0, 0.76, 0.07]));
  g.add(box(ctx, "#CFE9E4", [0.52, 0.24, 0.03], [0, 0.8, 0.085], { emissive: true }));
  g.add(box(ctx, C.dark, [0.26, 0.05, 0.02], [0, 0.94, 0.1]));
  g.add(box(ctx, C.green, [0.36, 0.05, 0.02], [0, 0.84, 0.1], { emissive: true }));
  // Keypad over the door: two rows of keys, then cancel and enter either side of it.
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 3; i++) g.add(box(ctx, KEY, [0.13, 0.07, 0.05], [(i - 1) * 0.19, 0.46 + r * 0.1, 0.075]));
  g.add(box(ctx, "#D9644F", [0.12, 0.08, 0.05], [-0.25, 0.31, 0.075]));
  g.add(box(ctx, C.green, [0.12, 0.08, 0.05], [0.25, 0.31, 0.075]));
  g.add(box(ctx, C.lit, [0.2, 0.28, 0.03], [0, 0.11, 0.07], { emissive: true }));
  // The card, standing in the slot: stripe, chip and number.
  g.add(box(ctx, ctx.accent, [0.52, 0.34, 0.035], [0, 1.15, -0.05]));
  g.add(box(ctx, "#E8C56A", [0.09, 0.07, 0.02], [-0.16, 1.33, -0.027]));
  g.add(box(ctx, C.trim, [0.3, 0.025, 0.02], [0.02, 1.25, -0.027]));
  // Receipt out of the back, folding over the edge.
  g.add(box(ctx, C.trim, [0.36, 0.2, 0.02], [0, 1.15, -0.24]));
  // A dish of change out front.
  g.add(cyl(ctx, C.metal, 0.12, 0.09, 0.04, 10, [0.56, 0.05, 0.34]));
  for (const [x, z, y] of [[0.53, 0.33, 0.082], [0.59, 0.36, 0.086]]) g.add(cyl(ctx, "#E8C56A", 0.04, 0.04, 0.02, 10, [x, y, z]));
  g.add(shrub(ctx, [-0.6, 0.04, 0.34], 0.1));
  return { group: g, height: 1.49 };
};
