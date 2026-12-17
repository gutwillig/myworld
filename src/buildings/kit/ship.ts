import * as THREE from "three";
import { C, box, cyl, group, lotPad, mesh, patch, roundel, type KitBuilder } from "./common";

const WATER = "#6FB7C4";
const FOAM = "#E4F3F4";
const HULL = "#3F5878";

/** Cruise ship: a chubby liner on its own patch of sea, with stacked decks and two funnels. */
export const ship: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.92), patch(ctx, WATER, 0.86, [0, 0.05, 0], 1, 1, 0.03, 16));
  // Hull slice seen from above, pointed at +x.
  const hull = (color: string, len: number, half: number, h: number, y: number) => {
    const s = new THREE.Shape();
    s.moveTo(-len * 0.88, -half * 0.8);
    s.lineTo(-len * 0.74, -half);
    s.lineTo(len * 0.35, -half);
    s.quadraticCurveTo(len * 0.8, -half * 0.8, len, 0);
    s.quadraticCurveTo(len * 0.8, half * 0.8, len * 0.35, half);
    s.lineTo(-len * 0.74, half);
    s.lineTo(-len * 0.88, half * 0.8);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 });
    geo.rotateX(-Math.PI / 2);
    const m = mesh(geo, ctx.mat(color));
    m.position.y = y;
    return m;
  };
  const foam = hull(FOAM, 0.82, 0.33, 0.015, 0.08);
  foam.castShadow = false;
  g.add(foam);
  g.add(hull(HULL, 0.72, 0.26, 0.2, 0.08));
  g.add(hull(ctx.accent, 0.745, 0.272, 0.05, 0.28));
  g.add(hull(C.trim, 0.73, 0.265, 0.08, 0.33));
  for (let i = 0; i < 6; i++) g.add(roundel(ctx, "#D7EEF2", 0.03, [-0.48 + i * 0.14, 0.2, 0.252]));
  // Decks with window bands.
  [
    [0.92, 0.4, -0.1],
    [0.76, 0.34, -0.12],
    [0.56, 0.28, -0.14],
  ].forEach(([w, d, x], i) => {
    const y = 0.41 + i * 0.15;
    g.add(box(ctx, C.trim, [w, 0.12, d], [x, y, 0]));
    g.add(box(ctx, C.glass, [w + 0.012, 0.05, d + 0.012], [x, y + 0.04, 0]));
    g.add(box(ctx, C.trim, [w + 0.04, 0.03, d + 0.04], [x, y + 0.12, 0]));
  });
  // Lifeboats.
  for (let i = 0; i < 3; i++) g.add(box(ctx, "#F0953F", [0.15, 0.05, 0.05], [-0.4 + i * 0.26, 0.45, 0.235]));
  // Funnels, raked back.
  for (const x of [-0.28, 0.0]) {
    const f = group(
      cyl(ctx, ctx.accent, 0.085, 0.095, 0.22, 10, [0, 0, 0]),
      cyl(ctx, C.trim, 0.088, 0.088, 0.05, 10, [0, 0.12, 0]),
      cyl(ctx, C.dark, 0.085, 0.085, 0.05, 10, [0, 0.22, 0]),
    );
    f.position.set(x, 0.84, 0);
    f.rotation.z = 0.14;
    g.add(f);
  }
  // Bridge and pool deck at the front.
  g.add(box(ctx, C.glass, [0.03, 0.05, 0.2], [0.38, 0.47, 0]));
  g.add(cyl(ctx, WATER, 0.06, 0.06, 0.012, 10, [0.48, 0.41, 0]));
  return { group: g, height: 1.16 };
};
