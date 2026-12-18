import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { PREVIEW_FACING, groundsFor } from "./grounds";
import { makeCtx } from "./kit/common";
import { STYLES } from "./styles";

type Tri = { color: string; y: number; p: number[] };

/** Every flat, upward-facing triangle in a model. */
function flatTops(root: THREE.Object3D): Tri[] {
  const out: Tri[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const pos = geo.getAttribute("position");
    const v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < pos.count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(pos, i + k).applyMatrix4(m.matrixWorld));
      const up = (v[1].z - v[0].z) * (v[2].x - v[0].x) - (v[1].x - v[0].x) * (v[2].z - v[0].z);
      const flat = Math.max(...v.map((p) => p.y)) - Math.min(...v.map((p) => p.y)) < 1e-4;
      if (flat && up > 1e-7) {
        const color = (m.material as THREE.MeshStandardMaterial).color.getHexString();
        out.push({ color, y: v[0].y, p: v.flatMap((p) => [p.x, p.z]) });
      }
    }
  });
  return out;
}

const inside = (t: Tri, x: number, z: number): boolean => {
  const [ax, az, bx, bz, cx, cz] = t.p;
  const s = (px: number, pz: number, qx: number, qz: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  const a = s(ax, az, bx, bz);
  const b = s(bx, bz, cx, cz);
  const c = s(cx, cz, ax, az);
  return (a > 0 && b > 0 && c > 0) || (a < 0 && b < 0 && c < 0);
};

/** Places where the two topmost surfaces are different colors at (nearly) the same height: they flicker. */
function flickers(root: THREE.Object3D): string[] {
  const tops = flatTops(root);
  const found = new Set<string>();
  for (let x = -1.4; x <= 1.4; x += 0.023) {
    for (let z = -1.4; z <= 1.4; z += 0.023) {
      const here = tops.filter((t) => inside(t, x, z)).sort((a, b) => b.y - a.y);
      const under = here.find((t) => t.color !== here[0].color);
      if (under && here[0].y - under.y < 0.005) found.add(`#${here[0].color} over #${under.color} at y=${here[0].y.toFixed(3)}`);
    }
  }
  return [...found];
}

describe("clubhouse grounds", () => {
  const ctx = makeCtx("#E5694F", false);
  for (const style of STYLES.clubhouse) {
    it.each(groundsFor("clubhouse").map((g) => [g.label, g] as const))(`${style.label} + %s has no flickering layers`, (_, g) => {
      const root = new THREE.Group();
      root.add(style.build(ctx).group, g.build(ctx, PREVIEW_FACING));
      expect(flickers(root)).toEqual([]);
    });
  }
});

describe("one-off building types", () => {
  const ctx = makeCtx("#E5694F", false);
  for (const type of ["batting", "laboratory", "dental", "camera", "stage", "arcade", "ship", "reader", "soccer"] as const) {
    it(`${type} has no flickering layers`, () => {
      expect(flickers(STYLES[type][0].build(ctx).group)).toEqual([]);
    });

    it(`${type} reports its real height and fits its lot`, () => {
      const { group, height } = STYLES[type][0].build(ctx);
      const bounds = new THREE.Box3().setFromObject(group, true);
      expect(Math.abs(bounds.max.y - height)).toBeLessThan(0.12);
      expect(Math.max(-bounds.min.x, bounds.max.x, -bounds.min.z, bounds.max.z)).toBeLessThan(1);
    });
  }
});

describe("every building with every grounds", { timeout: 30000 }, () => {
  const ctx = makeCtx("#E5694F", false);
  for (const type of Object.keys(STYLES) as (keyof typeof STYLES)[]) {
    if (type === "clubhouse") continue;
    for (const style of STYLES[type]) {
      for (const g of groundsFor(type)) {
        if (g.id === "none") continue;
        it(`${type} ${style.label} + ${g.label} has no flickering layers`, () => {
          const root = new THREE.Group();
          root.add(style.build(ctx).group, g.build(ctx, PREVIEW_FACING));
          expect(flickers(root)).toEqual([]);
        });
      }
    }
  }
});
