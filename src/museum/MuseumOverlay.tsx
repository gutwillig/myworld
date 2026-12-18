import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, DoorOpen, Pencil, Play } from "lucide-react";
import { BuildingIcon } from "@/buildings/BuildingIcon";
import { buildingAccent } from "@/buildings/kit";
import { typeLabel } from "@/buildings/suggest";
import { BuildingPeople } from "@/connections/BuildingPeople";
import { HUB_FOCUS, isGig } from "@/grid/plaza";
import { Reel, Scrapbook, Studio } from "@/showcase/ShowcaseOverlay";
import { parseVideo, videoOf, ytThumb } from "@/showcase/media";
import showcase from "@/showcase/showcase.module.css";
import type { Building } from "@/store/types";
import { useWorldStore } from "@/store/world";
import { useFx } from "@/world/fx";
import { MUSEUM_MODE } from "./flag";
import { useMuseum } from "./state";
import styles from "./museum.module.css";

/** What hangs in the frame: the project's own picture if it has one. */
type Art = { kind: "img"; src: string; play?: boolean } | { kind: "video"; src: string } | { kind: "icon" };

function artOf(b: Building): Art {
  const sc = b.showcase;
  if (sc?.template === "studio" && sc.cover) return { kind: "img", src: sc.cover };
  if (sc?.template === "scrapbook" && sc.shots[0]?.src) return { kind: "img", src: sc.shots[0].src };
  const v = videoOf(b);
  if (v?.kind === "youtube") return { kind: "img", src: ytThumb(v.id), play: true };
  if (v?.kind === "file") return { kind: "video", src: v.url };
  return { kind: "icon" };
}

/** Past buildings on the wall, newest first. */
const piecesOf = (all: Building[]) =>
  all.filter((b) => b.status === "past" && !b.parentId).sort((a, b) => b.createdAt - a.createdAt);

/** The inside of the museum: a gallery wall of past work, and a close-up of each piece. */
export function MuseumOverlay() {
  const phase = useMuseum((s) => s.phase);
  const plazaId = useFx((s) => s.plazaId);
  const traveling = useFx((s) => !!s.travel);
  const currentId = useWorldStore((s) => s.currentId);

  // The camera left the museum some other way (a flight, a different stop): drop the gallery.
  useEffect(() => {
    const p = useMuseum.getState().phase;
    if ((p === "entering" || p === "inside") && (plazaId !== HUB_FOCUS.old || traveling)) useMuseum.getState().reset();
  }, [plazaId, traveling]);
  const world = useRef(currentId);
  useEffect(() => {
    if (world.current === currentId) return;
    world.current = currentId;
    useMuseum.getState().reset();
  }, [currentId]);

  if (!MUSEUM_MODE || (phase !== "inside" && phase !== "leaving")) return null;
  return <Gallery leaving={phase === "leaving"} />;
}

function Gallery({ leaving }: { leaving: boolean }) {
  const buildings = useWorldStore((s) => s.world.buildings);
  const ownerName = useWorldStore((s) => s.world.ownerName);
  const gig = useMemo(() => buildings.find(isGig) ?? null, [buildings]);
  const pieces = useMemo(() => piecesOf(buildings), [buildings]);
  const [at, setAt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  // Foyer: closed doors with the "Past work" card. Opening: doors swinging. Open: the gallery.
  const [stage, setStage] = useState<"foyer" | "opening" | "open">("foyer");
  const openDoors = useCallback(() => setStage((s) => (s === "foyer" ? "opening" : s)), []);
  useEffect(() => {
    if (stage !== "opening") return;
    const t = window.setTimeout(() => setStage("open"), 1000);
    return () => window.clearTimeout(t);
  }, [stage]);
  const open = pieces.find((p) => p.id === openId) ?? null;
  const track = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const leave = useMuseum((s) => s.leave);

  const go = useCallback(
    (i: number, smooth = true) => {
      const el = track.current;
      // One slot past the last piece is the closing wall.
      const n = Math.max(0, Math.min(pieces.length, i));
      const slide = el?.children[n] as HTMLElement | undefined;
      if (!el || !slide) return;
      el.scrollTo({ left: slide.offsetLeft - (el.clientWidth - slide.clientWidth) / 2, behavior: smooth ? "smooth" : "auto" });
      setAt(n);
    },
    [pieces.length],
  );

  // As the wall scrolls: which piece is centred, how far each piece is from the middle
  // (it swings back into the room the further it is), and how far the floor has slid.
  const raf = useRef(0);
  const paint = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestD = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const s = c as HTMLElement;
      const off = s.offsetLeft + s.clientWidth / 2 - mid;
      const step = s.clientWidth + parseFloat(getComputedStyle(el).columnGap || "0");
      const d = Math.max(-1.6, Math.min(1.6, off / (step || 1)));
      s.style.setProperty("--d", d.toFixed(3));
      s.style.setProperty("--ad", Math.abs(d).toFixed(3));
      if (Math.abs(off) < bestD) {
        bestD = Math.abs(off);
        best = i;
      }
    });
    room.current?.style.setProperty("--scroll", `${el.scrollLeft.toFixed(1)}px`);
    setAt(best);
  }, []);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(paint);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useLayoutEffect(() => {
    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, [paint, pieces.length]);

  // The lit piece leans a little toward the pointer, and its glass catches the light.
  const onPointerMove = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse" || !room.current) return;
    const r = room.current.getBoundingClientRect();
    room.current.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    room.current.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };

  // A mouse wheel scrolls the wall sideways.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open]);

  useEffect(() => {
    if (!open && stage === "open") track.current?.focus({ preventScroll: true });
  }, [open, stage]);

  // Back from a close-up: put that piece back in the middle of the wall.
  const closeUp = useCallback(() => {
    const i = pieces.findIndex((p) => p.id === openId);
    setOpenId(null);
    if (i >= 0) requestAnimationFrame(() => go(i, false));
  }, [pieces, openId, go]);

  // Capture phase, so the town's own Escape (leave the plaza at once) and the tour never see these keys.
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (open) closeUp();
        else leave();
        return;
      }
      if (stage === "foyer") {
        if (e.key === "Enter" && !t?.closest("button, a")) {
          e.preventDefault();
          e.stopImmediatePropagation();
          openDoors();
        }
        return;
      }
      if (open) return; // Arrow keys belong to the close-up's own scrapbook.
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopImmediatePropagation();
        go(at + (e.key === "ArrowRight" ? 1 : -1));
      } else if (e.key === "Enter" && !t?.closest("button, a") && pieces[at]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpenId(pieces[at].id);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [leaving, open, closeUp, leave, go, at, pieces, stage, openDoors]);

  // The last piece was moved out of the museum while inside.
  useEffect(() => {
    if (!pieces.length) leave();
    else if (at > pieces.length) setAt(pieces.length);
  }, [pieces.length, at, leave]);

  return (
    <div
      ref={room}
      className={`${styles.room} ${leaving ? styles.leaving : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Museum of past work"
      onPointerMove={onPointerMove}
    >
      <div className={styles.wall} aria-hidden>
        <span className={styles.dado} />
      </div>
      <div className={styles.ceiling} aria-hidden>
        <span className={styles.ceilingPlane} />
      </div>
      <div className={styles.floor} aria-hidden>
        <span className={styles.floorPlane} />
      </div>
      <div className={styles.vignette} aria-hidden />

      <header className={styles.head} style={stage !== "open" ? { zIndex: 6 } : undefined}>
        <div className={styles.title} style={stage !== "open" ? { visibility: "hidden" } : undefined}>
          <span className={styles.eyebrow}>{`${ownerName}\u2019s museum`}</span>
          <h2 className={styles.name}>Past work</h2>
        </div>
        <button type="button" className={styles.exit} onClick={leave}>
          <DoorOpen size={17} strokeWidth={2.2} aria-hidden /> Leave museum
        </button>
      </header>

      <div
        ref={track}
        className={`${styles.track} ${open ? styles.trackAway : ""} ${stage === "foyer" ? styles.trackWait : ""}`}
        onScroll={onScroll}
        tabIndex={-1}
        aria-label="Gallery wall"
        aria-hidden={!!open}
      >
        {pieces.map((b, i) => (
          <Piece key={b.id} b={b} n={i} on={i === at} onOpen={() => (i === at ? setOpenId(b.id) : go(i))} />
        ))}
        <EndWall
          on={at === pieces.length}
          ownerName={ownerName}
          gig={gig}
          onTown={leave}
          onGig={() => {
            if (!gig) return;
            leave();
            // The museum hands the camera back first, then it flies to the plaza.
            window.setTimeout(() => useFx.getState().setPlaza(gig.id), 460);
          }}
          onBack={() => go(pieces.length - 1)}
        />
      </div>

      {!open && stage === "open" && (
        <nav className={styles.nav} aria-label="Move along the wall">
          <button type="button" className={styles.arrow} onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous piece">
            <ChevronLeft size={22} strokeWidth={2.4} />
          </button>
          <div className={styles.where}>
            <span className={styles.dots} aria-hidden>
              {pieces.map((p, i) => (
                <span key={p.id} className={`${styles.dot} ${i === at ? styles.dotOn : ""}`} />
              ))}
            </span>
            <span className={styles.count} aria-live="polite">{at < pieces.length ? `${at + 1} of ${pieces.length}` : "The end"}</span>
          </div>
          <button
            type="button"
            className={styles.arrow}
            onClick={() => go(at + 1)}
            disabled={at === pieces.length}
            aria-label="Next piece"
          >
            <ChevronRight size={22} strokeWidth={2.4} />
          </button>
        </nav>
      )}

      {open && <CloseUp b={open} onBack={closeUp} />}

      {stage !== "open" && (
        <div className={`${styles.doors} ${stage === "opening" ? styles.doorsOpen : ""}`}>
          <span className={`${styles.door} ${styles.doorL}`} aria-hidden />
          <span className={`${styles.door} ${styles.doorR}`} aria-hidden />
          <div className={styles.foyer}>
            <span className={styles.eyebrow}>{`${ownerName}\u2019s museum`}</span>
            <h2 className={styles.foyerTitle}>Past work</h2>
            <p className={styles.foyerLine}>
              {pieces.length === 1 ? "1 project on the wall" : `${pieces.length} projects on the wall`}
            </p>
            <ul className={styles.foyerList}>
              {pieces.slice(0, 6).map((p) => (
                <li key={p.id} className={styles.foyerChip}>
                  <BuildingIcon type={p.type} style={p.style} accent={buildingAccent(p)} size={22} alt="" />
                  {p.name}
                </li>
              ))}
              {pieces.length > 6 && <li className={styles.foyerChip}>{`+${pieces.length - 6} more`}</li>}
            </ul>
            <button type="button" className={styles.enter} onClick={openDoors} autoFocus>
              Enter the museum <ArrowRight size={17} strokeWidth={2.4} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** One framed piece with its placard. */
function Piece({ b, n, on, onOpen }: { b: Building; n: number; on: boolean; onOpen: () => void }) {
  const art = useMemo(() => artOf(b), [b]);
  const accent = buildingAccent(b);
  // The frame takes the picture's own shape, so nothing is cropped. YouTube stills are
  // widescreen with black bars baked in, so those stay 16:9 and lose only the bars.
  const [ratio, setRatio] = useState(16 / 9);
  const fit = (w: number, h: number) => {
    if (w && h && !(art.kind === "img" && art.play)) setRatio(Math.max(0.7, Math.min(2.2, w / h)));
  };
  const shape = { ["--ratio" as string]: art.kind === "icon" ? 4 / 3 : ratio };
  return (
    <section className={`${styles.slide} ${on ? styles.slideOn : ""}`} style={{ ["--i" as string]: Math.min(n, 4) }}>
      <span className={styles.lamp} aria-hidden>
        <span className={styles.motes} />
      </span>
      <button type="button" className={styles.frame} onClick={onOpen} aria-label={on ? `Look closer at ${b.name}` : b.name}>
        <span className={styles.glass} aria-hidden />
        <span className={styles.mat}>
          {art.kind === "img" && (
            <span className={`${styles.canvas} ${art.play ? styles.still : ""}`} style={shape}>
              <img
                src={art.src}
                alt=""
                draggable={false}
                onLoad={(e) => fit(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
              />
              {art.play && (
                <span className={styles.play} aria-hidden>
                  <Play size={18} strokeWidth={2.4} fill="currentColor" />
                </span>
              )}
            </span>
          )}
          {art.kind === "video" && (
            <span className={styles.canvas} style={shape}>
              <video
                src={`${art.src}#t=0.1`}
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => fit(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
              />
              <span className={styles.play} aria-hidden>
                <Play size={18} strokeWidth={2.4} fill="currentColor" />
              </span>
            </span>
          )}
          {art.kind === "icon" && (
            <span className={`${styles.canvas} ${styles.iconCanvas}`} style={{ ...shape, ["--accent" as string]: accent }}>
              <BuildingIcon type={b.type} style={b.style} accent={accent} size={150} alt="" />
            </span>
          )}
        </span>
      </button>
      <div className={styles.base}>
      <div className={styles.placard}>
        <span className={styles.placardTop}>
          <span className={styles.placardType}>{typeLabel(b.type)}</span>
          <span className={styles.placardNo}>{`Nº ${String(n + 1).padStart(2, "0")}`}</span>
        </span>
        <strong className={styles.placardName}>{b.name}</strong>
        {b.oneLiner?.trim() && <span className={styles.placardLine}>{b.oneLiner}</span>}
        <button type="button" className={styles.closer} onClick={onOpen} tabIndex={on ? 0 : -1}>
          Look closer <ArrowUpRight size={13} strokeWidth={2.4} aria-hidden />
        </button>
      </div>
      {/* The building itself, from the town, as a sculpture on a plinth. */}
      <span className={styles.plinth} aria-hidden>
        <span className={styles.model}>
          <BuildingIcon type={b.type} style={b.style} accent={accent} size={150} alt="" />
        </span>
        <span className={styles.plinthTop} />
        <span className={styles.plinthBody} />
      </span>
      </div>
    </section>
  );
}

/** A piece up close: its full story, line and links. */
function CloseUp({ b, onBack }: { b: Building; onBack: () => void }) {
  const sc = b.showcase;
  const video = videoOf(b);
  const accent = buildingAccent(b);
  const reel = sc?.template === "reel" || (!sc && !!video);
  // The reel already plays the video link, so it isn't repeated as a chip.
  const links = reel ? b.links.filter((l) => !parseVideo(l.url)) : b.links;
  const isHome = useWorldStore((s) => s.currentId === s.homeId);
  const leave = useMuseum((s) => s.leave);
  const onEdit = useCallback(() => {
    leave();
    // Wait for museum to close, then select the building to open its panel
    window.setTimeout(() => useFx.getState().select(b.id), 400);
  }, [b.id, leave]);
  return (
    <div className={styles.close} key={b.id}>
      <article className={styles.closeCard}>
        <header className={styles.closeHead}>
          <button type="button" className={styles.back} onClick={onBack} autoFocus>
            <ArrowLeft size={16} strokeWidth={2.4} aria-hidden /> Back to the wall
          </button>
          {isHome && (
            <button type="button" className={styles.edit} onClick={onEdit}>
              <Pencil size={14} strokeWidth={2.4} aria-hidden /> Edit
            </button>
          )}
        </header>
        <div className={styles.closeTitle}>
          <BuildingIcon type={b.type} style={b.style} accent={accent} size={44} alt="" />
          <div>
            <span className={styles.placardType}>{typeLabel(b.type)}</span>
            <h3 className={styles.closeName}>{b.name}</h3>
          </div>
        </div>
        {sc?.template === "studio" && <Studio tagline={sc.tagline} cover={sc.cover} cases={sc.cases} />}
        {sc?.template === "scrapbook" && <Scrapbook tagline={sc.tagline} shots={sc.shots} />}
        {reel && <Reel tagline={sc?.tagline ?? ""} embed={video} />}
        {b.oneLiner?.trim() ? (
          <p className={showcase.liner}>{b.oneLiner}</p>
        ) : (
          !sc && !video && <p className={showcase.liner}>No story written for this one yet.</p>
        )}
        {links.length > 0 && (
          <div className={showcase.linksRow}>
            {links.map((l) => (
              <a key={l.url} className={showcase.linkChip} href={l.url} target="_blank" rel="noreferrer">
                {l.label}
                <ArrowUpRight size={13} strokeWidth={2.4} aria-hidden />
              </a>
            ))}
          </div>
        )}
        <BuildingPeople building={b} />
      </article>
    </div>
  );
}

/** The end of the wall: a send-off, back to town or on to what they do now. */
function EndWall({
  on,
  ownerName,
  gig,
  onTown,
  onGig,
  onBack,
}: {
  on: boolean;
  ownerName: string;
  gig: Building | null;
  onTown: () => void;
  onGig: () => void;
  onBack: () => void;
}) {
  return (
    <section className={`${styles.slide} ${styles.endSlide} ${on ? styles.slideOn : ""}`} aria-label="End of the collection">
      <div className={styles.endWall} onClick={on ? undefined : onBack}>
        <span className={styles.eyebrow}>End of the collection</span>
        <h3 className={styles.endTitle}>{gig ? `That was then.` : `Thanks for visiting.`}</h3>
        <p className={styles.endLine}>
          {gig ? `These days ${ownerName} is busy with ${gig.name}.` : `That\u2019s everything ${ownerName} has hung on the wall so far.`}
        </p>
        <div className={styles.endActions}>
          {gig && (
            <button type="button" className={styles.enter} onClick={onGig} tabIndex={on ? 0 : -1}>
              {`See ${gig.name}`} <ArrowRight size={17} strokeWidth={2.4} aria-hidden />
            </button>
          )}
          <button type="button" className={styles.endTown} onClick={onTown} tabIndex={on ? 0 : -1}>
            <DoorOpen size={16} strokeWidth={2.2} aria-hidden /> Back to town
          </button>
        </div>
      </div>
    </section>
  );
}
