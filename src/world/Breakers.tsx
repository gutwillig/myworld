import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { terrainProfile } from "@/grid/terrainProfile";
import type { Terrain } from "@/store/types";
import { SceneLabel } from "./SceneLabel";
import { calmByPier, loadSurf, surfRange, TYPICAL_FT, useSurf, waveHeight } from "./surf";
import signs from "./signs.module.css";

const WAVES = 3;
/** Seconds for one wave to roll from open water onto the sand. */
const ROLL = 9;
const REACH = 5.2;
const SPAN = 7.5;
const SEGS = 30;
/** Across a wave, sea side to shore side: how far along, how high, and how foamy. */
const SHAPE = [
  { d: 0.9, h: 0, foam: 0 },
  { d: 0.3, h: 0.7, foam: 0.1 },
  { d: 0, h: 1, foam: 1 },
  { d: -0.16, h: 0.45, foam: 0.75 },
  { d: -0.34, h: 0, foam: 0.35 },
];

function buildWave(): THREE.BufferGeometry {
  const n = (SEGS + 1) * SHAPE.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  const idx: number[] = [];
  const w = SHAPE.length;
  for (let i = 0; i < SEGS; i++)
    for (let k = 0; k < w - 1; k++) {
      const a = i * w + k;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  g.setIndex(idx);
  return g;
}

const smooth = THREE.MathUtils.smoothstep;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Waves rolling onto the beach, as big as they are at El Porto today. Hover the sea (or tap it) for the report. */
export const Breakers = memo(function Breakers({ terrain }: { terrain: Terrain }) {
  const profile = terrainProfile(terrain);
  const surf = useSurf((s) => s.surf);
  const size = waveHeight(surf?.ft ?? TYPICAL_FT);
  const geos = useMemo(() => Array.from({ length: WAVES }, buildWave), []);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const still = useMemo(calm, []);
  const tints = useMemo(() => ({ water: new THREE.Color(profile.waterDeep).lerp(new THREE.Color(profile.waterShallow), 0.45), foam: new THREE.Color("#FFFFFF") }), [profile]);
  const group = useRef<THREE.Group>(null);

  useEffect(loadSurf, []);

  const dir = profile.coastDir ?? { x: 0, z: 1 };
  useFrame(({ clock }) => {
    if (still) return;
    const tmp = new THREE.Color();
    geos.forEach((g, n) => {
      const t = (clock.elapsedTime / ROLL + n / WAVES) % 1;
      const pos = g.getAttribute("position") as THREE.BufferAttribute;
      const col = g.getAttribute("color") as THREE.BufferAttribute;
      // Slows as it reaches the shallows; swells up, breaks, then slides out flat over the sand.
      const out = REACH * (1 - t) ** 1.35 - 0.35;
      const rise = smooth(t, 0, 0.6) * (1 - smooth(t, 0.76, 1));
      const fade = smooth(t, 0.02, 0.25) * (1 - smooth(t, 0.86, 1));
      const broken = smooth(t, 0.42, 0.75);
      for (let i = 0; i <= SEGS; i++) {
        const u = (i / SEGS - 0.5) * 2;
        const along = u * SPAN;
        // Each crest wobbles a little and tapers away at its ends.
        const bend = Math.sin(along * 0.7 + n * 2.1) * 0.22 + Math.sin(along * 1.9 + n) * 0.07 + u * u * 0.5;
        const end = 1 - smooth(Math.abs(u), 0.55, 1);
        for (let k = 0; k < SHAPE.length; k++) {
          const s = SHAPE[k];
          const c = profile.waterLine + out - bend + s.d * (0.75 + size);
          const j = i * SHAPE.length + k;
          pos.setXYZ(j, dir.x * c - dir.z * along, 0.03 + calmByPier(s.h * size * rise * (0.35 + 0.65 * end), -along), dir.z * c + dir.x * along);
          tmp.copy(tints.water).lerp(tints.foam, s.foam * (0.3 + 0.7 * broken));
          col.setXYZW(j, tmp.r, tmp.g, tmp.b, k === 0 ? 0 : fade * end * (k === SHAPE.length - 1 ? 0.5 * broken : 0.92));
        }
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    });
  });

  return (
    <group ref={group} position={[0, profile.waterY, 0]}>
      {!still &&
        geos.map((g, i) => (
          <mesh key={i} geometry={g} frustumCulled={false} renderOrder={2}>
            {/* Unlit, so the foam stays white on the shaded side. */}
            <meshBasicMaterial vertexColors transparent depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      {surf && <Report at={group} waterLine={profile.waterLine} dir={dir} text={surfRange(surf.ft)} seconds={surf.seconds} />}
    </group>
  );
});

/** The little surf report that appears over the sea. Listens on the canvas, so clicks still reach the town as before. */
function Report({ at, waterLine, dir, text, seconds }: { at: React.RefObject<THREE.Group>; waterLine: number; dir: { x: number; z: number }; text: string; seconds: number | null }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  // On phones the sea is right at the screen's edge, so the report leans inland.
  const phone = useThree((s) => s.size.width < 768);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane();
    const up = new THREE.Vector3(0, 1, 0);
    const origin = new THREE.Vector3();
    let timer: number | undefined;
    let down = { x: 0, y: 0 };
    const overSea = (e: PointerEvent): boolean => {
      if (!at.current || e.target !== el) return false;
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      ray.setFromCamera(ndc, camera);
      at.current.getWorldPosition(origin);
      plane.setFromNormalAndCoplanarPoint(up, origin);
      if (!ray.ray.intersectPlane(plane, hit)) return false;
      hit.sub(origin);
      const c = hit.x * dir.x + hit.z * dir.z;
      return c > waterLine + 0.2 && Math.hypot(hit.x, hit.z) < 15;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setOn(!e.buttons && overSea(e));
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setOn(false);
    };
    const press = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    // A tap, not the end of a pan: shows for a few seconds.
    const tap = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
      window.clearTimeout(timer);
      const sea = overSea(e);
      setOn(sea);
      if (sea) timer = window.setTimeout(() => setOn(false), 3500);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", tap);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointerup", tap);
    };
  }, [gl, camera, at, waterLine, dir.x, dir.z]);

  if (!on) return null;
  const c = waterLine + 1.6;
  return (
    <SceneLabel position={[dir.x * c, 0.9, dir.z * c]} zIndex={30} offsetX={phone ? 50 : 0}>
      <div className={signs.surf} role="status">
        <strong>{text}</strong>
        <span>{`El Porto today${seconds ? ` \u00b7 ${Math.round(seconds)}s apart` : ""}`}</span>
        <small>Forecast by Open-Meteo</small>
      </div>
    </SceneLabel>
  );
}
