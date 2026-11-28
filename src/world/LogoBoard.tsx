import { memo, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { C, fadeColor, getMaterial } from "@/buildings/kit/common";

/** Board size and lift, in building units (inside the building's scaled group). */
const H = 0.22;
const MIN_W = 0.22;
const MAX_W = 0.7;
const DEPTH = 0.04;
const LIFT = 0.07;
/** Wooden frame around the face. */
const FRAME = 0.018;
const POST = 0.026;
/** Leans back a touch, like a sign pushed into soft ground. */
const LEAN = -0.07;

/** Centred in front of the door (buildings face +z), standing on the paved lot (top at y 0.05). */
const PAD_TOP = 0.05;
const SPOT: [number, number, number] = [0, PAD_TOP, 0.66];
/** A slight turn toward the default camera (azimuth 45°) so the face reads head-on. */
const DIR = Math.PI / 12;

const noRay = () => null;

type Props = {
  logo: string;
  /** The logo image's own background colour; the board takes it so the two blend. */
  bg?: string;
  faded?: boolean;
};

/**
 * A wooden yard sign on the paved lot, centred in front of the building, sized to its logo. Built from the
 * building kit's materials so it takes the same light, shadow and Old Town fade as the buildings.
 */
export const LogoBoard = memo(function LogoBoard({ logo, bg, faded = false }: Props) {
  const [loaded, setLoaded] = useState<{ logo: string; aspect: number } | null>(null);
  const texture = useMemo(() => {
    const t = new THREE.TextureLoader().load(logo, (tex) => {
      const img = tex.image as { width?: number; height?: number } | undefined;
      setLoaded({ logo, aspect: img?.width && img?.height ? img.width / img.height : 1 });
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [logo]);
  useEffect(() => () => texture.dispose(), [texture]);

  // Face and logo are lit like the walls (no glowing white), and fade with past buildings.
  const faceColor = bg ?? C.trim;
  const faceMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: faded ? fadeColor(faceColor) : faceColor, roughness: 0.9, metalness: 0 }),
    [faceColor, faded],
  );
  const logoMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        opacity: faded ? 0.6 : 1,
        roughness: 0.9,
        metalness: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [texture, faded],
  );
  useEffect(() => () => faceMat.dispose(), [faceMat]);
  useEffect(() => () => logoMat.dispose(), [logoMat]);

  // Nothing until this logo's texture has loaded and its shape is known.
  if (!loaded || loaded.logo !== logo) return null;

  // Board follows the image's shape (clamped); the logo fills the face inside the frame.
  const aspect = loaded.aspect;
  const W = THREE.MathUtils.clamp(H * aspect, MIN_W, MAX_W);
  const faceW = W - 2 * FRAME;
  const faceH = H - 2 * FRAME;
  // Only when the width is clamped does the image not match the face; then fit it, the face colour fills the rest.
  const lw = Math.min(faceW, faceH * aspect);
  const lh = lw / aspect;
  const postX = W / 2 - POST * 0.9;

  const wood = getMaterial(C.wood, faded);
  const woodDark = getMaterial(C.woodDark, faded);
  const stone = getMaterial(C.stone, faded);

  return (
    <group position={SPOT} rotation-y={DIR}>
      {/* Posts run from the ground up behind the board, so it hangs on them. */}
      {[-postX, postX].map((x) => (
        <group key={x}>
          <mesh position={[x, (LIFT + H + 0.03) / 2, -DEPTH / 2 - POST / 2]} material={woodDark} raycast={noRay} castShadow receiveShadow>
            <boxGeometry args={[POST, LIFT + H + 0.03, POST]} />
          </mesh>
          <mesh position={[x, 0.008, -DEPTH / 2 - POST / 2]} material={stone} raycast={noRay} receiveShadow>
            <boxGeometry args={[POST * 2.2, 0.016, POST * 2.2]} />
          </mesh>
        </group>
      ))}
      <group position={[0, LIFT + H / 2, 0]} rotation-x={LEAN}>
        {/* Frame */}
        <mesh material={wood} raycast={noRay} castShadow receiveShadow>
          <boxGeometry args={[W, H, DEPTH]} />
        </mesh>
        {/* Plank cap */}
        <mesh position={[0, H / 2 + 0.008, 0]} material={woodDark} raycast={noRay} castShadow receiveShadow>
          <boxGeometry args={[W + 0.03, 0.016, DEPTH + 0.02]} />
        </mesh>
        <mesh position={[0, 0, DEPTH / 2 + 0.001]} material={faceMat} raycast={noRay} receiveShadow>
          <planeGeometry args={[faceW, faceH]} />
        </mesh>
        <mesh position={[0, 0, DEPTH / 2 + 0.003]} material={logoMat} raycast={noRay} receiveShadow>
          <planeGeometry args={[lw, lh]} />
        </mesh>
      </group>
    </group>
  );
});
