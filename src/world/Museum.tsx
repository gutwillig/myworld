import { memo, useEffect, useMemo, useRef, useState } from "react";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BuildingMesh } from "@/buildings/BuildingMesh";
import { hexToWorld } from "@/grid/hex";
import { OLD_TOWN_ANCHOR } from "@/grid/layout";
import { HUB_FOCUS } from "@/grid/plaza";
import { groundHeight, terrainProfile } from "@/grid/terrainProfile";
import { museumSwoop, useMuseum } from "@/museum/state";
import type { World } from "@/store/types";
import { wasDrag } from "./dragState";
import { useFx } from "./fx";
import { BUILDING_SCALE } from "./PlacedBuilding";
import { SceneLabel, setLabelsHidden } from "./SceneLabel";
import styles from "./signs.module.css";

/** A touch bigger than a normal building so it reads as a civic place. */
export const MUSEUM_SCALE = BUILDING_SCALE * 1.22;
const PAD_R = 1.08;
const ACCENT = "#E5694F";

const flat = (g: THREE.BufferGeometry) => {
  g.rotateX(-Math.PI / 2);
  return g;
};
const DISC = flat(new THREE.CircleGeometry(PAD_R, 40));
const RIM = flat(new THREE.RingGeometry(PAD_R - 0.06, PAD_R, 40));
const HOVER = flat(new THREE.RingGeometry(PAD_R + 0.05, PAD_R + 0.14, 44));
const m = (color: string) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.95 });
const PAVE = m("#E4DDCD");
const PAVE_RIM = m("#CFC6B2");
const POLE = m("#6E4A33");
const BANNER = m(ACCENT);
const CREAM = m("#FBF8F1");
const DOOR = m("#2E4A3B");
/** The gallery's plaster, glowing through the open doors; the camera flies into it as the gallery fades up. */
const INSIDE = new THREE.MeshBasicMaterial({ color: "#F5EDDC", toneMapped: false });
/** Where the temple's doorway is, in the building's own units. */
export const DOORWAY = { y: 0.17, z: 0.176, w: 0.2, h: 0.32 };

/** The one building past work lives in. Click it to walk inside the gallery. */
export const Museum = memo(function Museum({
  world,
  count,
  interactive,
}: {
  world: World;
  count: number;
  interactive: boolean;
}) {
  const pos = useMemo(() => {
    const w = hexToWorld(OLD_TOWN_ANCHOR);
    return new THREE.Vector3(w.x, groundHeight(terrainProfile(world.terrain), w.x, w.z) + 0.07, w.z);
  }, [world.terrain]);
  const [height, setHeight] = useState<number>(1.2);
  const [hovered, setHovered] = useState<boolean>(false);
  const hoverMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false }),
    [],
  );
  const ring = useRef<THREE.Mesh>(null);
  const banners = useRef<THREE.Mesh[]>([]);
  const busy = useMuseum((s) => s.phase !== "off");
  const hushed = useMuseum((s) => s.phase === "entering" || s.phase === "inside");
  const leaves = useRef<THREE.Group[]>([]);

  // The town's name signs would crowd the swoop.
  useEffect(() => {
    if (!hushed) return;
    setLabelsHidden(true);
    // Back once the camera has pulled away from the steps.
    return () => void window.setTimeout(() => {
      const { phase } = useMuseum.getState();
      if (phase !== "entering" && phase !== "inside") setLabelsHidden(false);
    }, 900);
  }, [hushed]);
  // Out of the way while the tour spotlights another building.
  const spotlit = useFx((s) => !!s.tourId);

  useFrame(({ clock }, dt) => {
    const fx = useFx.getState();
    const want = hovered && !busy && !fx.moving ? 0.85 : 0;
    hoverMat.opacity += (want - hoverMat.opacity) * Math.min(1, dt * 10);
    if (ring.current) {
      ring.current.visible = hoverMat.opacity > 0.01;
      ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.015);
    }
    const open = THREE.MathUtils.smootherstep(museumSwoop.t, 0.56, 0.86) * 1.6;
    leaves.current.forEach((l, i) => {
      l.rotation.y = i ? open : -open;
    });
    banners.current.forEach((b, i) => {
      b.rotation.y = Math.sin(clock.elapsedTime * 1.6 + i * 1.3) * 0.12;
    });
  });

  const canEnter = () => {
    const fx = useFx.getState();
    return interactive && !busy && !wasDrag() && !fx.placement && !fx.moving;
  };
  const enter = (e?: ThreeEvent<MouseEvent>) => {
    if (!canEnter()) return;
    e?.stopPropagation();
    setHovered(false);
    document.body.style.cursor = "";
    useMuseum.getState().enter();
  };
  const over = () => {
    if (!interactive || busy) return;
    setHovered(true);
    document.body.style.cursor = "zoom-in";
  };
  const out = () => {
    setHovered(false);
    if (!useFx.getState().moving) document.body.style.cursor = "";
  };
  const inPlaza = useFx((s) => s.plazaId === HUB_FOCUS.old);

  return (
    <group position={pos}>
      <group onClick={enter} onPointerOver={over} onPointerOut={out}>
        <mesh geometry={DISC} material={PAVE} receiveShadow />
        <group scale={MUSEUM_SCALE}>
          <BuildingMesh type="exchange" style="temple" accent={ACCENT} onHeight={setHeight} />
          <mesh position={[0, DOORWAY.y + DOORWAY.h / 2, DOORWAY.z + 0.002]} material={INSIDE}>
            <planeGeometry args={[DOORWAY.w, DOORWAY.h]} />
          </mesh>
          {[-1, 1].map((s, i) => (
            <group
              key={s}
              ref={(el) => {
                if (el) leaves.current[i] = el;
              }}
              position={[(s * DOORWAY.w) / 2, DOORWAY.y + DOORWAY.h / 2, DOORWAY.z + 0.012]}
            >
              <mesh position-x={(-s * DOORWAY.w) / 4} material={DOOR}>
                <boxGeometry args={[DOORWAY.w / 2 - 0.002, DOORWAY.h, 0.012]} />
              </mesh>
              <mesh position={[-s * (DOORWAY.w / 2 - 0.018), 0, 0.01]} material={BANNER}>
                <boxGeometry args={[0.008, 0.06, 0.01]} />
              </mesh>
            </group>
          ))}
        </group>
        {/* Two banners flank the steps, like a museum's current-show flags. */}
        {[-1, 1].map((s, i) => (
          <group key={s} position={[s * 0.56, 0, 0.84]}>
            <mesh position-y={0.42} material={POLE} castShadow>
              <cylinderGeometry args={[0.018, 0.022, 0.84, 6]} />
            </mesh>
            <mesh position-y={0.85} material={CREAM}>
              <sphereGeometry args={[0.03, 8, 6]} />
            </mesh>
            <mesh
              ref={(el) => {
                if (el) banners.current[i] = el;
              }}
              position={[0, 0.6, 0]}
              material={BANNER}
              castShadow
            >
              <boxGeometry args={[0.16, 0.36, 0.012]} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh geometry={RIM} material={PAVE_RIM} position-y={0.004} />
      <mesh ref={ring} geometry={HOVER} material={hoverMat} position-y={0.006} visible={false} />
      {!busy && !spotlit && (
        <SceneLabel position={[0, height * MUSEUM_SCALE + 0.32, 0]} zIndex={hovered ? 25 : 20} interactive={interactive}>
          <button
            type="button"
            className={[styles.sign, styles.signPop, hovered ? styles.signHover : ""].join(" ")}
            tabIndex={interactive ? 0 : -1}
            onPointerEnter={over}
            onPointerLeave={out}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive || busy) return;
              setHovered(false);
              useMuseum.getState().enter();
            }}
          >
            <span className={styles.signName}>Museum</span>
            <span className={styles.signMeta} aria-hidden={!hovered}>
              <span className={styles.signLine}>{`${count} ${count === 1 ? "piece" : "pieces"} of past work`}</span>
              <span className={styles.signHint}>{inPlaza ? "Click to step inside" : "Click to visit the museum"}</span>
            </span>
          </button>
        </SceneLabel>
      )}
    </group>
  );
});
