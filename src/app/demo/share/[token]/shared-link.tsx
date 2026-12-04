"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DocumentEditor } from "@/components/DocumentEditor";
import { DEFAULT_DEMO_USER_ID, loadDemoDocuments, saveDemoDocuments } from "@/lib/demo-sharing";
import type { RemoteDocument } from "@/lib/sharing-service";

export default function DemoSharedLink({ token }: { token: string }) {
  const [documents, setDocuments] = useState<RemoteDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const document = useMemo(() => documents.find((item) => item.shareToken === token && item.publicPermission !== "restricted") ?? null, [documents, token]);

  useEffect(() => {
    let active = true;
    void loadDemoDocuments(DEFAULT_DEMO_USER_ID).then((saved) => {
      if (active) setDocuments(saved);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Could not load the demo document.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      void saveDemoDocuments(documents).then(() => setDirty(false)).catch((saveError: unknown) => {
        setError(saveError instanceof Error ? saveError.message : "Could not save this document.");
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [documents, dirty]);

  const updateDocument = (id: string, updates: Partial<RemoteDocument>) => {
    setDocuments((current) => current.map((item) => item.id === id ? { ...item, ...updates, updatedAt: Date.now() } : item));
    setDirty(true);
  };

  if (loading) return <main className="public-share-shell"><p>Opening demo link…</p></main>;
  if (!document) return <main className="public-share-shell"><section className="public-link-message"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link><h1>Demo link unavailable</h1><p>{error || "This link is restricted or the demo document is not saved in this browser."}</p><Link href="/">Return to the demo</Link></section></main>;

  const sharedDocument = { ...document, ownerId: "demo-link-visitor", canEdit: document.publicPermission === "editor" };
  return <main className="public-share-shell">
    <header className="public-share-header"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link><span className="public-share-status">{dirty ? "Saving on this device…" : document.publicPermission === "editor" ? "Demo editor link · local only" : "Demo viewer link · local only"}</span></header>
    <div className="editor-layout" key={document.id}>
      <DocumentEditor document={sharedDocument} currentUserId="demo-link-viewer" onChange={(content) => updateDocument(document.id, { content })} onRename={(title) => updateDocument(document.id, { title })} />
    </div>
    {error && <p className="public-save-error" role="alert">{error}</p>}
  </main>;
}
