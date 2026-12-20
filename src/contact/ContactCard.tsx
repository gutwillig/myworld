import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, Copy, Mail, X } from "lucide-react";
import { track } from "@/analytics/track";
import { useWorldStore } from "@/store/world";
import { contactLabel, useContact, type ContactSpot } from "./contact";
import styles from "./contact.module.css";

/** Opens the contact card. Renders nothing for an owner who hasn't said how to reach them. */
export function ContactButton({ from, className }: { from: ContactSpot; className?: string }) {
  const name = useWorldStore((s) => s.world.ownerName);
  const has = useWorldStore((s) => !!s.world.contact);
  if (!has) return null;
  return (
    <button
      type="button"
      className={className ?? styles.button}
      data-contact
      onClick={() => {
        track("contact_open", { from });
        useContact.getState().show();
      }}
    >
      <Mail size={16} strokeWidth={2.4} aria-hidden /> {contactLabel(name)}
    </button>
  );
}

/** How to reach the owner of the world on screen. */
export function ContactCard() {
  const open = useContact((s) => s.open);
  const hide = useContact((s) => s.hide);
  const world = useWorldStore((s) => s.world);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const contact = world.contact;

  // Flying to someone else's world shouldn't carry this card along.
  useEffect(() => hide, [world.id, hide]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        hide();
      } else if (e.key === "Tab" && box.current) {
        // Keep the keyboard inside the card while it's up.
        const stops = [...box.current.querySelectorAll<HTMLElement>("a, button")];
        const last = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement === last || (e.shiftKey && document.activeElement === box.current)) {
          e.preventDefault();
          (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, [open, hide]);

  if (!open || !contact) return null;
  const { email, booking } = contact;

  const copy = async () => {
    if (!email) return;
    track("contact_copy");
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch {
      // No clipboard here: select it, so it's one keystroke to copy.
      const el = box.current?.querySelector("[data-address]");
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  };

  // On the body, so it sits above the tour and everything else.
  return createPortal(
    <div className={styles.overlay} onClick={hide}>
      <div className={styles.card} ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="contact-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className={styles.close} onClick={hide} aria-label="Close">
          <X size={20} strokeWidth={2.2} />
        </button>
        <h2 className={styles.title} id="contact-title">
          {contactLabel(world.ownerName)}
        </h2>
        {world.pitch?.trim() && <p className={styles.pitch}>{world.pitch}</p>}
        {email && (
          <>
            <a
              className={styles.primary}
              href={`mailto:${email}?subject=${encodeURIComponent(`Hi ${world.ownerName}, I saw your world`)}`}
              onClick={() => track("contact_email")}
            >
              <Mail size={18} strokeWidth={2.3} aria-hidden /> Email me
            </a>
            <div className={styles.address}>
              <span data-address>{email}</span>
              <button type="button" className={styles.copy} onClick={copy}>
                {copied ? <Check size={15} strokeWidth={2.6} aria-hidden /> : <Copy size={15} strokeWidth={2.2} aria-hidden />}
                <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </>
        )}
        {booking && (
          <a className={email ? styles.secondary : styles.primary} href={booking} target="_blank" rel="noopener noreferrer" onClick={() => track("contact_book")}>
            <CalendarDays size={18} strokeWidth={2.2} aria-hidden /> Book a call
          </a>
        )}
      </div>
    </div>,
    document.body,
  );
}
