import { useState, useRef, useEffect } from "react";
import { LogOut, User } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AuthModal } from "./AuthModal";
import styles from "./auth.module.css";

/** `quiet` steps back from the orange when the owner has a "Work with me" button beside it. */
export function UserMenu({ quiet = false }: { quiet?: boolean }) {
  const { user, loading, signOut } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showDropdown) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [showDropdown]);

  // Show create my own even while loading (Supabase check is fast)
  if (loading && !user) {
    return (
      <>
        <button type="button" className={`${styles.signInButton} ${quiet ? styles.signInQuiet : ""}`} onClick={() => setShowAuth(true)} data-account>
          <User size={16} strokeWidth={2.2} />
          <span className={styles.signInLong}>Create my own</span>
          <span className={styles.signInShort}>Make yours</span>
        </button>
        <AuthModal open={showAuth} onClose={() => setShowAuth(false)} />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <button type="button" className={`${styles.signInButton} ${quiet ? styles.signInQuiet : ""}`} onClick={() => setShowAuth(true)} data-account>
          <User size={16} strokeWidth={2.2} />
          <span className={styles.signInLong}>Create my own</span>
          <span className={styles.signInShort}>Make yours</span>
        </button>
        <AuthModal open={showAuth} onClose={() => setShowAuth(false)} />
      </>
    );
  }

  const displayName = user.user_metadata?.display_name || user.email?.split("@")[0] || "You";
  const initial = displayName[0]?.toUpperCase() || "?";

  return (
    <div className={styles.userMenu} ref={dropdownRef} data-account>
      <button
        type="button"
        className={styles.userButton}
        onClick={() => setShowDropdown(!showDropdown)}
      >
        <span className={styles.avatar}>{initial}</span>
        <span className={styles.userName}>{displayName}</span>
      </button>

      {showDropdown && (
        <div className={styles.dropdown}>
          <button
            type="button"
            className={styles.dropdownItem}
            onClick={() => {
              signOut();
              setShowDropdown(false);
            }}
          >
            <LogOut size={16} strokeWidth={2} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
