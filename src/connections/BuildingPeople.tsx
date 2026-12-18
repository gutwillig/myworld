import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, X } from "lucide-react";
import { toast } from "sonner";
import { worldPath } from "@/app/NeighborsMenu";
import { track } from "@/analytics/track";
import { useAuth } from "@/lib/auth";
import type { Building } from "@/store/types";
import { slugify, useWorldStore } from "@/store/world";
import { saveClaim } from "./claim";
import { ask, loadPeople, readAsked, remove, usePeople, type Relation } from "./people";
import styles from "./connections.module.css";

const ROLE: Record<Relation, string> = { worked: "Worked here", project: "Worked on this" };

/**
 * At the foot of a building's card: a quiet way for a visitor to say they were part of it, and
 * (only when clicked) who else was. Nobody is listed until the owner approves them.
 */
export function BuildingPeople({ building }: { building: Building }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const worldId = useWorldStore((s) => s.currentId);
  const homeId = useWorldStore((s) => s.homeId);
  const home = useWorldStore((s) => s.worlds[s.homeId]);
  const started = useWorldStore((s) => s.started);
  const ownerName = useWorldStore((s) => s.world.ownerName);
  const all = usePeople((s) => s.byWorld[worldId]);
  const [view, setView] = useState<"closed" | "list" | "form" | "sent">("closed");
  const [relation, setRelation] = useState<Relation>("worked");
  const [name, setName] = useState(started && home ? home.ownerName : "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void loadPeople(worldId);
  }, [worldId]);

  if (!all) return null;
  const isHome = worldId === homeId;
  const people = all.filter((p) => p.buildingId === building.id);
  const asked = readAsked().some((a) => a.buildingId === building.id);
  if (isHome && !people.length) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const wrong = await ask({
      buildingId: building.id,
      name: name.trim(),
      relation,
      email: user?.email ?? email.trim(),
    });
    setBusy(false);
    if (wrong) setProblem(wrong);
    else {
      setView("sent");
      track("people_ask", { building: building.name });
    }
  };

  const mine = started && !!home?.buildings.some((b) => b.slug === slugify(building.name));
  // Puts a copy in their own world. It's theirs from then on: look, story, name, everything.
  const build = () => {
    saveClaim({ name: building.name, type: building.type, status: building.status, fromOwner: ownerName });
    navigate(started && home ? worldPath(home, homeId) : "/");
  };

  const takeOff = async (id: string, who: string) => {
    if (await remove(id)) void loadPeople(worldId, true);
    else toast(`Couldn\u2019t remove ${who} right now.`);
  };

  return (
    // Typing here shouldn't also steer the town, the tour or the museum.
    <div className={styles.box} onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}>
      {(view === "closed" || view === "list") && (
        <div className={styles.links}>
          {!isHome &&
            (asked ? (
              <span className={styles.quiet}>{`You\u2019ve asked ${ownerName} to add you`}</span>
            ) : (
              <button type="button" className={styles.link} onClick={() => setView("form")}>
                I was part of this
              </button>
            ))}
          {people.length > 0 && (
            <button type="button" className={styles.link} aria-expanded={view === "list"} onClick={() => setView(view === "list" ? "closed" : "list")}>
              {view === "list" ? "Hide people" : "Who else was here?"}
            </button>
          )}
        </div>
      )}

      {view === "list" && (
        <ul className={styles.people}>
          {people.map((p) => (
            <li key={p.id} className={styles.person}>
              {p.slug ? (
                <button type="button" className={styles.visit} onClick={() => navigate(`/w/${p.slug}`)} title={`Fly to ${p.name}\u2019s world`}>
                  {p.name} <ArrowRight size={13} strokeWidth={2.4} aria-hidden />
                </button>
              ) : (
                <span className={styles.who}>{p.name}</span>
              )}
              <span className={styles.role}>{ROLE[p.relation]}</span>
              {isHome && (
                <button type="button" className={styles.takeOff} onClick={() => takeOff(p.id, p.name)} aria-label={`Remove ${p.name}`}>
                  <X size={14} strokeWidth={2.4} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {view === "form" && (
        <form className={styles.form} onSubmit={submit}>
          <div className={styles.choices} role="radiogroup" aria-label="How were you involved?">
            {(["worked", "project"] as const).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={relation === r} className={styles.choice} onClick={() => setRelation(r)}>
                {r === "worked" ? "I worked here" : `I worked on this with ${ownerName}`}
              </button>
            ))}
          </div>
          <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" autoComplete="name" maxLength={60} required />
          {!user && (
            <input className={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" aria-label="Your email" autoComplete="email" maxLength={200} required />
          )}
          <p className={styles.quiet}>{`${ownerName} says yes before your name shows. Only ${ownerName} sees your email.`}</p>
          {problem && (
            <p className={styles.problem} role="alert">{`${problem}. Try again?`}</p>
          )}
          <div className={styles.links}>
            <button type="submit" className={styles.send} disabled={busy || !name.trim()}>
              {busy ? "Sending\u2026" : `Ask ${ownerName}`}
            </button>
            <button type="button" className={styles.link} onClick={() => setView("closed")}>
              Never mind
            </button>
          </div>
        </form>
      )}

      {view === "sent" && (
        <div className={styles.form} role="status">
          <p className={styles.sent}>{`Sent. Your name shows up here once ${ownerName} says yes.`}</p>
          {!mine && (
            <button type="button" className={styles.send} onClick={build}>
              {started ? `Add ${building.name} to my world` : `Build my own world with ${building.name} in it`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
