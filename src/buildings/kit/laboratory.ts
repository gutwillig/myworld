import * as THREE from "three";
import { C, blob, box, cyl, group, lotPad, mesh, roundel, shrub, type KitBuilder } from "./common";

const LAB = "#F7F5EF";
const SCOPE = "#4A5A63";
const GOO = "#7FCB6B";

/** Lab: a small white lab with a giant microscope on the roof, looking at a green germ. */
export const laboratory: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.9));
  // Building.
  g.add(box(ctx, LAB, [1.04, 0.36, 0.74], [0, 0.05, -0.06]));
  g.add(box(ctx, "#CFE3DE", [1.1, 0.05, 0.8], [0, 0.41, -0.06]));
  g.add(box(ctx, C.lit, [0.2, 0.25, 0.03], [0, 0.05, 0.315], { emissive: true }));
  for (const x of [-0.32, 0.32]) g.add(box(ctx, C.glass, [0.24, 0.15, 0.03], [x, 0.16, 0.315]));
  for (const z of [-0.24, 0.1]) g.add(box(ctx, C.glass, [0.03, 0.15, 0.2], [0.52, 0.16, z]));
  // Microscope: foot, curved arm, stage.
  const roof = 0.46;
  g.add(box(ctx, SCOPE, [0.72, 0.08, 0.46], [-0.02, roof, -0.06]));
  const arm = mesh(new THREE.TorusGeometry(0.4, 0.07, 6, 12, Math.PI), ctx.mat(SCOPE));
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.0, roof + 0.5, -0.06);
  g.add(arm);
  g.add(box(ctx, SCOPE, [0.56, 0.05, 0.4], [0.04, roof + 0.27, -0.06]));
  g.add(cyl(ctx, C.lit, 0.07, 0.1, 0.1, 10, [0.06, roof + 0.08, -0.06], { emissive: true }));
  // Slide with a germ on it.
  g.add(box(ctx, "#D7EEF2", [0.36, 0.02, 0.2], [0.1, roof + 0.32, -0.04]));
  g.add(blob(ctx, GOO, 0.075, [0.12, roof + 0.365, -0.02], 0.7));
  // Tube: eyepiece, barrel and lens, leaning back over the arm.
  const tube = group(
    cyl(ctx, C.metal, 0.07, 0.045, 0.12, 10, [0, -0.36, 0]),
    cyl(ctx, C.trim, 0.12, 0.12, 0.06, 12, [0, -0.24, 0]),
    cyl(ctx, ctx.accent, 0.12, 0.12, 0.46, 12, [0, -0.18, 0]),
    cyl(ctx, C.trim, 0.125, 0.125, 0.05, 12, [0, 0.28, 0]),
    cyl(ctx, C.dark, 0.085, 0.085, 0.14, 12, [0, 0.33, 0]),
    cyl(ctx, C.dark, 0.12, 0.095, 0.06, 12, [0, 0.47, 0]),
  );
  tube.position.set(0.03, roof + 0.86, -0.06);
  tube.rotation.z = 0.3;
  g.add(tube);
  // Focus knob.
  g.add(roundel(ctx, ctx.accent, 0.11, [-0.36, roof + 0.42, 0.035]));
  g.add(roundel(ctx, C.trim, 0.05, [-0.36, roof + 0.42, 0.055]));
  // Bubbling flask by the door.
  g.add(cyl(ctx, GOO, 0.05, 0.12, 0.15, 10, [0.6, 0.05, 0.42]));
  g.add(cyl(ctx, "#D7EEF2", 0.04, 0.05, 0.12, 10, [0.6, 0.2, 0.42]));
  g.add(blob(ctx, GOO, 0.035, [0.6, 0.38, 0.42]));
  g.add(blob(ctx, GOO, 0.024, [0.64, 0.45, 0.41]));
  g.add(shrub(ctx, [-0.6, 0.04, 0.42], 0.1));
  return { group: g, height: 1.85 };
};
