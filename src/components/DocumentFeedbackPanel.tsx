"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, MessageSquare, Send, X } from "lucide-react";
import type { User, SupabaseClient } from "@supabase/supabase-js";
import type { DocumentFeedback, FeedbackKind, FeedbackStatus, RemoteDocument } from "@/lib/sharing-service";
import { addDocumentFeedback, listDocumentFeedback, setDocumentFeedbackStatus } from "@/lib/document-activity";

export function DocumentFeedbackPanel({
  document,
  client,
  user,
  currentUserId,
  userEmail,
  demoMode,
  onDemoUpdate,
  onClose,
}: {
  document: RemoteDocument;
  client: SupabaseClient | null;
  user: User | null;
  currentUserId: string;
  userEmail: string;
  demoMode: boolean;
  onDemoUpdate: (feedback: DocumentFeedback[]) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<DocumentFeedback[]>([]);
  const [kind, setKind] = useState<FeedbackKind>("comment");
  const [body, setBody] = useState("");
  const [suggestedText, setSuggestedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (demoMode) { setItems(document.feedback ?? []); return; }
      if (!client) { setItems([]); return; }
      void listDocumentFeedback(client, document.id).then((feedback) => { if (active) setItems(feedback); })
        .catch((loadError: unknown) => { if (active) setError(loadError instanceof Error ? loadError.message : "Could not load comments."); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, document.id, document.feedback, demoMode]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError("");
    try {
      const item: DocumentFeedback = demoMode
        ? { id: crypto.randomUUID(), kind, body: body.trim(), suggestedText: suggestedText.trim() || undefined, status: "open", authorId: currentUserId, authorEmail: userEmail, createdAt: Date.now() }
        : client && user ? await addDocumentFeedback(client, document.id, user, { kind, body, suggestedText }) : (() => { throw new Error("Sign in again to add feedback."); })();
      const next = [item, ...items];
      setItems(next);
      if (demoMode) onDemoUpdate(next);
      setBody("");
      setSuggestedText("");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not add feedback.");
    } finally { setBusy(false); }
  };

  const setStatus = async (item: DocumentFeedback, status: FeedbackStatus) => {
    setError("");
    try {
      if (!demoMode && client) await setDocumentFeedbackStatus(client, item.id, status);
      const next = items.map((current) => current.id === item.id ? { ...current, status } : current);
      setItems(next);
      if (demoMode) onDemoUpdate(next);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update feedback.");
    }
  };

  return <aside className="activity-panel" aria-label="Comments and suggestions">
    <header className="activity-panel-header"><div><p className="activity-eyebrow">DOCUMENT DISCUSSION</p><h2>Comments & suggestions</h2></div><button aria-label="Close comments" onClick={onClose}><X size={17} /></button></header>
    <form className="feedback-form" onSubmit={(event) => void submit(event)}>
      <label htmlFor="feedback-kind">Add to the conversation</label>
      <select id="feedback-kind" value={kind} onChange={(event) => setKind(event.target.value as FeedbackKind)}><option value="comment">Comment</option><option value="suggestion">Suggestion</option></select>
      <textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder={kind === "suggestion" ? "Explain your suggestion…" : "Write a comment…"} rows={3} maxLength={2000} required />
      {kind === "suggestion" && <input value={suggestedText} onChange={(event) => setSuggestedText(event.target.value)} placeholder="Suggested replacement text (optional)" maxLength={500} />}
      <button className="feedback-submit" type="submit" disabled={busy || !body.trim()}><Send size={14} />{busy ? "Adding…" : `Add ${kind}`}</button>
    </form>
    {error && <p className="activity-error" role="alert">{error}</p>}
    <div className="feedback-list">{items.length === 0 ? <div className="activity-empty"><MessageSquare size={20} /><p>No comments yet. Start the discussion.</p></div> : items.map((item) => <article className="feedback-card" key={item.id}>
      <div className="feedback-card-top"><span className="feedback-avatar">{item.authorEmail.slice(0, 2).toUpperCase()}</span><div><strong>{item.authorEmail}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><span className={`feedback-kind feedback-kind-${item.kind}`}>{item.kind}</span></div>
      <p className="feedback-body">{item.body}</p>{item.suggestedText && <blockquote className="suggested-text">{item.suggestedText}</blockquote>}
      <div className="feedback-card-bottom"><span className={`feedback-status status-${item.status}`}>{item.status}</span>{item.status === "open" && (item.kind === "comment" ? <button onClick={() => void setStatus(item, "resolved")}>Resolve</button> : <><button onClick={() => void setStatus(item, "accepted")}><Check size={12} />Accept</button><button onClick={() => void setStatus(item, "rejected")}>Decline</button></>)}</div>
    </article>)}</div>
  </aside>;
}

