import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Hand, Home as HomeIcon, Plane } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ferryRoute, routeLength, seaOffset } from "@/grid/archipelago";
import { KeepsakesMenu } from "@/keepsakes/KeepsakesMenu";
import { PromptBar } from "@/loop/PromptBar";
import { BuildingPanel } from "@/panel/BuildingPanel";
import { ShowcaseOverlay } from "@/showcase/ShowcaseOverlay";
import { hasExperience } from "@/showcase/media";
import type { Link, Status } from "@/store/types";
import { getWorldBySlug, useWorldStore } from "@/store/world";
import { useBreadcrumbs } from "@/analytics/useBreadcrumbs";
import { useConnections } from "@/connections/useConnections";
import { worldForResident } from "@/visit/residents";
import { NewsStack } from "@/updates/NewsStack";
import { clientsOf, focusOf } from "@/grid/plaza";
import plazaStyles from "./plaza.module.css";
import { VisitPreview } from "@/visit/VisitPreview";
import { useFx } from "@/world/fx";
import { setLabelHost } from "@/world/SceneLabel";
import { FlyInOverlay } from "@/flyin/FlyInOverlay";
import { useIsAuthenticated } from "@/lib/auth";
import { useWorldSync } from "@/lib/useWorldSync";
import { loadWorldBySlug } from "@/lib/worldSync";
import { useIsMobile } from "@/lib/useIsMobile";
import { Brand } from "./Brand";
import { BuildingList } from "./BuildingList";
import { WorldChoice } from "./WorldChoice";
import { NeighborsMenu, worldPath } from "./NeighborsMenu";
import neighbors from "./neighbors.module.css";
import { WorldMenu } from "./WorldMenu";
import { UserMenu } from "./UserMenu";
import { VisitorCta } from "./VisitorCta";
import { ContactButton, ContactCard } from "@/contact/ContactCard";
import contactStyles from "@/contact/contact.module.css";
import { Tour, TourButton } from "@/tour/Tour";
import { MuseumOverlay } from "@/museum/MuseumOverlay";
import { useMuseum } from "@/museum/state";
import styles from "./world.module.css";

const WorldScene = lazy(() => import("@/world/WorldScene"));
const TIP_KEY = "myworld.tip.move";
const FLY_IN_KEY = "myworld.flyin.";

/** A visitor sees the fly-in once per browser session per world, and never with reduced motion. */
function shouldFlyIn(slug: string): boolean {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (new URLSearchParams(window.location.search).has("nofly")) return false;
    if (sessionStorage.getItem(FLY_IN_KEY + slug)) return false;
    sessionStorage.setItem(FLY_IN_KEY + slug, "1");
    return true;
  } catch {
    return false;
  }
}

/** The world route: full-bleed scene, brand, corner menu, prompt dock and the building panel. */
export default function WorldPage() {
  const { isAuthenticated } = useIsAuthenticated();
  // Sync authenticated user's world to Supabase
  useWorldSync();
  useBreadcrumbs();

  const selectedId = useFx((s) => s.selectedId);
  const select = useFx((s) => s.select);
  const world = useWorldStore((s) => s.world);
  const updateBuilding = useWorldStore((s) => s.updateBuilding);
  const setStatus = useWorldStore((s) => s.setStatus);
  const knockDown = useWorldStore((s) => s.knockDown);
  const restoreBuilding = useWorldStore((s) => s.restoreBuilding);
  const postUpdate = useWorldStore((s) => s.postUpdate);
  const removeUpdate = useWorldStore((s) => s.removeUpdate);
  const [closing, setClosing] = useState<boolean>(false);
  const [picking, setPicking] = useState<boolean>(false);
  /** The showcase opens on click; the owner can still reach the panel via Edit. */
  const [editOverride, setEditOverride] = useState<boolean>(false);
  const [loadingPublicWorld, setLoadingPublicWorld] = useState(false);
  const [touring, setTouring] = useState<boolean>(false);
  const [tourRun, setTourRun] = useState<number>(0);
  const navigate = useNavigate();
  const { world: worldSlug } = useParams();
  const worlds = useWorldStore((s) => s.worlds);
  const homeId = useWorldStore((s) => s.homeId);
  const currentId = useWorldStore((s) => s.currentId);
  const travel = useFx((s) => s.travel);
  const moving = useFx((s) => s.moving);
  const lotHover = useFx((s) => s.lotHover);
  const visiting = useFx((s) => !!s.visit);
  const plazaId = useFx((s) => s.plazaId);
  const setPlaza = useFx((s) => s.setPlaza);
  const order = useWorldStore((s) => s.order);
  const started = useWorldStore((s) => s.started);
  const targetId = worldSlug ? getWorldBySlug({ worlds, homeId, started }, worldSlug)?.id : homeId;
  const isHome = currentId === homeId;
  const isMobile = useIsMobile();
  // Walking in or out of the museum: the town holds still and its buttons step aside.
  const inMuseum = useMuseum((s) => s.phase !== "off");

  const building = travel ? null : (world.buildings.find((b) => b.id === selectedId) ?? null);
  const panelOpen = !!building;
  // The edit panel is the owner's; visitors always get the read-only card, media or not.
  const showPanel = !!building && isHome && (!hasExperience(building) || editOverride);

  // A new selection opens the showcase again, not the panel.
  useEffect(() => {
    setEditOverride(false);
  }, [selectedId]);

  // Someone else's world comes from Supabase. A copy from an earlier visit shows right away and is
  // refreshed once per page load, so visitors always end up with the owner's latest.
  const loadAttempted = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!worldSlug || targetId === homeId || loadingPublicWorld || loadAttempted.current.has(worldSlug)) return;

    loadAttempted.current.add(worldSlug);
    const haveCopy = !!targetId;
    if (!haveCopy) setLoadingPublicWorld(true);

    loadWorldBySlug(worldSlug).then(({ world: publicWorld, error }) => {
      if (publicWorld) useWorldStore.getState().receiveWorld(publicWorld);
      if (haveCopy) return;
      setLoadingPublicWorld(false);
      if (publicWorld) return;
      if (error) console.error("[WorldPage] Failed to load public world:", error);
      toast(error ? "Couldn't load that world right now." : "There's no world by that name yet.");
      navigate("/", { replace: true });
    });
  }, [worldSlug, targetId, homeId, loadingPublicWorld, navigate]);

  // The URL decides which world you're on. First load jumps straight there; after that, you sail.
  const firstVisit = useRef<boolean>(true);
  useLayoutEffect(() => {
    // If we're loading a public world, wait for it
    if (loadingPublicWorld) return;
    if (!targetId && worldSlug) {
      // Will be handled by the public world loader above
      return;
    }
    if (!targetId) {
      navigate("/", { replace: true });
      return;
    }
    const store = useWorldStore.getState();
    if (firstVisit.current) {
      firstVisit.current = false;
      store.visit(targetId);
      if (worldSlug && targetId !== store.homeId && shouldFlyIn(worldSlug)) useFx.getState().startArrival();
      return;
    }
    if (travel || targetId === store.currentId) return;
    const from = seaOffset(store.order.indexOf(store.currentId));
    const to = seaOffset(store.order.indexOf(targetId));
    const sail = Math.min(6, Math.max(2.8, routeLength(ferryRoute(from, to)) / 13));
    useFx.getState().startTravel(store.currentId, targetId, sail);
  }, [targetId, travel, currentId, navigate]);

  // The fly-in: any click, key or scroll skips to the town; landing on its own starts the tour.
  const arriving = useFx((s) => !!s.arrival);
  const landings = useFx((s) => s.landings);
  useEffect(() => {
    if (!arriving) return;
    const skip = () => useFx.getState().endArrival(false);
    const opts = { capture: true, once: true } as const;
    window.addEventListener("pointerdown", skip, opts);
    window.addEventListener("keydown", skip, opts);
    window.addEventListener("wheel", skip, opts);
    return () => {
      window.removeEventListener("pointerdown", skip, opts);
      window.removeEventListener("keydown", skip, opts);
      window.removeEventListener("wheel", skip, opts);
    };
  }, [arriving]);
  useEffect(() => {
    if (landings > 0) setTourRun((n) => n + 1);
  }, [landings]);

  // People who were part of a building: copies carried home, and requests for the owner to approve.
  useConnections(isHome && started && !travel && !arriving);

  // A short welcome after docking.
  const [arrived, setArrived] = useState<string | null>(null);
  const lastWorld = useRef<string>(currentId);
  useEffect(() => {
    if (lastWorld.current === currentId) return;
    lastWorld.current = currentId;
    const store = useWorldStore.getState();
    const w = store.worlds[currentId];
    if (!w) return;
    const fx = useFx.getState();
    const note = fx.arrivalNote;
    fx.setArrivalNote(null);
    setArrived(
      currentId === homeId ? "Home again" : note && note.worldId === currentId ? note.text : `Welcome to ${w.ownerName}’s world`,
    );
    const t = window.setTimeout(() => setArrived(null), 2600);
    return () => window.clearTimeout(t);
  }, [currentId, homeId]);

  useEffect(() => {
    document.title = isHome ? "My world · myworld" : `${world.ownerName}'s world · myworld`;
  }, [world.ownerName, isHome]);

  useEffect(() => {
    if (selectedId && !building && !travel && world.id === targetId) select(null);
  }, [selectedId, building, select, travel, world.id, targetId]);

  const destination = travel ? worlds[travel.toId] : undefined;
  const movingBuilding = moving ? world.buildings.find((b) => b.id === moving.id) : undefined;

  // One-time tip once there's something to move; gone after the first drag or open.
  const [tip, setTip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TIP_KEY) !== "1";
    } catch {
      return false;
    }
  });
  const dismissTip = useCallback(() => {
    setTip(false);
    try {
      localStorage.setItem(TIP_KEY, "1");
    } catch {
      /* private mode: the tip just shows again next time */
    }
  }, []);
  useEffect(() => {
    if (tip && (moving || selectedId)) dismissTip();
  }, [tip, moving, selectedId, dismissTip]);
  const showTip = tip && isHome && !touring && world.buildings.length > 0 && !panelOpen && !picking && !travel && !arrived && !moving && !visiting;

  const openResident = useCallback(
    (name: string) => {
      if (!building) return;
      useFx.getState().openVisit({ resident: name, buildingId: building.id, fromWorldId: currentId });
    },
    [building, currentId],
  );
  const residentHasWorld = useCallback(
    (name: string) => {
      const w = worldForResident(worlds, order, homeId, name);
      return !!w && w.id !== currentId;
    },
    [worlds, order, homeId, currentId],
  );

  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      select(null);
    }, 200);
  }, [select]);

  const plazaGig = !travel ? focusOf(world, plazaId) : null;
  const firstClient = plazaGig?.kind === "plaza" && !!plazaGig.gig && isHome && !clientsOf(world.buildings, plazaGig.gig.id).length;
  // Leaving the world (or the gig/district emptying out) drops you back in town.
  useEffect(() => {
    if (plazaId && !focusOf(world, plazaId)) setPlaza(null);
  }, [plazaId, world, setPlaza]);
  useEffect(() => {
    if (!plazaId || panelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "Escape" || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA"))) return;
      if (useFx.getState().placement || useFx.getState().moving) return;
      setPlaza(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [plazaId, panelOpen, setPlaza]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || useFx.getState().visit) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen, close]);

  const onStatus = useCallback(
    (s: Status) => {
      if (!building) return;
      const ok = setStatus(building.id, s);
      if (!ok) toast("No free lot for that move right now.");
    },
    [building, setStatus],
  );

  const onKnockDown = useCallback(() => {
    if (!building) return;
    const snapshot = building;
    select(null);
    window.setTimeout(() => knockDown(snapshot.id), 60);
    toast(`${snapshot.name} was knocked down`, {
      action: { label: "Undo", onClick: () => restoreBuilding(snapshot) },
      duration: 5000,
    });
  }, [building, knockDown, restoreBuilding, select]);

  // Show loading state while fetching public world
  if (loadingPublicWorld) {
    return (
      <main className={styles.page}>
        <div className={styles.atmosphere} aria-hidden />
        <div className={styles.loading}>GPS locating this world…</div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.atmosphere} aria-hidden />
      <div className={`${styles.canvasWrap} ${inMuseum ? styles.hush : ""}`}>
        <Suspense fallback={<div className={styles.loading}>Laying out the beach…</div>}>
          <WorldScene panelOpen={panelOpen && !closing} />
        </Suspense>
      </div>
      <div className={`${plazaStyles.vignette} ${plazaGig && !inMuseum ? plazaStyles.on : ""}`} aria-hidden />
      <div className={`${styles.signLayer} ${inMuseum ? styles.hush : ""}`} ref={setLabelHost} aria-live="off" />

      <header className={`${styles.top} ${touring ? styles.topTouring : ""} ${isHome ? styles.topOwner : ""}`}>
        <div className={styles.topLeft}>
          <Brand />
          {isMobile && <BuildingList />}
          <NewsStack hidden={panelOpen || !!travel || !!moving || visiting || !started || !!plazaGig} />
        </div>
        <div className={styles.topRight}>
          {world.buildings.length > 0 && !travel && <TourButton onClick={() => setTourRun((n) => n + 1)} />}
          {isHome && <KeepsakesMenu />}
          {/* Visitors get the world, not its owner's tools. Signed-in visitors on desktop can still fly to neighbors. */}
          {(isHome || (isAuthenticated && !isMobile)) && <NeighborsMenu />}
          {isHome && <WorldMenu />}
          {/* The tour has the stage; "Create my own" waits until it ends. */}
          {!touring && <UserMenu quiet={!isHome && !!world.contact} />}
          {/* On phones it sits at the bottom instead, except during the tour, when only the top is free. */}
          {!isHome && !travel && (!isMobile || touring) && <ContactButton from="header" />}
        </div>
      </header>

      {plazaGig && !touring && !isMobile && !inMuseum && (
        <div className={plazaStyles.bar} key={plazaId}>
          <span className={plazaStyles.eyebrow}>{plazaGig.eyebrow}</span>
          <strong>{plazaGig.title}</strong>
          {firstClient && <span className={plazaStyles.nudge}>Add your first client below ↓</span>}
          {plazaGig.empty && isHome && <span className={plazaStyles.nudge}>Nothing here yet. Add one below ↓</span>}
        </div>
      )}

      {/* Only someone signed in has a home to fly back to; for everyone else the brand already names the world. */}
      {!isHome && !travel && !arriving && isAuthenticated && worlds[homeId] && (
        <div className={neighbors.visiting} key={currentId}>
          <span>
            Visiting <strong>{world.ownerName}&rsquo;s world</strong>
          </span>
          <button
            type="button"
            className={neighbors.homeBtn}
            onClick={() => {
              const home = worlds[homeId];
              if (home) navigate(worldPath(home, homeId));
            }}
          >
            <HomeIcon size={15} strokeWidth={2.2} aria-hidden /> Fly home
          </button>
        </div>
      )}

      {world.buildings.length === 0 && !panelOpen && !picking && !travel && (
        <p className={styles.welcome} key={currentId}>
          {isHome
            ? "This is your world. Name one thing you do, and it’ll rise at the end of a road."
            : `This is ${world.ownerName}’s world. Name something they do to build it.`}
        </p>
      )}

      {travel && destination && (
        <div className={neighbors.hud} role="status" key={travel.start}>
          <div className={neighbors.hudLabel}>
            <Plane size={20} strokeWidth={2.2} aria-hidden />
            {travel.toId === homeId ? "Flying home" : `Flying to ${destination.ownerName}’s world`}
          </div>
          <div className={neighbors.track}>
            <div className={neighbors.fill} style={{ animationDuration: `${travel.duration}s` }} />
          </div>
        </div>
      )}

      {arriving && <FlyInOverlay />}

      {!travel && arrived && !arriving && (
        <div className={neighbors.hud} role="status" key={arrived}>
          <div className={neighbors.hudLabel}>{arrived}</div>
        </div>
      )}

      {movingBuilding && (
        <div className={neighbors.hud} role="status">
          <div className={neighbors.hudLabel}>
            <Hand size={18} strokeWidth={2.2} aria-hidden />
            {lotHover
              ? `Drop to move ${movingBuilding.name} here`
              : `Moving ${movingBuilding.name} · drop on a glowing lot`}
          </div>
        </div>
      )}

      {showTip && (
        <button type="button" className={styles.tip} onClick={dismissTip}>
          <Hand size={16} strokeWidth={2.2} aria-hidden />
          Drag a building to move it · click it to change its look
          <span className={styles.tipX} aria-hidden>
            Got it
          </span>
        </button>
      )}

      {plazaGig && !inMuseum && !touring && !panelOpen && !travel && !arrived && !moving && !visiting && (
        <button type="button" className={plazaStyles.backBottom} onClick={() => setPlaza(null)}>
          <span aria-hidden>←</span> Back to town
        </button>
      )}

      {/* Hide prompt bar when visiting someone else's world */}
      <PromptBar
        hidden={inMuseum || touring || panelOpen || !!travel || !!arrived || !!moving || visiting || !isHome || (!!worldSlug && targetId !== homeId)}
        onPickingChange={setPicking}
      />

      {building && showPanel && (
        <div className={`${styles.panelSlot} ${closing ? styles.panelOut : styles.panelIn}`} key={building.id}>
          <BuildingPanel
            building={building}
            flatHref={`/w/${world.slug}/${building.slug}`}
            onClose={close}
            onRename={(name) => updateBuilding(building.id, { name })}
            onOneLiner={(oneLiner) => updateBuilding(building.id, { oneLiner })}
            onStatus={onStatus}
            onType={(type) => updateBuilding(building.id, { type })}
            onLinks={(links: Link[]) => updateBuilding(building.id, { links })}
            onResidents={(residents: string[]) => updateBuilding(building.id, { residents })}
            onKnockDown={onKnockDown}
            onStyle={(style) => updateBuilding(building.id, { style })}
            onGrounds={(grounds) => updateBuilding(building.id, { grounds })}
            onAccent={(accent) => updateBuilding(building.id, { accent })}
            onLogo={(logo, logoBg) => updateBuilding(building.id, { logo, logoBg })}
            onShowcase={(showcase) => updateBuilding(building.id, { showcase })}
            onOpenResident={openResident}
            residentHasWorld={residentHasWorld}
            onPostUpdate={postUpdate}
            onRemoveUpdate={(updateId) => removeUpdate(building.id, updateId)}
          />
        </div>
      )}

      {building && !showPanel && (
        <ShowcaseOverlay
          key={building.id}
          building={building}
          canEdit={isHome}
          onClose={close}
          onEdit={() => setEditOverride(true)}
        />
      )}

      <Tour restart={tourRun} onActiveChange={setTouring} hold={arriving} />

      <MuseumOverlay />

      {isMobile && !isHome && !touring && !inMuseum && !panelOpen && !travel && !arrived && !arriving && !visiting && (
        <div className={contactStyles.dock}>
          <ContactButton from="header" />
        </div>
      )}
      <ContactCard />

      <VisitPreview />

      {/* Only show onboarding if not started AND not viewing someone else's public world */}
      {!started && !worldSlug && <WorldChoice />}

      {/* Show CTA for visitors viewing someone else's world */}
      <VisitorCta
        ownerName={world.ownerName}
        hidden // disabled for now
      />
    </main>
  );
}
