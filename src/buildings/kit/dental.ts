import * as THREE from "three";
import { C, box, cyl, group, lotPad, mesh, shrub, type KitBuilder } from "./common";

const TOOTH = "#E8E6DF";
const MINT = "#A9D8CF";

/** Dentist: a mint office with a giant tooth on the roof and a giant toothbrush beside it. */
export const dental: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9), box(ctx, MINT, [0.92, 0.46, 0.7], [-0.06, 0.05, -0.08]));
  g.add(box(ctx, C.trim, [0.98, 0.05, 0.76], [-0.06, 0.51, -0.08]));
  g.add(box(ctx, C.lit, [0.2, 0.28, 0.03], [-0.26, 0.05, 0.275], { emissive: true }));
  g.add(box(ctx, C.glass, [0.36, 0.2, 0.03], [0.12, 0.13, 0.275]));
  for (const z of [-0.24, 0.08]) g.add(box(ctx, C.glass, [0.03, 0.18, 0.18], [0.4, 0.16, z]));
  // Striped awning.
  for (let i = 0; i < 7; i++) {
    const s = box(ctx, i % 2 ? C.trim : ctx.accent, [0.118, 0.025, 0.2], [-0.414 + i * 0.118, 0.37, 0.34]);
    s.rotation.x = 0.35;
    g.add(s);
  }
  // Tooth: a chunky molar outline with two roots, turned toward the camera.
  const t = new THREE.Shape();
  t.moveTo(0, 0.3);
  t.quadraticCurveTo(0.07, 0.3, 0.1, 0.12);
  t.quadraticCurveTo(0.13, 0, 0.18, 0);
  t.quadraticCurveTo(0.25, 0.02, 0.25, 0.24);
  t.quadraticCurveTo(0.26, 0.36, 0.33, 0.5);
  t.quadraticCurveTo(0.4, 0.78, 0.2, 0.8);
  t.quadraticCurveTo(0.1, 0.8, 0, 0.73);
  t.quadraticCurveTo(-0.1, 0.8, -0.2, 0.8);
  t.quadraticCurveTo(-0.4, 0.78, -0.33, 0.5);
  t.quadraticCurveTo(-0.26, 0.36, -0.25, 0.24);
  t.quadraticCurveTo(-0.25, 0.02, -0.18, 0);
  t.quadraticCurveTo(-0.13, 0, -0.1, 0.12);
  t.quadraticCurveTo(-0.07, 0.3, 0, 0.3);
  const geo = new THREE.ExtrudeGeometry(t, { depth: 0.16, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 2, curveSegments: 5 });
  geo.translate(0, 0.05, -0.08);
  const tooth = mesh(geo, ctx.mat(TOOTH, { emissive: true }));
  tooth.position.set(-0.04, 0.55, -0.08);
  tooth.rotation.y = Math.PI / 5;
  g.add(tooth);
  // Toothbrush, bristles up and facing the tooth.
  const [bx, bz] = [-0.68, 0.1];
  g.add(cyl(ctx, C.stone, 0.1, 0.12, 0.05, 9, [bx, 0.05, bz]));
  g.add(box(ctx, ctx.accent, [0.06, 0.72, 0.09], [bx, 0.1, bz]));
  g.add(box(ctx, ctx.accent, [0.06, 0.3, 0.13], [bx, 0.82, bz]));
  for (let i = 0; i < 3; i++) g.add(box(ctx, i === 1 ? "#8CC7E0" : C.trim, [0.1, 0.085, 0.11], [bx + 0.075, 0.84 + i * 0.088, bz]));
  g.add(shrub(ctx, [0.6, 0.04, 0.36], 0.11));
  return { group: g, height: 1.5 };
};
