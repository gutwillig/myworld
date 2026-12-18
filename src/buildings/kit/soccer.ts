import * as THREE from "three";
import { C, box, cyl, group, lotPad, mesh, type KitBuilder } from "./common";

const GRASS = "#7DBB5E";
const GRASS_2 = "#8CC86C";
const LINE = "#FBF8F1";

/** Soccer field: a striped pitch with two goals, a little covered stand and a giant ball on a plinth. */
export const soccer: KitBuilder = (ctx) => {
  const g = group(lotPad(ctx, 0.92));
  const [w, d, z0] = [1.4, 0.8, 0.2];
  // Mown stripes.
  const n = 8;
  for (let i = 0; i < n; i++) g.add(box(ctx, i % 2 ? GRASS : GRASS_2, [w / n, 0.03, d], [-w / 2 + (i + 0.5) * (w / n), 0.05, z0]));
  // Lines, sitting just proud of the grass.
  const line = (sx: number, sz: number, x: number, z: number) => g.add(box(ctx, LINE, [sx, 0.008, sz], [x, 0.078, z0 + z]));
  const [hx, hz, t] = [w / 2 - 0.05, d / 2 - 0.05, 0.016];
  for (const s of [-1, 1]) {
    line(hx * 2 + t, t, 0, s * hz);
    line(t, hz * 2 - t, s * hx, 0);
    // Penalty box.
    line(t, 0.4, s * (hx - 0.2), 0);
    for (const e of [-1, 1]) line(0.2 - t, t, s * (hx - 0.1), e * 0.192);
  }
  line(t, hz * 2 - t, 0, 0);
  const ring = mesh(new THREE.TorusGeometry(0.13, 0.008, 4, 20), ctx.mat(LINE));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.081, z0);
  g.add(ring);
  // Goals: posts, bar and a loose net.
  for (const s of [-1, 1]) {
    const x = s * (hx + 0.005);
    for (const z of [-0.13, 0.13]) {
      g.add(box(ctx, LINE, [0.024, 0.2, 0.024], [x, 0.088, z0 + z]));
      const stay = box(ctx, "#C9CFC9", [0.01, 0.22, 0.01], [x + s * 0.045, 0.084, z0 + z]);
      stay.rotation.z = s * 0.4;
      g.add(stay);
    }
    g.add(box(ctx, LINE, [0.026, 0.024, 0.286], [x, 0.288, z0]));
  }
  // A kick-about: two players and the ball between them.
  for (const [x, z, shirt] of [[-0.2, 0.1, ctx.accent], [0.24, -0.1, "#4E7FB0"]] as const) {
    g.add(cyl(ctx, C.trim, 0.018, 0.018, 0.05, 5, [x, 0.08, z0 + z]));
    g.add(cyl(ctx, shirt, 0.022, 0.032, 0.07, 6, [x, 0.13, z0 + z]));
    g.add(mesh(new THREE.IcosahedronGeometry(0.024, 0), ctx.mat("#C98F66")).translateX(x).translateY(0.222).translateZ(z0 + z));
  }
  g.add(mesh(new THREE.IcosahedronGeometry(0.022, 0), ctx.mat(LINE)).translateX(-0.1).translateY(0.104).translateZ(z0 + 0.06));
  // Stand along the far touchline: three rows of seats under an accent roof.
  for (let r = 0; r < 3; r++) g.add(box(ctx, r % 2 ? C.trim : C.stone, [0.74, 0.07 * (r + 1), 0.09], [-0.2, 0.05, -0.3 - r * 0.09]));
  for (const x of [-0.53, 0.13]) g.add(box(ctx, C.metal, [0.03, 0.46, 0.03], [x, 0.05, -0.555]));
  const roof = box(ctx, ctx.accent, [0.84, 0.035, 0.4], [-0.2, 0.5, -0.42]);
  roof.rotation.x = -0.16;
  g.add(roof);
  // The giant ball.
  const [bx, by, bz, R] = [0.5, 0.45, -0.42, 0.27];
  g.add(cyl(ctx, C.stone, 0.17, 0.2, 0.15, 10, [bx, 0.05, bz]));
  const ball = new THREE.Group();
  ball.add(mesh(new THREE.IcosahedronGeometry(R, 2), ctx.mat(LINE)));
  const phi = (1 + Math.sqrt(5)) / 2;
  const up = new THREE.Vector3(0, 1, 0);
  for (const a of [-1, 1])
    for (const b of [-phi, phi])
      for (const v of [[0, a, b], [a, b, 0], [b, 0, a]]) {
        const dir = new THREE.Vector3(v[0], v[1], v[2]).normalize();
        const spot = mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.03, 5), ctx.mat(C.dark));
        spot.position.copy(dir).multiplyScalar(R - 0.008);
        spot.quaternion.setFromUnitVectors(up, dir);
        ball.add(spot);
      }
  ball.position.set(bx, by, bz);
  ball.rotation.set(0.35, 0.5, 0.1);
  g.add(ball);
  return { group: g, height: 0.73 };
};
