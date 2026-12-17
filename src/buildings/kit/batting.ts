import { C, blob, box, cyl, group, lotPad, prism, roundel, type KitBuilder } from "./common";

const NET = "#5F6E68";
const ASH = "#D9A871";

/** Batting cage: netted lane with a pitching machine, gear hut and a giant bat out back. */
export const batting: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9));
  // Turf lane with a dirt batter's end.
  g.add(box(ctx, C.green, [1.06, 0.02, 0.6], [0, 0.05, 0.18]));
  g.add(box(ctx, "#C99A6B", [0.34, 0.02, 0.48], [-0.31, 0.056, 0.18]));
  g.add(cyl(ctx, C.trim, 0.06, 0.06, 0.012, 5, [-0.31, 0.076, 0.18]));
  for (const z of [0.03, 0.33]) g.add(box(ctx, C.trim, [0.22, 0.008, 0.018], [-0.31, 0.076, z]));
  // Pitching machine, and a pitch on its way.
  g.add(box(ctx, C.metal, [0.1, 0.14, 0.1], [0.36, 0.07, 0.18]));
  g.add(box(ctx, C.trim, [0.18, 0.08, 0.06], [0.34, 0.21, 0.18]));
  for (const z of [0.125, 0.235]) g.add(roundel(ctx, C.dark, 0.07, [0.29, 0.25, z]));
  g.add(blob(ctx, C.trim, 0.03, [0.06, 0.25, 0.18]));
  // Cage: posts, top rails, then a coarse net on the sides, ends and roof.
  const top = 0.56;
  for (const x of [-0.53, 0, 0.53]) {
    for (const z of [-0.12, 0.48]) g.add(box(ctx, C.metal, [0.034, top - 0.05, 0.034], [x, 0.05, z]));
    g.add(box(ctx, C.metal, [0.03, 0.03, 0.566], [x, top - 0.032, 0.18]));
  }
  for (const z of [-0.12, 0.48]) {
    g.add(box(ctx, C.metal, [1.094, 0.036, 0.036], [0, top, z]));
    for (const y of [0.22, 0.38]) g.add(box(ctx, NET, [1.06, 0.007, 0.007], [0, y, z]));
    for (const x of [-0.4, -0.265, -0.13, 0.13, 0.265, 0.4]) g.add(box(ctx, NET, [0.008, top - 0.05, 0.008], [x, 0.05, z]));
  }
  for (const x of [-0.53, 0.53]) {
    for (const y of [0.22, 0.38]) g.add(box(ctx, NET, [0.007, 0.007, 0.6], [x, y, 0.18]));
    for (const z of [0.03, 0.18, 0.33]) g.add(box(ctx, NET, [0.008, top - 0.05, 0.008], [x, 0.05, z]));
  }
  for (const x of [-0.4, -0.265, -0.13, 0.13, 0.265, 0.4]) g.add(box(ctx, NET, [0.008, 0.008, 0.6], [x, top + 0.004, 0.18]));
  for (const z of [0.03, 0.18, 0.33]) g.add(box(ctx, NET, [1.06, 0.007, 0.007], [0, top + 0.008, z]));
  // Gear hut.
  g.add(box(ctx, C.wall, [0.6, 0.56, 0.3], [-0.2, 0.05, -0.38]));
  g.add(prism(ctx, ctx.accent, [[-0.2, 0], [0.2, 0], [0, 0.2]], 0.7, [-0.2, 0.61, -0.38]));
  g.add(box(ctx, C.glass, [0.02, 0.18, 0.14], [0.105, 0.3, -0.38]));
  // Giant bat, handle down: knob, accent grip, taper, barrel.
  const [bx, bz] = [0.42, -0.4];
  g.add(cyl(ctx, C.stone, 0.15, 0.17, 0.07, 9, [bx, 0.05, bz]));
  g.add(cyl(ctx, ASH, 0.085, 0.085, 0.05, 10, [bx, 0.12, bz]));
  g.add(cyl(ctx, ctx.accent, 0.052, 0.052, 0.4, 10, [bx, 0.17, bz]));
  g.add(cyl(ctx, ASH, 0.12, 0.048, 0.42, 10, [bx, 0.57, bz]));
  g.add(cyl(ctx, ASH, 0.125, 0.12, 0.4, 10, [bx, 0.99, bz]));
  g.add(cyl(ctx, ASH, 0.07, 0.125, 0.06, 10, [bx, 1.39, bz]));
  return { group: g, height: 1.45 };
};
