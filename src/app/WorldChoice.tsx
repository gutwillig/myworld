import { useState } from "react";
import { openedFromDraft, useAuth } from "@/lib/auth";
import { syncHome, useCloud } from "@/lib/cloud";
import { useWorldStore } from "@/store/world";
import type { Terrain } from "@/store/types";
import { Brand } from "./Brand";
import styles from "./worldChoice.module.css";

/** Tiny flat-shaded postcard of a beach town: sun, water, a sand spit, one pine. */
function BeachArt() {
  return (
    <svg className={styles.art} viewBox="0 0 246 128" role="img" aria-label="A low-poly beach town">
      <rect width="246" height="128" fill="#DCEAE6" />
      <circle cx="196" cy="30" r="15" fill="#F6CE8C" />
      <path d="M0 78 L246 62 L246 128 L0 128 Z" fill="#8ED2C6" />
      <path d="M0 84 Q40 78 80 84 T160 84 T246 80" stroke="#FBFBF4" strokeWidth="3" fill="none" opacity="0.7" />
      <path d="M20 128 L48 92 Q88 78 118 96 L138 128 Z" fill="#EAD7AE" />
      <path d="M138 128 L150 100 L166 92 L182 104 L188 128 Z" fill="#9DC07A" />
      <path d="M56 96 L64 70 L72 96 Z" fill="#5E9B5A" />
      <rect x="62" y="94" width="4" height="10" fill="#8A6446" />
      <path d="M96 128 L106 100 L116 128 Z" fill="#D8C6A2" opacity="0.8" />
    </svg>
  );
}

/** Tiny flat-shaded postcard of a mountain town: peaks, snow caps, pines, a mesa airstrip. */
function MountainArt() {
  return (
    <svg className={styles.art} viewBox="0 0 246 128" role="img" aria-label="A low-poly mountain town">
      <rect width="246" height="128" fill="#E4EBE0" />
      <path d="M0 84 L46 22 L86 84 Z" fill="#8E9E8D" />
      <path d="M46 22 L60 40 L52 42 L46 34 L38 42 L32 40 Z" fill="#F4F6F2" />
      <path d="M60 84 L118 14 L182 84 Z" fill="#7E8F7E" />
      <path d="M118 14 L136 36 L126 38 L118 28 L108 40 L100 36 Z" fill="#F4F6F2" />
      <path d="M150 84 L196 34 L246 84 Z" fill="#9AA79A" />
      <path d="M196 34 L208 48 L200 50 L196 44 L188 50 L184 48 Z" fill="#F4F6F2" />
      <rect y="82" width="246" height="46" fill="#A2BC7F" />
      <path d="M0 104 L246 98 L246 128 L0 128 Z" fill="#B9AE97" />
      <path d="M70 100 L196 95 L200 99 L66 104 Z" fill="#CDBFA3" />
      <path d="M150 74 L164 70 L170 76 L156 79 Z" fill="#E5694F" />
      <path d="M154 74 L158 82 M166 72 L170 80" stroke="#2E4A3B" strokeWidth="1.4" />
      <path d="M52 88 L62 60 L72 88 Z" fill="#4F7D54" />
      <path d="M190 88 L198 66 L206 88 Z" fill="#436E4D" />
      <path d="M24 124 L32 100 L40 124 Z" fill="#5C8B5C" />
    </svg>
  );
}

const CHOICES: { terrain: Terrain; name: string; blurb: string; art: () => React.ReactElement }[] = [
  { terrain: "beach", name: "Beach town", blurb: "Surf, bonfires and a ballpark by the sea.", art: BeachArt },
  { terrain: "mountain", name: "Mountain town", blurb: "A mesa town ringed by peaks, with its own airstrip — Telluride style.", art: MountainArt },
];

/**
 * First-run screen. Someone signed in may already have a world, so that's looked up before
 * asking them to make one: answering these questions again would overwrite it.
 */
export function WorldChoice() {
  const { user, loading } = useAuth();
  const status = useCloud((s) => s.status);
  const [startFresh, setStartFresh] = useState(!openedFromDraft);

  if (loading || (user && (status === "idle" || status === "checking"))) return <Notice title="Finding your world…" />;
  if (user && status === "error")
    return (
      <Notice title="We couldn't reach your world" action="Try again" onAction={() => syncHome(user.id)}>
        Nothing is lost. Check your connection and give it another go.
      </Notice>
    );
  if (user && !startFresh)
    return (
      <Notice title="You're signed in" action="Start a new world here" onAction={() => setStartFresh(true)}>
        The world you built is still in the browser where you made it. Go back there and sign in to save it, and it&rsquo;ll show up
        here too.
      </Notice>
    );
  return <NewWorld suggestedName={user?.user_metadata?.display_name ?? ""} />;
}

function Notice({ title, children, action, onAction }: { title: string; children?: React.ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className={styles.root} role="status">
      <div className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        {children && <p className={styles.sub}>{children}</p>}
      </div>
      {action && (
        <button type="button" className={styles.nameButton} onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

/** Enter your name, then pick the town your world becomes. */
function NewWorld({ suggestedName }: { suggestedName: string }) {
  const chooseHome = useWorldStore((s) => s.chooseHome);
  const setOwnerName = useWorldStore((s) => s.setOwnerName);
  const [step, setStep] = useState<"name" | "terrain">("name");
  const [name, setName] = useState(suggestedName);
  const [leaving, setLeaving] = useState<Terrain | null>(null);

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setOwnerName(trimmed);
    setStep("terrain");
  };

  const pick = (terrain: Terrain) => {
    if (leaving) return;
    setLeaving(terrain);
    window.setTimeout(() => chooseHome(terrain), 380);
  };

  // Step 1: Enter your name
  if (step === "name") {
    return (
      <div className={styles.root} role="dialog" aria-label="Enter your name">
        <Brand />
        <div className={styles.head}>
          <p className={styles.eyebrow}>Welcome to myworld</p>
          <h1 className={styles.title}>What's your name?</h1>
          <p className={styles.sub}>This is how your world will be known to visitors.</p>
        </div>
        <form onSubmit={handleNameSubmit} className={styles.nameForm}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className={styles.nameInput}
            autoFocus
            maxLength={40}
          />
          <button type="submit" className={styles.nameButton} disabled={!name.trim()}>
            Continue
          </button>
        </form>
      </div>
    );
  }

  // Step 2: Pick terrain
  return (
    <div className={`${styles.root} ${leaving ? styles.rootLeaving : ""}`} role="dialog" aria-label="Choose your world">
      <Brand />
      <div className={styles.head}>
        <p className={styles.eyebrow}>{name}'s world</p>
        <h1 className={styles.title}>Now, choose your town.</h1>
        <p className={styles.sub}>
          Every world has a floatplane — it lands on water or the airstrip, so neighbors can fly over either way.
        </p>
      </div>
      <div className={styles.cards}>
        {CHOICES.map(({ terrain, name: terrainName, blurb, art: Art }) => (
          <button key={terrain} type="button" className={styles.card} onClick={() => pick(terrain)}>
            <Art />
            <span className={styles.body}>
              <span className={styles.name}>{terrainName}</span>
              <span className={styles.blurb}>{blurb}</span>
              <span className={styles.pick}>{leaving === terrain ? "Taking off…" : "Build here"}</span>
            </span>
          </button>
        ))}
      </div>
      <p className={styles.foot}>You can visit the other shore any time — every world keeps its own look.</p>
    </div>
  );
}
