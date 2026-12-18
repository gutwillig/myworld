import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, Check } from "lucide-react";
import { worldPath } from "@/app/NeighborsMenu";
import type { Building } from "@/store/types";
import { useWorldStore } from "@/store/world";
import { saveClaim } from "./claim";
import { CONNECTIONS } from "./flag";
import { type Colleague, findColleagues } from "./lookup";
import styles from "./connections.module.css";

type Props = { building: Building };

/**
 * Under a building's story: who else has this place in their world, and for visitors an
 * "I worked here" that adds it to their own world, which is what connects the two of them.
 */
export function AlsoHere({ building }: Props) {
  const navigate = useNavigate();
  const currentId = useWorldStore((s) => s.currentId);
  const homeId = useWorldStore((s) => s.homeId);
  const home = useWorldStore((s) => s.worlds[s.homeId]);
  const started = useWorldStore((s) => s.started);
  const ownerName = useWorldStore((s) => s.world.ownerName);
  const isHome = currentId === homeId;
  const [people, setPeople] = useState<Colleague[]>([]);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!CONNECTIONS || building.parentId) return;
    let live = true;
    findColleagues(building.slug, currentId).then((c) => live && setPeople(c));
    return () => {
      live = false;
    };
  }, [building.slug, building.parentId, currentId]);

  if (!CONNECTIONS || building.parentId) return null;
  const mine = !!home && home.buildings.some((b) => b.slug === building.slug);
  const others = people.filter((p) => p.worldId !== homeId);
  if (isHome && !others.length) return null;

  const claim = (status: "active" | "past") => {
    saveClaim({ name: building.name, type: building.type, status, fromOwner: ownerName, fromSlug: building.slug });
    // With a world of your own the plane takes you home to build it; otherwise you start one.
    if (started && home) navigate(worldPath(home, homeId));
    else navigate("/");
  };

  return (
    <div className={styles.box}>
      {others.length > 0 && (
        <div className={styles.row}>
          <span className={styles.label}>{isHome ? "Also here" : "Also worked here"}</span>
          <ul className={styles.people}>
            {others.slice(0, 6).map((p) => (
              <li key={p.worldId}>
                <button type="button" className={styles.person} onClick={() => navigate(`/w/${p.slug}`)} title={`Fly to ${p.ownerName}\u2019s world`}>
                  <span className={styles.avatar} aria-hidden>
                    {p.ownerName[0]?.toUpperCase()}
                  </span>
                  {p.ownerName}
                </button>
              </li>
            ))}
            {others.length > 6 && <li className={styles.more}>{`+${others.length - 6}`}</li>}
          </ul>
        </div>
      )}

      {!isHome &&
        (mine ? (
          <p className={styles.yours}>
            <Check size={15} strokeWidth={2.6} aria-hidden /> {`It\u2019s in your world too, so you and ${ownerName} are connected.`}
          </p>
        ) : asking ? (
          <div className={styles.ask}>
            <span className={styles.question}>{`Nice. Are you still at ${building.name}?`}</span>
            <div className={styles.choices}>
              <button type="button" className={styles.choice} onClick={() => claim("active")}>
                Still there
              </button>
              <button type="button" className={styles.choice} onClick={() => claim("past")}>
                Not anymore
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={styles.claim} onClick={() => setAsking(true)}>
            <Briefcase size={15} strokeWidth={2.3} aria-hidden /> I worked here too
          </button>
        ))}
    </div>
  );
}
