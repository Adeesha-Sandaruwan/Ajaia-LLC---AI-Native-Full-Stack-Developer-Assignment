"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { getPublicDocument, savePublicDocument, type RemoteDocument } from "@/lib/sharing-service";
import { DocumentEditor } from "@/components/DocumentEditor";
import { SetupScreen } from "@/components/SignInScreen";

export default function SharedLink({ token }: { token: string }) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [document, setDocument] = useState<RemoteDocument | null>(null);
  const [loading, setLoading] = useState(() => Boolean(client));
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!client) return;
    let active = true;
    void getPublicDocument(client, token).then((publicDocument) => {
      if (!active) return;
      if (!publicDocument) setError("This link is restricted, expired, or unavailable.");
      else setDocument({
        ...publicDocument,
        ownerId: "link-owner",
        sharedWith: [],
        sharePermissions: {},
        shareToken: token,
        publicPermission: publicDocument.permission,
        canEdit: publicDocument.permission === "editor",
      });
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this document.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, token]);

  useEffect(() => {
    if (!client || !document || !dirty) return;
    const timer = window.setTimeout(() => {
      void savePublicDocument(client, token, document.title, document.content)
        .then(() => setDirty(false))
        .catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : "Could not save changes."));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [client, document, dirty, token]);

  if (!hasSupabaseConfig()) return <SetupScreen />;
  if (loading) return <main className="public-share-shell"><p>Opening shared document…</p></main>;
  if (error || !document) return <main className="public-share-shell"><section className="public-link-message"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link><h1>Document unavailable</h1><p>{error || "This link is restricted, expired, or unavailable."}</p><Link href="/">Open Paper</Link></section></main>;

  const status = dirty ? "Saving changes…" : document.canEdit ? "Changes save automatically" : "Viewer access";
  const updateContent = (content: Record<string, unknown>) => {
    setDocument((current) => current ? { ...current, content } : current);
    setDirty(true);
  };
  const renameDocument = (title: string) => {
    setDocument((current) => current ? { ...current, title } : current);
    setDirty(true);
  };

  return <main className="public-share-shell">
    <header className="public-share-header"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link><span className="public-share-status">{status}</span></header>
    <div className="editor-layout" key={document.id}>
      <DocumentEditor document={document} currentUserId="public-link" onChange={updateContent} onRename={renameDocument} />
    </div>
    {error && <p className="public-save-error" role="alert">{error}</p>}
  </main>;
}
