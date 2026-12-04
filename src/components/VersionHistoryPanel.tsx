"use client";

import { useEffect, useState } from "react";
import { Clock3, RotateCcw, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentVersion, RemoteDocument } from "@/lib/sharing-service";
import { listDocumentVersions } from "@/lib/document-activity";

export function VersionHistoryPanel({
  document,
  client,
  demoMode,
  onRestore,
  onClose,
}: {
  document: RemoteDocument;
  client: SupabaseClient | null;
  demoMode: boolean;
  onRestore: (version: DocumentVersion) => void;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (demoMode) { setVersions(document.versions ?? []); return; }
      if (!client) { setVersions([]); return; }
      void listDocumentVersions(client, document.id).then((history) => { if (active) setVersions(history); })
        .catch((loadError: unknown) => { if (active) setError(loadError instanceof Error ? loadError.message : "Could not load version history."); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, document.id, document.versions, demoMode]);

  const restore = (version: DocumentVersion) => {
    setRestoring(true);
    onRestore(version);
    window.setTimeout(() => setRestoring(false), 350);
  };

  return <aside className="activity-panel" aria-label="Version history">
    <header className="activity-panel-header"><div><p className="activity-eyebrow">DOCUMENT HISTORY</p><h2>Version history</h2></div><button aria-label="Close version history" onClick={onClose}><X size={17} /></button></header>
    <p className="history-intro">Saved snapshots are created as you edit. Restore any version to continue from that point.</p>
    {error && <p className="activity-error" role="alert">{error}</p>}
    <div className="version-list">{versions.length === 0 ? <div className="activity-empty"><Clock3 size={20} /><p>Your first saved version will appear after an edit.</p></div> : versions.map((version) => <article className="version-card" key={version.id}>
      <span className="version-marker"><Clock3 size={14} /></span><div className="version-copy"><strong>{version.title}</strong><small>{new Date(version.createdAt).toLocaleString()}</small><small>{demoMode ? "Saved on this device" : version.createdBy ? `Editor ${version.createdBy.slice(0, 8)}` : "Shared link edit"}</small></div>
      <button onClick={() => restore(version)} disabled={restoring || !document.canEdit} title={document.canEdit ? "Restore this version" : "You need edit access to restore a version"}><RotateCcw size={14} />Restore</button>
    </article>)}</div>
  </aside>;
}
