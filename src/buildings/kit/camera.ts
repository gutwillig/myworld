import { C, box, cyl, group, lotPad, prism, roundel, shrub, type KitBuilder } from "./common";

const BODY = "#4B4F52";
const SILVER = "#D5D8D6";

/** Camera shop: the whole building is a camera, with a big lens out front. */
export const camera: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9), box(ctx, C.stone, [1.16, 0.06, 0.62], [0, 0.05, -0.12]));
  // Body: dark grip between silver plates, with an accent stripe.
  g.add(box(ctx, SILVER, [1.08, 0.1, 0.5], [0, 0.11, -0.12]));
  g.add(box(ctx, BODY, [1.1, 0.44, 0.52], [0, 0.21, -0.12]));
  g.add(box(ctx, ctx.accent, [1.12, 0.07, 0.54], [0, 0.65, -0.12]));
  g.add(box(ctx, SILVER, [1.08, 0.14, 0.5], [0, 0.72, -0.12]));
  // Viewfinder hump with the flash.
  g.add(prism(ctx, SILVER, [[-0.24, 0], [0.24, 0], [0.16, 0.2], [-0.16, 0.2]], 0.4, [0, 0.86, -0.12], Math.PI / 2));
  g.add(box(ctx, C.lit, [0.24, 0.11, 0.03], [0, 0.89, 0.085], { emissive: true }));
  // Shutter button and dials.
  g.add(cyl(ctx, C.metal, 0.11, 0.11, 0.05, 12, [0.38, 0.86, -0.12]));
  g.add(cyl(ctx, ctx.accent, 0.075, 0.075, 0.07, 12, [0.38, 0.91, -0.12]));
  g.add(cyl(ctx, BODY, 0.1, 0.1, 0.08, 10, [-0.38, 0.86, -0.12]));
  // Lens: stepped barrel, glass and a glint.
  const barrel = (color: string, r: number, depth: number, z: number) => {
    const m = cyl(ctx, color, r, r, depth, 18, [0, 0, 0]);
    m.rotation.x = Math.PI / 2;
    m.position.set(-0.06, 0.46, z + depth / 2);
    return m;
  };
  g.add(barrel(SILVER, 0.31, 0.1, 0.14));
  g.add(barrel(C.dark, 0.27, 0.16, 0.24));
  g.add(barrel(ctx.accent, 0.275, 0.03, 0.3));
  g.add(barrel("#5FA3C4", 0.2, 0.02, 0.4));
  g.add(barrel("#2F5F86", 0.12, 0.02, 0.42));
  g.add(roundel(ctx, "#E9F6FA", 0.045, [-0.15, 0.56, 0.43]));
  // Door in the grip.
  g.add(box(ctx, C.lit, [0.15, 0.3, 0.03], [0.41, 0.11, 0.15], { emissive: true }));
  g.add(shrub(ctx, [-0.64, 0.04, 0.34], 0.1));
  return { group: g, height: 1.1 };
};
