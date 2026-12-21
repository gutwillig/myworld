import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Mail, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useWorldStore } from "@/store/world";
import styles from "./auth.module.css";

type AuthModalProps = {
  open: boolean;
  onClose: () => void;
  /** Message shown above the form */
  prompt?: string;
  /** "signin" for people who already have a world: no name field, says "Sign in". */
  mode?: "create" | "signin";
};

/** Rendered on the body: inside the header it would stack underneath the build bar. */
export function AuthModal({ open, onClose, prompt, mode = "create" }: AuthModalProps) {
  const [signingIn, setSigningIn] = useState(mode === "signin");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const { sendMagicLink } = useAuth();
  const started = useWorldStore((s) => s.started);

  useEffect(() => {
    if (open) setSigningIn(mode === "signin");
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error } = await sendMagicLink(email, (!signingIn && displayName.trim()) || undefined);
    setLoading(false);

    if (error) {
      setError(error.message);
    } else {
      setSent(true);
    }
  };

  if (sent) {
    return createPortal(
      <div className={styles.overlay} onClick={onClose}>
        <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <X size={20} strokeWidth={2} />
          </button>

          <div className={styles.sent}>
            <Mail size={32} strokeWidth={1.5} />
            <h2 className={styles.title}>Check your email</h2>
            <p className={styles.prompt}>
              We sent a magic link to <strong>{email}</strong>. Click the link to sign in.
            </p>
            {started && (
              <p className={styles.prompt}>
                Open it <strong>in this browser</strong>, where your world is, so we can save it.
              </p>
            )}
            <button type="button" className={styles.submitAlt} onClick={onClose}>
              Got it
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <X size={20} strokeWidth={2} />
        </button>

        <h2 className={styles.title}>{signingIn ? "Sign in" : "Create your world"}</h2>
        {signingIn ? (
          <p className={styles.prompt}>Use the email you made your world with.</p>
        ) : (
          prompt && <p className={styles.prompt}>{prompt}</p>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          {!signingIn && (
          <label className={styles.field}>
            <span>Your name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex"
              autoComplete="name"
            />
          </label>
          )}

          <label className={styles.field}>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.submit} disabled={loading}>
            {loading ? "Sending..." : "Send magic link"}
          </button>

          <p className={styles.hint}>
            No password needed — we'll email you a link to sign in.
          </p>
        </form>

        <p className={styles.switch}>
          {signingIn ? "New here? " : "Already have a world? "}
          <button type="button" onClick={() => (setSigningIn(!signingIn), setError(null))}>
            {signingIn ? "Create one" : "Sign in"}
          </button>
        </p>
      </div>
    </div>,
    document.body,
  );
}
