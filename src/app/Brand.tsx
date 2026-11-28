import { Link } from "react-router-dom";
import { useWorldStore } from "@/store/world";
import styles from "./chrome.module.css";

/** The owner's world title. */
export function Brand() {
  const ownerName = useWorldStore((s) => s.world.ownerName);
  return (
    <Link to="/" className={styles.brand} aria-label={`${ownerName}'s World`}>
      <span className={styles.worldTitle}>{ownerName}&rsquo;s World</span>
    </Link>
  );
}
