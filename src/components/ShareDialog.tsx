"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Copy, Link2, LockKeyhole, Plus, UserRound, X } from "lucide-react";
import type { Permission, PublicPermission, RemoteDocument } from "@/lib/sharing-service";
import { DEMO_USERS } from "@/lib/demo-sharing";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const realSuggestedPeople = [
  { name: "Maya Chen", email: "maya@example.com", initials: "MC" },
  { name: "Jordan Lee", email: "jordan@example.com", initials: "JL" },
  { name: "Sam Rivera", email: "sam@example.com", initials: "SR" },
];

export function ShareDialog({
  document,
  userEmail,
  linkUrl,
  demoMode = false,
  onGrant,
  onRevoke,
  onPermissionChange,
  onLinkPermissionChange,
  onClose,
}: {
  document: RemoteDocument;
  userEmail: string;
  linkUrl: string;
  demoMode?: boolean;
  onGrant: (email: string, permission: Permission) => Promise<void>;
  onRevoke: (email: string) => Promise<void>;
  onPermissionChange: (email: string, permission: Permission) => Promise<void>;
  onLinkPermissionChange: (permission: PublicPermission) => Promise<void>;
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<Permission>("viewer");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimeout = useRef<number | null>(null);
  const suggestedPeople = demoMode
    ? DEMO_USERS.map((person) => ({ name: person.name, email: person.email, initials: person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() }))
    : realSuggestedPeople;

  const showToast = (text: string) => {
    if (toastTimeout.current !== null) window.clearTimeout(toastTimeout.current);
    setToast(text);
    toastTimeout.current = window.setTimeout(() => {
      setToast("");
      toastTimeout.current = null;
    }, 3200);
  };

  useEffect(() => () => {
    if (toastTimeout.current !== null) window.clearTimeout(toastTimeout.current);
  }, []);

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage("");
      showToast(successMessage);
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update sharing."); }
    finally { setBusy(false); }
  };

  const submitPerson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!emailPattern.test(normalized)) { setMessage("Enter a valid email address."); return; }
    if (normalized === userEmail.toLowerCase()) { setMessage("You already own this document."); return; }
    await runAction(() => onGrant(normalized, permission), demoMode
      ? `Access granted to ${normalized}. Switch to that demo account to view the document.`
      : `Invitation sent to ${normalized}. They can open this document after signing in.`);
    setEmail("");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkUrl);
      setCopied(true);
      showToast("Link copied. Anyone with it can open this document.");
    } catch {
      setMessage("Could not copy the link. Copy it from the address bar instead.");
    }
  };

  return <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="share-dialog real-share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title">
      <header className="share-dialog-header">
        <div><p className="share-eyebrow">DOCUMENT ACCESS</p><h2 id="share-dialog-title">Share “{document.title}”</h2></div>
        <button className="share-close-button" aria-label="Close sharing dialog" onClick={onClose}><X size={18} /></button>
      </header>
      <div className="suggested-people">
        <p>Suggested people</p>
        <div>{suggestedPeople.filter((person) => person.email !== userEmail && !document.sharedWith.includes(person.email)).map((person, index) => <button key={person.email} className="suggested-person" onClick={() => setEmail(person.email)} disabled={busy} title={`Add ${person.name}`}>
          <span className={`suggested-avatar suggested-avatar-${index}`}>{person.initials}</span><span>{person.name}</span><Plus size={13} />
        </button>)}</div>
      </div>
      <form className="add-person-form" onSubmit={submitPerson}>
        <label htmlFor="share-email-input">Add people</label>
        <div className="add-person-controls real-add-person-controls">
          <span className="share-input-icon"><UserRound size={15} /></span><input id="share-email-input" type="email" autoComplete="email" placeholder="Add people by email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <select aria-label="New person's access" value={permission} onChange={(event) => setPermission(event.target.value as Permission)}><option value="viewer">Viewer</option><option value="editor">Editor</option></select>
          <button className="grant-access-button" type="submit" disabled={busy || !email.trim()}>{busy ? "Saving…" : "Share"}</button>
        </div>
      </form>

      <h3 className="people-access-title">People with access</h3>
      <div className="share-people-list">
        <div className="share-person-row">
          <span className="person-avatar">{userEmail.slice(0, 2).toUpperCase()}</span>
          <span className="person-copy"><strong>{userEmail} (you)</strong><span>Signed-in account</span></span>
          <span className="access-badge owner-badge">Owner</span>
        </div>
        {document.sharedWith.map((sharedEmail) => <div className="share-person-row" key={sharedEmail}>
          <span className="person-avatar person-avatar-shared">{sharedEmail.slice(0, 2).toUpperCase()}</span>
          <span className="person-copy"><strong>{sharedEmail}</strong><span>Access granted by you</span></span>
          <select aria-label={`Access for ${sharedEmail}`} className="person-permission-select" value={document.sharePermissions[sharedEmail] ?? "viewer"} disabled={busy} onChange={(event) => void runAction(() => onPermissionChange(sharedEmail, event.target.value as Permission), `Access updated for ${sharedEmail}.`)}><option value="viewer">Viewer</option><option value="editor">Editor</option></select>
          <button className="remove-access-button" disabled={busy} onClick={() => void runAction(() => onRevoke(sharedEmail), `Access removed for ${sharedEmail}.`)}>Remove</button>
        </div>)}
        {document.sharedWith.length === 0 && <p className="no-shares-yet"><UserRound size={15} />Only you have access right now.</p>}
      </div>

      <h3 className="people-access-title general-access-title">General access</h3>
      <div className="general-access-row">
        <span className={`link-access-icon ${document.publicPermission === "restricted" ? "link-access-restricted" : ""}`} aria-hidden="true">{document.publicPermission === "restricted" ? <LockKeyhole size={17} /> : <Link2 size={17} />}</span>
        <div className="general-access-copy">
          <select aria-label="General link access" value={document.publicPermission === "restricted" ? "restricted" : "anyone"} disabled={busy} onChange={(event) => {
            const next = event.target.value === "restricted" ? "restricted" : document.publicPermission === "editor" ? "editor" : "viewer";
            void runAction(() => onLinkPermissionChange(next), next === "restricted" ? "Link access turned off." : "Anyone with the link can access this document.");
          }}><option value="restricted">Restricted</option><option value="anyone">Anyone with the link</option></select>
          <span>{document.publicPermission === "restricted" ? "Only people added above can open" : "Anyone on the Internet with this link can view or edit"}</span>
        </div>
        {document.publicPermission !== "restricted" && <select aria-label="Link access permission" className="person-permission-select link-permission-select" value={document.publicPermission} disabled={busy} onChange={(event) => void runAction(() => onLinkPermissionChange(event.target.value as PublicPermission), `Anyone with the link can ${event.target.value === "editor" ? "edit" : "view"}.`)}><option value="viewer">Viewer</option><option value="editor">Editor</option></select>}
      </div>
      <footer className="share-dialog-footer">
        <p className="share-demo-note">{demoMode ? "Demo sharing is simulated with seeded accounts in this browser. Shared links also open only in this browser." : "People added by email receive a sign-in link. They must sign in with that address to open this document."} Link access works for anyone who has the copied link.</p>
        <div className="share-footer-actions">
          {document.publicPermission !== "restricted" && <button className="copy-share-link-button" onClick={() => void copyLink()}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy link"}</button>}
          <button className="share-done-button" onClick={onClose}>Done</button>
        </div>
      </footer>
      {message && <p className={`share-feedback ${/could not|valid|rate limit|not sent|not authorized|blocked/i.test(message) ? "share-feedback-error" : ""}`} role="status">{message}</p>}
    </section>
    {toast && <div className="share-toast" role="status"><span><Check size={14} /></span>{toast}</div>}
  </div>;
}
