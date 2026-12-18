import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { routeAt, seaOffset } from "@/grid/archipelago";
import { approachAt, tripRoute } from "./Voyage";
import { hexToWorld } from "@/grid/hex";
import { useWorldStore } from "@/store/world";
import { dragState } from "./dragState";
import { FLY, arrivalFrame, clamp01, easeInOutCubic, travelFrame, useFx } from "./fx";
import { cameraFocus } from "./Voyage";
import { PLAZA_ZOOM, focusOf } from "@/grid/plaza";
import { OLD_TOWN_ANCHOR } from "@/grid/layout";
import { groundHeight, terrainProfile } from "@/grid/terrainProfile";
import { MUSEUM_TIMING, museumSwoop, stillMuseum, useMuseum } from "@/museum/state";
import { DOORWAY, MUSEUM_SCALE } from "./Museum";

/** How far out the map view is when the fly-in hands over to it (fraction of normal zoom). */
const LANDING_ZOOM = 0.55;
/** First-person field of view, and the near-flat one the pull-back ends on before the cut. */
const FP_FOV = 55;
const FLAT_FOV = 2.2;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** How far the camera pulls back mid-voyage (fraction of normal zoom). */
const SEA_ZOOM = 0.42;

const DEG = Math.PI / 180;
const ELEVATION = 35 * DEG;
const AZIMUTH = 45 * DEG;
const MAX_ORBIT = 30 * DEG;
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 1.6;
const SWEEP = 20 * DEG;
const SWEEP_SECONDS = 4;
const DISTANCE = 40;
/** World units that should fit across the shorter visible dimension at zoom 1. */
const FIT_W = 22.5;
const FIT_H = 16;
/** Tour framing: a low, near head-on look at the spotlit building. */
const TOUR_ELEVATION = 14 * DEG;
/** Docked tour panel width + its gap; the building centres in the space left of it. */
const TOUR_PANEL_PX = 504;
/** How far below screen centre the building sits (fraction of height), leaving room for its sign. */
const TOUR_DROP = 0.14;
/** On phones the bottom sheet covers the lower half, so the building sits above centre instead. */
const TOUR_DROP_PHONE = -0.1;
/** Extra zoom on a client building vs. the HQ itself. */
const TOUR_ZOOM_CLIENT = 1.9;
const TOUR_ZOOM_HQ = 0.9;

/**
 * The whole camera: fixed orthographic angle, scroll zoom 0.8–1.6, drag orbit ±30° that springs back,
 * a one-time 20° intro sweep, and a 10% nudge toward the selected building.
 */
export function CameraRig({ panelOpen }: { panelOpen: boolean }) {
  const { camera, gl, size } = useThree();
  const set = useThree((st) => st.set);
  const get = useThree((st) => st.get);
  /** The map camera. The fly-in borrows a perspective one, so hold on to this one. */
  const orthoCam = useRef(camera as THREE.OrthographicCamera);
  const persp = useMemo(() => new THREE.PerspectiveCamera(FP_FOV, 1, 0.3, 1000), []);
  const epoch = useWorldStore((s) => s.epoch);
  const state = useRef({
    zoom: 1,
    zoomTarget: 1,
    orbit: 0,
    orbitVel: 0,
    dragging: false,
    lastX: 0,
    downX: 0,
    downY: 0,
    introStart: performance.now(),
    target: new THREE.Vector3(),
    /** Where the camera was when the current trip began, so the departure starts from here. */
    travelFrom: null as THREE.Vector3 | null,
    travelZoom0: 1,
    lastWorld: "",
    /** 0..1 spring: 1 while a building's panel is open, so the camera can swoop in. */
    focus: 0,
    /** 0..1 spring: 1 while zoomed into a main-gig plaza. */
    plaza: 0,
    plazaX: 0,
    plazaZ: 0,
    plazaZoom: PLAZA_ZOOM,
    /** 0..1 spring: 1 while the tour spotlights a building. */
    tour: 0,
    tourZoom: 1,
    /** 0..1 spring: 1 while a plaza sub-building is spotlighted, driving the low tour angle. */
    tourLow: 0,
    /** Zoom factor from the fly-in; springs back to 1 if the visitor skips ahead. */
    arriveZoom: 1,
    /** The fly-in whose clock has been started on a drawn frame (loading can eat the first second). */
    arrivalSeen: null as object | null,
  });

  useEffect(() => {
    state.current.introStart = performance.now();
  }, [epoch]);

  useEffect(() => {
    const el = gl.domElement;
    const s = state.current;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      s.dragging = true;
      s.lastX = e.clientX;
      s.downX = e.clientX;
      s.downY = e.clientY;
      dragState.distance = 0;
      s.introStart = -1e9;
    };
    const onMove = (e: PointerEvent) => {
      if (!s.dragging) return;
      dragState.distance = Math.max(dragState.distance, Math.hypot(e.clientX - s.downX, e.clientY - s.downY));
      const dx = e.clientX - s.lastX;
      s.lastX = e.clientX;
      // Dragging a building or keepsake moves it, not the camera.
      const fx = useFx.getState();
      if (fx.press || fx.moving || fx.keepsakePress || fx.keepsakeMove) return;
      if (dragState.distance > 4) {
        const next = s.orbit - dx * 0.28 * DEG;
        // Rubber-band past the limit.
        s.orbit = Math.abs(next) > MAX_ORBIT ? Math.sign(next) * (MAX_ORBIT + (Math.abs(next) - MAX_ORBIT) * 0.25) : next;
        s.orbit = THREE.MathUtils.clamp(s.orbit, -MAX_ORBIT * 1.15, MAX_ORBIT * 1.15);
        el.style.cursor = "grabbing";
      }
    };
    const onUp = () => {
      if (!s.dragging) return;
      s.dragging = false;
      el.style.cursor = "";
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const next = THREE.MathUtils.clamp(s.zoomTarget * Math.exp(-e.deltaY * 0.0012), ZOOM_MIN, ZOOM_MAX);
      // Zooming out near minimum while in a plaza exits the plaza (threshold 0.95 for earlier trigger)
      const exitThreshold = ZOOM_MIN + 0.15;
      if (next <= exitThreshold && e.deltaY > 0) {
        const fx = useFx.getState();
        if (fx.plazaId && !fx.placement && !fx.moving) {
          fx.setPlaza(null);
          s.zoomTarget = 1; // Reset zoom to normal when exiting
          return;
        }
      }
      s.zoomTarget = next;
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const s = state.current;
    const cam = orthoCam.current;

    if (!s.dragging) {
      // Critically-damped-ish spring back to 0.
      const k = 60;
      const c = 2 * Math.sqrt(k) * 0.85;
      s.orbitVel += (-k * s.orbit - c * s.orbitVel) * dt;
      s.orbit += s.orbitVel * dt;
    } else {
      s.orbitVel = 0;
    }
    s.zoom += (s.zoomTarget - s.zoom) * Math.min(1, dt * 10);

    const introT = clamp01((performance.now() - s.introStart) / 1000 / SWEEP_SECONDS);
    const sweep = introT < 1 ? -SWEEP * (1 - easeInOutCubic(introT)) : 0;
    const az = AZIMUTH + s.orbit + sweep;

    // Target: home, lifted so the town sits above the text box, nudged 10% toward the selection.
    const { selectedId, travel, plazaId, tourId } = useFx.getState();
    const store = useWorldStore.getState();
    const sel = selectedId ? store.world.buildings.find((b) => b.id === selectedId) : undefined;
    const lean = { x: Math.sin(az) * 1.0, z: Math.cos(az) * 1.0 };
    const here = seaOffset(store.order.indexOf(store.currentId));
    const goal = new THREE.Vector3(here.x + lean.x, 0, here.z + lean.z);
    let seaZoom = 1;
    let snap = false;
    const gig = !travel ? focusOf(store.world, plazaId) : null;
    if (travel && plazaId) useFx.getState().setPlaza(null);
    if (gig) {
      s.plazaX = gig.x;
      s.plazaZ = gig.z;
      s.plazaZoom = gig.zoom;
    }
    // Slow, weighted ease in and out (~1.2s), no bounce.
    s.plaza += ((gig ? 1 : 0) - s.plaza) * Math.min(1, dt * 3);
    if (s.plaza < 0.001) s.plaza = 0;
    // Tour: spring toward a low, close look at the spotlit building (not while a page is open or at sea).
    const tourB = tourId && !sel && !travel ? store.world.buildings.find((b) => b.id === tourId) : undefined;
    const tourParent = tourB?.parentId ? store.world.buildings.find((b) => b.id === tourB.parentId) : undefined;
    const wantZoom = !tourB ? 1 : tourParent ? TOUR_ZOOM_CLIENT : tourB.id === gig?.gig?.id ? TOUR_ZOOM_HQ : 1;
    s.tour += ((tourB ? 1 : 0) - s.tour) * Math.min(1, dt * 3);
    if (s.tour < 0.001) s.tour = 0;
    s.tourZoom += (wantZoom - s.tourZoom) * Math.min(1, dt * 3);
    s.tourLow += ((tourB?.parentId ? 1 : 0) - s.tourLow) * Math.min(1, dt * 3);
    const elev = THREE.MathUtils.lerp(ELEVATION, TOUR_ELEVATION, easeInOutCubic(s.tourLow));
    if (!travel) s.travelFrom = null;
    if (travel) {
      // Up from wherever we were (home, or a peek) to sea level, follow the boat, then down onto the destination.
      if (!s.travelFrom) {
        s.travelFrom = s.target.clone();
        s.travelZoom0 = s.zoom;
      }
      const f = travelFrame(travel, performance.now());
      const from = seaOffset(store.order.indexOf(travel.fromId));
      const to = seaOffset(store.order.indexOf(travel.toId));
      const boat = routeAt(tripRoute(travel.fromId, travel.toId), f.boat).pos;
      const ax = THREE.MathUtils.lerp(s.travelFrom.x, boat.x, f.out);
      const az2 = THREE.MathUtils.lerp(s.travelFrom.z, boat.z, f.out);
      goal.set(THREE.MathUtils.lerp(ax, to.x + lean.x, f.back), 0, THREE.MathUtils.lerp(az2, to.z + lean.z, f.back));
      s.target.copy(goal);
      const outZoom = THREE.MathUtils.lerp(s.travelZoom0, SEA_ZOOM, f.out);
      seaZoom = THREE.MathUtils.lerp(outZoom, 1, f.back);
      if (f.done) {
        store.visit(travel.toId);
        useFx.getState().endTravel();
      }
    } else if (s.plaza > 0) {
      // Inside a plaza: aim at its center; when a piece is open, scoot the plaza clear of the panel.
      const p = easeInOutCubic(s.plaza);
      goal.x = THREE.MathUtils.lerp(goal.x, here.x + s.plazaX + lean.x * 0.12, p);
      goal.z = THREE.MathUtils.lerp(goal.z, here.z + s.plazaZ + lean.z * 0.12, p);
      s.focus += (0 - s.focus) * Math.min(1, dt * 5);
      if (tourB) {
        // Centre the building in the space beside the panel (above the sheet on phones), a little low.
        const t = easeInOutCubic(s.tour);
        const w = hexToWorld(tourB.hex);
        // Plaza clients stand at a spot around their lot's centre.
        if (tourB.parentId && tourB.spot) {
          w.x += tourB.spot.x;
          w.z += tourB.spot.z;
        }
        const px = Math.max(1e-3, cam.zoom);
        const phone = size.width < 768;
        const side = phone ? 0 : TOUR_PANEL_PX / 2 / px;
        const drop = (phone ? TOUR_DROP_PHONE : TOUR_DROP) * size.height / px / Math.cos(elev);
        goal.x = THREE.MathUtils.lerp(goal.x, here.x + w.x + Math.cos(az) * side, t);
        goal.z = THREE.MathUtils.lerp(goal.z, here.z + w.z - Math.sin(az) * side, t);
        goal.y = THREE.MathUtils.lerp(goal.y, drop, t);
      }
      if (sel && panelOpen) {
        const base = Math.min(size.width / FIT_W, size.height / FIT_H);
        const shift = 210 / (base * s.zoom * (1 + (s.plazaZoom - 1) * s.plaza));
        goal.x += Math.cos(az) * shift;
        goal.z += -Math.sin(az) * shift;
      }
    } else if (sel && panelOpen) {
      s.focus += (1 - s.focus) * Math.min(1, dt * 5);
      const w = hexToWorld(sel.hex);
      goal.x += w.x * (0.1 + 0.45 * s.focus);
      goal.z += w.z * (0.1 + 0.45 * s.focus);
      // Keep the town clear of the panel on the right.
      const rightX = Math.cos(az);
      const rightZ = -Math.sin(az);
      const base = Math.min(size.width / FIT_W, size.height / FIT_H);
      const shift = 210 / (base * s.zoom);
      goal.x += rightX * shift;
      goal.z += rightZ * shift;
    } else {
      s.focus += (0 - s.focus) * Math.min(1, dt * 5);
    }
    // A jump between worlds (first load) cuts straight there instead of gliding across the sea.
    if (s.lastWorld !== store.currentId) {
      if (!travel) snap = true;
      s.lastWorld = store.currentId;
    }
    if (snap) s.target.copy(goal);
    const arrival = travel ? null : useFx.getState().arrival;
    let fp: { p: number; a: ReturnType<typeof approachAt> } | null = null;
    if (arrival) {
      if (s.arrivalSeen !== arrival) {
        // Loading can eat the first second, so the clock starts on the first drawn frame.
        s.arrivalSeen = arrival;
        arrival.start = performance.now();
      }
      const f = arrivalFrame(arrival, performance.now());
      const terrain = store.world.terrain;
      const hand = approachAt(terrain, FLY.thirdPerson);
      const q = clamp01((f.p - FLY.thirdPerson) / (1 - FLY.thirdPerson));
      // Map view: frame the plane and the island together, then settle onto the town as it lands.
      const plane = f.p < FLY.thirdPerson ? hand : approachAt(terrain, f.p);
      const blend = 0.55 + 0.45 * easeInOutCubic(q);
      s.target.set(THREE.MathUtils.lerp(here.x + plane.x, goal.x, blend), 0, THREE.MathUtils.lerp(here.z + plane.z, goal.z, blend));
      s.arriveZoom = THREE.MathUtils.lerp(LANDING_ZOOM, 1, easeInOutCubic(q));
      s.introStart = -1e9;
      if (f.p < FLY.thirdPerson) fp = { p: f.p, a: approachAt(terrain, f.p) };
      if (f.done) useFx.getState().endArrival(true);
    } else {
      s.arriveZoom += (1 - s.arriveZoom) * Math.min(1, dt * 3);
    }
    seaZoom *= s.arriveZoom;
    if (!travel && !arrival) {
      const moving = s.plaza > 0.002 && s.plaza < 0.995;
      s.target.lerp(goal, Math.min(1, dt * (moving ? 2.4 : 4)));
    }
    cameraFocus.copy(s.target);

    cam.position.set(
      s.target.x + Math.sin(az) * Math.cos(elev) * DISTANCE,
      s.target.y + Math.sin(elev) * DISTANCE,
      s.target.z + Math.cos(az) * Math.cos(elev) * DISTANCE,
    );
    cam.lookAt(s.target);
    const base = Math.min(size.width / FIT_W, size.height / FIT_H);
    const z = base * s.zoom * seaZoom * (1 + s.focus * 0.26) * (1 + (s.plazaZoom - 1) * easeInOutCubic(s.plaza)) * s.tourZoom;
    if (Math.abs(cam.zoom - z) > 1e-4) {
      cam.zoom = z;
      cam.updateProjectionMatrix();
    }

    /**
     * Somewhere between standing at `eye` looking at `look` (k = 0) and the map view (k = 1). The lens
     * narrows as it pulls back, so at 1 it's all but flat and lines up with the map camera.
     */
    const standAt = (eye: THREE.Vector3, look: THREE.Vector3, eyeFov: number, k: number, near: number, roll = 0) => {
      const fov = Math.exp(THREE.MathUtils.lerp(Math.log(eyeFov), Math.log(FLAT_FOV), k));
      const half = (deg: number) => Math.tan((deg * DEG) / 2);
      const v0 = 2 * eye.distanceTo(look) * half(eyeFov);
      const v1 = size.height / cam.zoom;
      const view = Math.exp(THREE.MathUtils.lerp(Math.log(v0), Math.log(v1), k));
      const dist = view / (2 * half(fov));
      const mapDir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
      const dir = eye.clone().sub(look).normalize().lerp(mapDir, k).normalize();
      const aim = look.clone().lerp(s.target, k);
      persp.fov = fov;
      persp.aspect = size.width / size.height;
      persp.near = Math.max(near, dist - 80);
      persp.far = dist + 600;
      persp.updateProjectionMatrix();
      persp.position.copy(aim).addScaledVector(dir, dist);
      persp.up.set(0, 1, 0);
      persp.lookAt(aim);
      persp.rotateZ(roll);
      if (get().camera !== persp) set({ camera: persp });
    };

    // Into the museum: swoop round to the front steps, then in between the columns and through the
    // doors as they open. Leaving plays it backwards, quicker.
    const museum = useMuseum.getState().phase;
    if (travel || arrival || stillMuseum()) museumSwoop.t = 0;
    else if (museum === "entering" || museum === "inside") museumSwoop.t = Math.min(1, museumSwoop.t + (dt * 1000) / MUSEUM_TIMING.push);
    else museumSwoop.t = Math.max(0, museumSwoop.t - (dt * 1000) / MUSEUM_TIMING.back);

    if (!fp && museumSwoop.t > 0) {
      const m = museumSwoop.t;
      const at = hexToWorld(OLD_TOWN_ANCHOR);
      const floor = groundHeight(terrainProfile(store.world.terrain), at.x, at.z) + 0.07;
      const door = new THREE.Vector3(here.x + at.x, floor + (DOORWAY.y + DOORWAY.h / 2) * MUSEUM_SCALE, here.z + at.z + DOORWAY.z * MUSEUM_SCALE);
      const inward = clamp01((m - 0.48) / 0.52) ** 1.6;
      const away = Math.exp(THREE.MathUtils.lerp(Math.log(4.2), Math.log(0.1), inward));
      const eye = door.clone().add(new THREE.Vector3(0, 0.12 * away, away));
      // Start by taking in the whole front, then settle on the doorway.
      const look = door.clone().add(new THREE.Vector3(0, 0.35 * (1 - inward), 0));
      standAt(eye, look, size.width < size.height ? 60 : 42, 1 - easeInOutCubic(clamp01(m / 0.6)), 0.02);
    } else if (fp) {
      // Fly-in, first person: ride behind the plane, then pull back into the map view and cut to it.
      const here2 = seaOffset(store.order.indexOf(store.currentId));
      const { a, p } = fp;
      const plane = new THREE.Vector3(here2.x + a.x, a.y, here2.z + a.z);
      const head = new THREE.Vector3(a.dir.x, 0, a.dir.z);
      const chase = plane.clone().addScaledVector(head, -3.1).add(new THREE.Vector3(0, 1.0, 0));
      // Up in the sky the nose sits a touch high so you see blue; out of the cloud it dips toward the sea.
      const tilt = THREE.MathUtils.lerp(2.2, -1.6, smoothstep(FLY.cloudFull, FLY.cloudOut, p));
      const ahead = plane.clone().addScaledVector(head, 12).add(new THREE.Vector3(0, tilt, 0));
      const look = ahead.lerp(new THREE.Vector3(here2.x, 0.5, here2.z), 0.55 * smoothstep(FLY.cloudOut - 0.04, FLY.handoff, p));
      const k = easeInOutCubic(clamp01((p - FLY.handoff) / (FLY.thirdPerson - FLY.handoff)));
      // Tall phone screens get a wider lens so the plane doesn't fill the whole width.
      const fpFov = size.width < size.height ? 74 : FP_FOV;
      standAt(chase, look, fpFov, k, 0.2, -a.roll * 0.45 * (1 - k));
    } else if (get().camera !== cam) {
      set({ camera: cam });
    }
  });

  return null;
}
