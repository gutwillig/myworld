import * as THREE from "three";
import { C, blob, box, cyl, group, lotPad, mesh, roundel, type KitBuilder } from "./common";

const NIGHT = "#3B3F5C";
const CROWD = ["#E5694F", "#F2C14E", "#6F8FC9", "#B86A8F", "#5E9B5A", "#FBF8F1"];

/** Concert stage: an arched shell with a band, big speakers, colored lights and a little crowd. */
export const stage: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9), box(ctx, C.woodDark, [1.14, 0.14, 0.62], [0, 0.05, -0.24]));
  g.add(box(ctx, C.wood, [1.1, 0.02, 0.58], [0, 0.19, -0.24]));
  // Arched shells, each one smaller toward the back.
  const shell = (color: string, r: number, depth: number, z: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r, 0, Math.PI, false);
    s.absarc(0, 0, r - 0.07, Math.PI, 0, true);
    const m = mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 }), ctx.mat(color));
    m.scale.y = 1.35;
    m.position.set(0, 0.2, z);
    return m;
  };
  g.add(shell(ctx.accent, 0.57, 0.18, -0.12));
  g.add(shell(C.trim, 0.52, 0.18, -0.3));
  g.add(shell(ctx.accent, 0.47, 0.18, -0.48));
  const half = new THREE.Shape();
  half.absarc(0, 0, 0.42, 0, Math.PI, false);
  const back = mesh(new THREE.ExtrudeGeometry(half, { depth: 0.03, bevelEnabled: false, curveSegments: 12 }), ctx.mat(NIGHT));
  back.scale.y = 1.35;
  back.position.set(0, 0.2, -0.5);
  g.add(back);
  // Stage lights along the front arch.
  ["#F2C14E", "#8CC7E0", "#F1A7B5", "#8CC7E0", "#F2C14E"].forEach((c, i) => {
    const a = ((i + 1) / 6) * Math.PI;
    g.add(roundel(ctx, c, 0.04, [Math.cos(a) * 0.535, 0.2 + Math.sin(a) * 0.535 * 1.35, 0.07], { emissive: true }));
  });
  // Drum kit.
  g.add(roundel(ctx, C.trim, 0.11, [0.02, 0.32, -0.26]));
  g.add(roundel(ctx, ctx.accent, 0.075, [0.02, 0.32, -0.24]));
  g.add(cyl(ctx, ctx.accent, 0.06, 0.06, 0.07, 8, [-0.12, 0.34, -0.28]), cyl(ctx, ctx.accent, 0.06, 0.06, 0.07, 8, [0.16, 0.34, -0.28]));
  g.add(cyl(ctx, "#E3B04B", 0.07, 0.07, 0.012, 10, [0.26, 0.45, -0.26]));
  // Singer and mic.
  g.add(cyl(ctx, "#6F8FC9", 0.035, 0.055, 0.16, 7, [-0.06, 0.21, -0.02]), blob(ctx, "#E9B48C", 0.05, [-0.06, 0.42, -0.02]));
  g.add(cyl(ctx, C.metal, 0.008, 0.008, 0.18, 5, [0.0, 0.21, 0.03]), blob(ctx, C.dark, 0.025, [0.0, 0.4, 0.03]));
  // Speaker stacks.
  for (const x of [-0.66, 0.66]) {
    g.add(box(ctx, C.dark, [0.2, 0.56, 0.2], [x, 0.05, 0.02]));
    for (const y of [0.19, 0.45]) {
      g.add(roundel(ctx, C.metal, 0.075, [x, y, 0.125]));
      g.add(roundel(ctx, C.trim, 0.03, [x, y, 0.14]));
    }
  }
  // Crowd.
  for (let i = 0; i < 11; i++) {
    const row = i < 6 ? 0 : 1;
    const x = row ? -0.32 + (i - 6) * 0.16 : -0.42 + i * 0.165;
    const z = 0.36 + row * 0.18 + (i % 2) * 0.03;
    g.add(cyl(ctx, CROWD[i % CROWD.length], 0.03, 0.045, 0.11, 6, [x, 0.05, z]));
    g.add(blob(ctx, i % 3 ? "#E9B48C" : "#8A5A3C", 0.038, [x, 0.195, z]));
  }
  return { group: g, height: 1.05 };
};
