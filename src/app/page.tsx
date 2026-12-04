"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import {
  AlignLeft,
  AlertCircle,
  Check,
  ChevronRight,
  Clock3,
  FileText,
  FileDown,
  FolderOpen,
  History,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Plus,
  Search,
  Share2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { DocumentEditor } from "@/components/DocumentEditor";
import { CollaborationPresence } from "@/components/CollaborationPresence";
import { DocumentFeedbackPanel } from "@/components/DocumentFeedbackPanel";
import { ShareDialog } from "@/components/ShareDialog";
import { VersionHistoryPanel } from "@/components/VersionHistoryPanel";
import { SetupScreen, SignInScreen } from "@/components/SignInScreen";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { explainEmailSendError } from "@/lib/auth-email-errors";
import { downloadMarkdown } from "@/lib/document-export";
import { loadDocuments as loadLocalDocuments } from "@/lib/document-storage";
import { DEFAULT_DEMO_USER_ID, DEMO_ACCOUNT_KEY, DEMO_MODE_KEY, DEMO_USERS, getDemoUser, loadDemoDocuments, localToDemoDocument, saveDemoDocuments } from "@/lib/demo-sharing";
import {
  createRemoteDocument,
  listDocuments,
  saveRemoteDocument,
  setLinkAccess,
  setPersonAccess,
  type Permission,
  type PublicPermission,
  type RemoteDocument,
} from "@/lib/sharing-service";

const emptyContent = { type: "doc", content: [{ type: "paragraph" }] };
const demoAccountIds = ["adeesha", "maya", "jordan"];

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function getDocumentPreview(content: Record<string, unknown>) {
  const text: string[] = [];
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    const node = value as Record<string, unknown>;
    if (typeof node.text === "string") text.push(node.text);
    if (Array.isArray(node.content)) node.content.forEach(collect);
  };
  collect(content);
  return text.join(" ").trim();
}

function editedLabel(timestamp: number) {
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return "Edited just now";
  if (elapsed < 60 * 60_000) return `Edited ${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) return `Edited ${Math.floor(elapsed / (60 * 60_000))}h ago`;
  return `Edited ${new Date(timestamp).toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

function DocumentNavItem({
  document,
  active,
  detail,
  collapsed,
  canShare,
  onClick,
  onShare,
}: {
  document: RemoteDocument;
  active: boolean;
  detail: string;
  collapsed: boolean;
  canShare: boolean;
  onClick: () => void;
  onShare: () => void;
}) {
  return <div className={`document-nav-wrap ${active ? "document-nav-wrap-active" : ""}`}>
    <button onClick={onClick} className="document-nav-item" aria-current={active ? "page" : undefined} title={collapsed ? document.title : undefined}>
      <FileText size={17} strokeWidth={1.7} aria-hidden="true" />
      <span className="nav-document-copy"><span className="nav-document-title">{document.title}</span><span className="nav-document-date">{detail}</span></span>
    </button>
    {canShare && !collapsed && <button className="nav-share-action" onClick={onShare} aria-label={`Share ${document.title}`} title="Share document"><Share2 size={14} /></button>}
  </div>;
}

function DocumentCard({ document, owned, onOpen, index }: { document: RemoteDocument; owned: boolean; onOpen: () => void; index: number }) {
  const preview = getDocumentPreview(document.content);
  const initials = document.ownerEmail.slice(0, 2).toUpperCase() || "U";
  return <button className="document-card" onClick={onOpen} style={{ animationDelay: `${index * 55}ms` }}>
    <span className="document-card-preview" aria-hidden="true">
      <span className="preview-paper">
        <span className="preview-heading" />
        <span className="preview-line preview-line-long" />
        <span className="preview-line" />
        <span className="preview-line preview-line-short" />
        <span className="preview-snippet">{preview || "A blank page, ready for your next idea."}</span>
      </span>
    </span>
    <span className="document-card-info">
      <span className="document-card-title">{document.title}</span>
      <span className="document-card-edited"><Clock3 size={13} aria-hidden="true" />{editedLabel(document.updatedAt)}</span>
      <span className="document-card-footer">
        <span className={`owner-avatar ${owned ? "owner-avatar-self" : ""}`} aria-label={owned ? "Owned by you" : `Owned by ${document.ownerEmail}`}>{initials}</span>
        <span className={`ownership-badge ${owned ? "ownership-badge-owned" : ""}`}>{owned ? "Owned" : "Shared"}</span>
      </span>
    </span>
    <ChevronRight className="document-card-arrow" size={17} aria-hidden="true" />
  </button>;
}

export default function Home() {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [demoUserId, setDemoUserId] = useState<string>(DEFAULT_DEMO_USER_ID);
  const [documents, setDocuments] = useState<RemoteDocument[]>([]);
  const [dirtyDocumentIds, setDirtyDocumentIds] = useState<Set<string>>(() => new Set());
  const [saveStatus, setSaveStatus] = useState("Saved to your account");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState("My workspace");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(true);
  const [documentFilter, setDocumentFilter] = useState<"all" | "owned" | "shared">("all");
  const [documentSearch, setDocumentSearch] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [activityPanel, setActivityPanel] = useState<"comments" | "history" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [pageError, setPageError] = useState("");
  const [localDrafts, setLocalDrafts] = useState<Array<{ id: string; title: string; content: Record<string, unknown>; updatedAt: number }>>([]);
  const [localDraftsImported, setLocalDraftsImported] = useState(false);
  const [importingLocalDrafts, setImportingLocalDrafts] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const documentsRef = useRef(documents);
  const demoSnapshotBaseline = useRef(new Map<string, { title: string; content: Record<string, unknown> }>());
  const demoSnapshotsInitialized = useRef(false);

  useEffect(() => { documentsRef.current = documents; }, [documents]);
  useEffect(() => {
    let subscription: { unsubscribe: () => void } | undefined;
    const timer = window.setTimeout(() => {
      try { setWorkspaceName(window.localStorage.getItem("papertrail.workspace-name.v1") || "My workspace"); }
      catch { /* Workspace names are optional when browser storage is disabled. */ }
      try {
        if (window.localStorage.getItem(DEMO_MODE_KEY) === "true") {
          const savedDemoUser = window.localStorage.getItem(DEMO_ACCOUNT_KEY);
          if (savedDemoUser && DEMO_USERS.some((user) => user.id === savedDemoUser)) setDemoUserId(savedDemoUser);
          setDemoMode(true);
          setAuthReady(true);
          return;
        }
      } catch { /* Demo mode can still be selected for this tab if storage is disabled. */ }
      if (!client) { setAuthReady(true); return; }
      const auth = client.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
        setAuthReady(true);
      });
      subscription = auth.data.subscription;
      void client.auth.getUser().then(({ data, error }) => {
        const expectedNoSession = error?.name === "AuthSessionMissingError" || error?.message === "Auth session missing!";
        if (error && !expectedNoSession) setPageError(error.message);
        setUser(data.user);
        setAuthReady(true);
      }).catch((error: unknown) => {
        setPageError(error instanceof Error ? error.message : "Could not check your sign-in session.");
        setAuthReady(true);
      });
    }, 0);
    return () => { window.clearTimeout(timer); subscription?.unsubscribe(); };
  }, [client]);

  useEffect(() => {
    try { window.localStorage.setItem("papertrail.workspace-name.v1", workspaceName); }
    catch { /* Workspace naming does not affect document access. */ }
  }, [workspaceName]);

  useEffect(() => {
    if (demoMode) {
      let active = true;
      const timer = window.setTimeout(() => {
        setLoadingDocuments(true);
        void loadDemoDocuments(demoUserId).then((saved) => {
          if (!active) return;
          setDocuments(saved);
          setActiveId((current) => saved.some((document) => document.id === current) ? current : null);
          setLocalDrafts([]);
          setDemoLoaded(true);
        }).catch((error: unknown) => {
          if (active) setPageError(error instanceof Error ? error.message : "Could not load the local demo workspace.");
        }).finally(() => { if (active) setLoadingDocuments(false); });
      }, 0);
      return () => { active = false; window.clearTimeout(timer); };
    }
    if (!client || !user) {
      const timer = window.setTimeout(() => { setDocuments([]); setActiveId(null); setLoadingDocuments(false); }, 0);
      return () => window.clearTimeout(timer);
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingDocuments(true);
      setPageError("");
      void Promise.all([
        listDocuments(client, user),
        loadLocalDocuments("adeesha", demoAccountIds),
      ]).then(([remoteDocuments, oldLocalDocuments]) => {
        if (!active) return;
        setDocuments(remoteDocuments);
        setActiveId((current) => remoteDocuments.some((document) => document.id === current) ? current : remoteDocuments[0]?.id ?? null);
        setLocalDrafts(oldLocalDocuments.documents);
        try { setLocalDraftsImported(window.localStorage.getItem(`papertrail.remote-imported.${user.id}`) === "true"); }
        catch { setLocalDraftsImported(false); }
      }).catch((error: unknown) => {
        if (active) setPageError(error instanceof Error ? error.message : "Could not load your documents.");
      }).finally(() => { if (active) setLoadingDocuments(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, user, demoMode, demoUserId]);

  useEffect(() => {
    if (demoMode || !client || !user || loadingDocuments || dirtyDocumentIds.size === 0) return;
    const dirtyDocuments = documents.filter((document) => dirtyDocumentIds.has(document.id) && document.canEdit && !document.importHtml);
    if (dirtyDocuments.length === 0) return;
    const savedVersions = new Map(dirtyDocuments.map((document) => [document.id, document.updatedAt]));
    const timer = window.setTimeout(() => {
      setSaveStatus("Saving changes…");
      void Promise.all(dirtyDocuments.map((document) => saveRemoteDocument(client, document)))
        .then(() => {
          const newestDocuments = documentsRef.current;
          const unchangedIds = [...savedVersions].filter(([id, updatedAt]) => newestDocuments.find((document) => document.id === id)?.updatedAt === updatedAt).map(([id]) => id);
          setDirtyDocumentIds((current) => {
            const next = new Set(current);
            unchangedIds.forEach((id) => next.delete(id));
            return next;
          });
          setSaveStatus(unchangedIds.length === dirtyDocuments.length ? "Saved to your account" : "Saving newer changes…");
        })
        .catch((error: unknown) => {
          setSaveStatus("Couldn’t save changes");
          setPageError(error instanceof Error ? error.message : "Changes could not be saved. Check your connection and try again.");
        });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [client, user, documents, dirtyDocumentIds, loadingDocuments, demoMode]);

  useEffect(() => {
    if (!demoMode || !demoLoaded || loadingDocuments) return;
    let active = true;
    void saveDemoDocuments(documents.filter((document) => !document.importHtml)).then(() => {
      if (active) setSaveStatus("Saved on this device");
    }).catch((error: unknown) => {
      if (active) {
        setSaveStatus("Couldn’t save changes");
        setPageError(error instanceof Error ? error.message : "Could not save the local demo workspace.");
      }
    });
    return () => { active = false; };
  }, [demoMode, demoLoaded, loadingDocuments, documents]);

  useEffect(() => {
    if (!demoMode || !demoLoaded) return;
    if (!demoSnapshotsInitialized.current) {
      demoSnapshotBaseline.current = new Map(documents.map((document) => [document.id, { title: document.title, content: document.content }]));
      demoSnapshotsInitialized.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      const snapshots = new Map<string, { title: string; content: Record<string, unknown> }>();
      for (const document of documents) {
        const previous = demoSnapshotBaseline.current.get(document.id);
        demoSnapshotBaseline.current.set(document.id, { title: document.title, content: document.content });
        if (previous && (previous.title !== document.title || JSON.stringify(previous.content) !== JSON.stringify(document.content))) snapshots.set(document.id, previous);
      }
      if (snapshots.size === 0) return;
      setDocuments((current) => current.map((document) => {
        const previous = snapshots.get(document.id);
        return previous ? {
          ...document,
          versions: [{ id: crypto.randomUUID(), ...previous, createdAt: Date.now(), createdBy: demoUserId }, ...(document.versions ?? [])].slice(0, 50),
        } : document;
      }));
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [demoMode, demoLoaded, documents, demoUserId]);

  const activeUserId = demoMode ? demoUserId : user?.id ?? "";
  const currentEmail = demoMode ? getDemoUser(demoUserId).email : user?.email?.trim().toLowerCase() ?? "";
  const viewerDocuments = useMemo(() => demoMode ? documents.map((document) => ({ ...document, canEdit: document.ownerId === activeUserId || document.sharePermissions[currentEmail] === "editor" || document.publicPermission === "editor" })) : documents, [documents, demoMode, activeUserId, currentEmail]);
  const ownedDocuments = useMemo(() => viewerDocuments.filter((document) => document.ownerId === activeUserId), [viewerDocuments, activeUserId]);
  const sharedDocuments = useMemo(() => viewerDocuments.filter((document) => document.ownerId !== activeUserId && document.sharedWith.includes(currentEmail)), [viewerDocuments, activeUserId, currentEmail]);
  const availableDocuments = useMemo(() => demoMode ? viewerDocuments.filter((document) => document.ownerId === activeUserId || document.sharedWith.includes(currentEmail) || document.publicPermission !== "restricted") : viewerDocuments, [viewerDocuments, demoMode, activeUserId, currentEmail]);
  const activeDocument = useMemo(() => availableDocuments.find((document) => document.id === activeId) ?? availableDocuments[0] ?? null, [availableDocuments, activeId]);
  const visibleDocuments = useMemo(() => {
    const query = documentSearch.trim().toLowerCase();
    return availableDocuments.filter((document) => {
      const owned = document.ownerId === activeUserId;
      const matchesFilter = documentFilter === "all" || (documentFilter === "owned" ? owned : !owned);
      const matchesSearch = !query || document.title.toLowerCase().includes(query) || document.ownerEmail.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [availableDocuments, activeUserId, documentFilter, documentSearch]);

  const createDocument = useCallback(async () => {
    setPageError("");
    try {
      const document = demoMode
        ? localToDemoDocument({ id: crypto.randomUUID(), title: "Untitled document", content: emptyContent, updatedAt: Date.now(), ownerId: demoUserId, sharedWith: [], sharePermissions: {}, publicPermission: "restricted" }, demoUserId)
        : client && user ? await createRemoteDocument(client, user, { title: "Untitled document", content: emptyContent }) : null;
      if (!document) return;
      if (demoMode) demoSnapshotBaseline.current.set(document.id, { title: document.title, content: document.content });
      setDocuments((current) => [document, ...current]);
      setActiveId(document.id);
      setDashboardOpen(false);
      setMobileNavOpen(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Could not create the document.");
    }
  }, [client, user, demoMode, demoUserId]);

  const importFile = useCallback(async (file: File) => {
    if ((!client || !user) && !demoMode) return;
    setUploadError("");
    const isMarkdown = file.name.toLowerCase().endsWith(".md");
    const isText = file.name.toLowerCase().endsWith(".txt");
    if (!isMarkdown && !isText) { setUploadError("Choose a .txt or .md file to import."); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadError("This file is larger than 5 MB. Choose a smaller text or Markdown file."); return; }
    setUploading(true);
    try {
      const source = await file.text();
      if (!source.trim()) throw new Error("This file is empty. Choose a file with some text to import.");
      const html = isMarkdown
        ? DOMPurify.sanitize(await marked.parse(source, { async: false, gfm: true }), { USE_PROFILES: { html: true } })
        : source.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`).join("");
      const title = file.name.replace(/\.(txt|md)$/i, "").trim() || "Untitled document";
      const document = demoMode
        ? localToDemoDocument({ id: crypto.randomUUID(), title, content: emptyContent, updatedAt: Date.now(), ownerId: demoUserId, sharedWith: [], sharePermissions: {}, publicPermission: "restricted", importHtml: html }, demoUserId)
        : await createRemoteDocument(client!, user!, { title, content: emptyContent });
      if (demoMode) demoSnapshotBaseline.current.set(document.id, { title: document.title, content: document.content });
      setDocuments((current) => [{ ...document, importHtml: html }, ...current]);
      setActiveId(document.id);
      setDashboardOpen(false);
      setMobileNavOpen(false);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "We couldn’t read that file. Try another .txt or .md file.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [client, user, demoMode, demoUserId]);

  const updateDocument = useCallback((id: string, updates: Partial<RemoteDocument>) => {
    setDocuments((current) => current.map((document) => document.id === id ? { ...document, ...updates, updatedAt: Math.max(Date.now(), document.updatedAt + 1) } : document));
    setDirtyDocumentIds((current) => new Set(current).add(id));
    setSaveStatus("Saving changes…");
  }, []);

  const refreshDocuments = async () => {
    if (!client || !user) return;
    const nextDocuments = await listDocuments(client, user);
    setDocuments(nextDocuments);
  };

  const grantAccess = async (email: string, permission: Permission) => {
    if (!activeDocument) throw new Error("Select a document before changing sharing.");
    if (demoMode) {
      const target = DEMO_USERS.find((account) => account.email === email);
      if (!target) throw new Error("Demo sharing works with the seeded accounts. Try Maya or Jordan from the suggestions.");
      if (target.id === demoUserId) throw new Error("You already own this document.");
      updateDocument(activeDocument.id, {
        sharedWith: [...new Set([...activeDocument.sharedWith, email])],
        sharePermissions: { ...activeDocument.sharePermissions, [email]: permission },
      });
      return;
    }
    if (!client || !user) throw new Error("Sign in again to change sharing.");
    await setPersonAccess(client, activeDocument.id, email, permission, user.id);
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    await refreshDocuments();
    if (error) throw new Error(`Document access was saved, but the invitation email was not sent. ${explainEmailSendError(error)}`);
  };
  const revokeAccess = async (email: string) => {
    if (demoMode && activeDocument) {
      updateDocument(activeDocument.id, {
        sharedWith: activeDocument.sharedWith.filter((sharedEmail) => sharedEmail !== email),
        sharePermissions: Object.fromEntries(Object.entries(activeDocument.sharePermissions).filter(([sharedEmail]) => sharedEmail !== email)),
      });
      return;
    }
    if (!client || !user || !activeDocument) throw new Error("Sign in again to change sharing.");
    await setPersonAccess(client, activeDocument.id, email, null, user.id);
    await refreshDocuments();
  };
  const changePersonPermission = async (email: string, permission: Permission) => {
    if (demoMode && activeDocument) {
      updateDocument(activeDocument.id, { sharePermissions: { ...activeDocument.sharePermissions, [email]: permission } });
      return;
    }
    if (!client || !user || !activeDocument) throw new Error("Sign in again to change sharing.");
    await setPersonAccess(client, activeDocument.id, email, permission, user.id);
    await refreshDocuments();
  };
  const changeLinkPermission = async (permission: PublicPermission) => {
    if (demoMode && activeDocument) {
      updateDocument(activeDocument.id, { publicPermission: permission });
      return;
    }
    if (!client || !activeDocument) throw new Error("Sign in again to change sharing.");
    await setLinkAccess(client, activeDocument.id, permission);
    await refreshDocuments();
  };

  const importOldDrafts = async () => {
    if (!client || !user) return;
    setImportingLocalDrafts(true);
    setPageError("");
    try {
      const imported: RemoteDocument[] = [];
      for (const localDocument of localDrafts) {
        imported.push(await createRemoteDocument(client, user, { title: localDocument.title, content: localDocument.content }));
      }
      setDocuments((current) => [...imported, ...current]);
      setLocalDraftsImported(true);
      window.localStorage.setItem(`papertrail.remote-imported.${user.id}`, "true");
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Some local documents could not be imported.");
    } finally { setImportingLocalDrafts(false); }
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((user || demoMode) && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        void createDocument();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [createDocument, user, demoMode]);

  const startDemo = () => {
    try { window.localStorage.setItem(DEMO_MODE_KEY, "true"); window.localStorage.setItem(DEMO_ACCOUNT_KEY, demoUserId); } catch { /* Demo mode remains available in this tab. */ }
    setPageError("");
    setUser(null);
    setDocuments([]);
    setActiveId(null);
    setDemoLoaded(false);
    demoSnapshotsInitialized.current = false;
    setLoadingDocuments(true);
    setDemoMode(true);
    setSaveStatus("Saved on this device");
  };
  const leaveDemo = () => {
    try { window.localStorage.removeItem(DEMO_MODE_KEY); } catch { /* The app can still return to sign-in in this tab. */ }
    setDemoMode(false);
    setDemoLoaded(false);
    demoSnapshotsInitialized.current = false;
    setDocuments([]);
    setActiveId(null);
    if (client) {
      setLoadingDocuments(true);
      void client.auth.getUser().then(({ data }) => setUser(data.user)).catch(() => setUser(null));
    }
  };
  const switchDemoUser = (userId: string) => {
    setDemoUserId(userId);
    try { window.localStorage.setItem(DEMO_ACCOUNT_KEY, userId); } catch { /* Switching remains available in this tab. */ }
    setActiveId(null);
    setDocumentFilter("all");
    setDocumentSearch("");
    setDashboardOpen(true);
    setAccountMenuOpen(false);
  };

  if (!hasSupabaseConfig() && !demoMode) return <SetupScreen onDemo={startDemo} />;
  if (!authReady) return <main className="welcome-state"><div className="welcome-icon"><FileText size={23} /></div><p>Opening your workspace…</p></main>;
  if (!user && !demoMode) return <SignInScreen client={client} onDemo={startDemo} />;

  const shareUrl = activeDocument && typeof window !== "undefined" ? `${window.location.origin}${demoMode ? "/demo/share/" : "/share/"}${activeDocument.shareToken}` : "";
  const initials = currentEmail.slice(0, 2).toUpperCase() || "U";
  const greetingName = currentEmail.split("@")[0]?.split(/[._-]/)[0] || "there";
  const saveLabel = saveStatus.toLowerCase().includes("couldn’t") || saveStatus.toLowerCase().includes("couldn't")
    ? "Failed"
    : saveStatus.toLowerCase().includes("saving")
      ? "Saving"
      : "Saved";
  const openDocument = (id: string) => {
    setActiveId(id);
    setDashboardOpen(false);
    setMobileNavOpen(false);
  };
  const openShareForDocument = (id: string) => {
    setActiveId(id);
    setDashboardOpen(false);
    setShareDialogOpen(true);
  };

  return <main className="app-shell">
    {mobileNavOpen && <button className="sidebar-scrim" aria-label="Close workspace navigation" onClick={() => setMobileNavOpen(false)} />}
    <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <div className="sidebar-brand-row">
        <Link className="brand" href="/" aria-label="Paper home" onClick={() => setDashboardOpen(true)}><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link>
        <button className="sidebar-collapse-button" onClick={() => setSidebarCollapsed((current) => !current)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>{sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
      </div>
      <label className="workspace-name-wrap"><span className="workspace-label">WORKSPACE</span><input className="workspace-name-input" aria-label="Workspace name" value={workspaceName} maxLength={48} onChange={(event) => setWorkspaceName(event.target.value)} onBlur={() => setWorkspaceName((current) => current.trim() || "My workspace")} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
      <button className="new-document-button" onClick={() => void createDocument()} title="New document"><Plus className="plus-icon" size={17} /> <span className="sidebar-action-label">New document</span><span className="shortcut">⌘ N</span></button>
      <button className="import-document-button" onClick={() => fileInputRef.current?.click()} disabled={uploading} title="Import a .txt or .md file"><Upload size={16} aria-hidden="true" /><span className="sidebar-action-label">{uploading ? "Importing file…" : "Import a file"}</span></button>
      {!sidebarCollapsed && <p className="upload-helper">.txt or .md · up to 5 MB</p>}
      <div className="sidebar-section-heading"><span>MY DOCUMENTS</span><span className="document-count">{ownedDocuments.length}</span></div>
      <nav className="document-list" aria-label="My documents">{ownedDocuments.map((document) => <DocumentNavItem key={document.id} document={document} active={activeDocument?.id === document.id && !dashboardOpen} detail={editedLabel(document.updatedAt)} collapsed={sidebarCollapsed} canShare onClick={() => openDocument(document.id)} onShare={() => openShareForDocument(document.id)} />)}{!loadingDocuments && ownedDocuments.length === 0 && !sidebarCollapsed && <p className="sidebar-empty"><FileText size={17} /><span>Your first idea starts with a new document.</span></p>}</nav>
      <div className="sidebar-section-heading shared-section-heading"><span>SHARED WITH ME</span><span className="document-count">{sharedDocuments.length}</span></div>
      <nav className="document-list" aria-label="Documents shared with me">{sharedDocuments.map((document) => <DocumentNavItem key={document.id} document={document} active={activeDocument?.id === document.id && !dashboardOpen} detail={`From ${document.ownerEmail}`} collapsed={sidebarCollapsed} canShare={false} onClick={() => openDocument(document.id)} onShare={() => undefined} />)}{!loadingDocuments && sharedDocuments.length === 0 && !sidebarCollapsed && <p className="sidebar-empty"><FolderOpen size={17} /><span>Shared documents will appear here.</span></p>}</nav>
      <div className="sidebar-footer"><div className="avatar">{initials}</div><div className="account-copy"><strong>{workspaceName}</strong><span title={currentEmail}>{currentEmail}</span></div></div>
    </aside>

    <section className="main-panel">
      <header className="app-header">
        <div className="header-leading">
          <button className="mobile-menu-button" aria-label="Open workspace navigation" onClick={() => setMobileNavOpen(true)}><Menu size={18} /></button>
          <button className="desktop-sidebar-button" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed((current) => !current)}>{sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
          <div className="breadcrumb"><button className="breadcrumb-home" onClick={() => setDashboardOpen(true)}>{workspaceName}</button><ChevronRight className="breadcrumb-slash" size={14} /><strong>{dashboardOpen ? "Home" : activeDocument?.title ?? "Documents"}</strong></div>
        </div>
        <div className="header-actions">
          {demoMode && <span className="demo-mode-badge">DEMO · THIS DEVICE</span>}
          {!dashboardOpen && <span className={`header-save-status save-${saveLabel.toLowerCase()}`} aria-live="polite">{saveLabel === "Saved" ? <Check size={14} /> : saveLabel === "Saving" ? <span className="save-spinner" /> : <X size={14} />}{saveLabel}</span>}
          {!dashboardOpen && activeDocument?.ownerId === activeUserId && <button className="header-share-button" onClick={() => setShareDialogOpen(true)}><Share2 size={15} />Share</button>}
          <div className="account-menu-wrap">
            <button className="header-avatar" aria-label="Open account menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((current) => !current)}>{initials}</button>
            {accountMenuOpen && <div className="account-menu" role="menu"><span className="account-menu-email">{demoMode ? `${getDemoUser(demoUserId).name} · Demo` : currentEmail}</span>{demoMode && DEMO_USERS.filter((account) => account.id !== demoUserId).map((account) => <button key={account.id} role="menuitem" onClick={() => switchDemoUser(account.id)}><UserRound size={15} />Switch to {account.name}</button>)}<button role="menuitem" onClick={() => { setAccountMenuOpen(false); if (demoMode) leaveDemo(); else void client?.auth.signOut(); }}><LogOut size={15} />{demoMode ? "Switch to real login" : "Sign out"}</button></div>}
          </div>
        </div>
      </header>
      <input ref={fileInputRef} className="visually-hidden-input" type="file" accept=".txt,.md,text/plain,text/markdown" aria-label="Choose a text or Markdown file to import" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ""; }} />
      {pageError && <div className="upload-error" role="alert"><span aria-hidden="true"><AlertCircle size={16} /></span>{pageError}<button aria-label="Dismiss error" onClick={() => setPageError("")}><X size={15} /></button></div>}
      {uploadError && <div className="upload-error" role="alert"><span aria-hidden="true"><AlertCircle size={16} /></span>{uploadError}<button aria-label="Dismiss import error" onClick={() => setUploadError("")}><X size={15} /></button></div>}
      {localDrafts.length > 0 && !localDraftsImported && <div className="migration-banner"><div><strong>Bring your local documents into this account</strong><span>{localDrafts.length} document{localDrafts.length === 1 ? "" : "s"} on this device. Existing demo access lists must be re-shared by email.</span></div><button disabled={importingLocalDrafts} onClick={() => void importOldDrafts()}>{importingLocalDrafts ? "Importing…" : `Import ${localDrafts.length} documents`}</button></div>}

      {loadingDocuments && dashboardOpen ? <div className="dashboard-loading"><div className="dashboard-skeleton-heading" /><div className="dashboard-skeleton-tiles"><span /><span /></div><div className="dashboard-skeleton-grid">{[0, 1, 2, 3].map((item) => <span key={item} />)}</div></div> : dashboardOpen ? <section className="dashboard">
        <div className="dashboard-welcome"><p className="dashboard-eyebrow">A LITTLE SPACE FOR YOUR IDEAS</p><h1>Good day, {greetingName}.</h1><p>Your thoughts, gathered in one quiet place.</p></div>
        <div className="dashboard-actions">
          <button className="create-tile" onClick={() => void createDocument()}><span className="dashboard-tile-icon"><Plus size={19} /></span><span><strong>New document</strong><small>Start with a blank page</small></span><ChevronRight size={17} className="dashboard-tile-arrow" /></button>
          <button className="import-tile" onClick={() => fileInputRef.current?.click()} disabled={uploading}><span className="dashboard-tile-icon"><Upload size={18} /></span><span><strong>{uploading ? "Importing file…" : "Import file"}</strong><small>.txt or .md · up to 5 MB</small></span><ChevronRight size={17} className="dashboard-tile-arrow" /></button>
        </div>
        <div className="documents-heading"><div><p className="dashboard-eyebrow">YOUR LIBRARY</p><h2>Your documents</h2></div><span className="library-count">{availableDocuments.length} {availableDocuments.length === 1 ? "document" : "documents"}</span></div>
        <div className="document-controls">
          <div className="document-tabs" role="tablist" aria-label="Filter documents">
            {(["all", "owned", "shared"] as const).map((filter) => <button key={filter} role="tab" aria-selected={documentFilter === filter} className={documentFilter === filter ? "document-tab document-tab-active" : "document-tab"} onClick={() => setDocumentFilter(filter)}>{filter === "all" ? "All" : filter === "owned" ? "Owned" : "Shared"}<span>{filter === "all" ? documents.length : filter === "owned" ? ownedDocuments.length : sharedDocuments.length}</span></button>)}
          </div>
          <label className="document-search"><Search size={16} /><input value={documentSearch} onChange={(event) => setDocumentSearch(event.target.value)} placeholder="Search documents" aria-label="Search documents" />{documentSearch && <button aria-label="Clear search" onClick={() => setDocumentSearch("")}><X size={14} /></button>}</label>
        </div>
        {visibleDocuments.length ? <div className="document-grid">{visibleDocuments.map((document, index) => <DocumentCard key={document.id} document={document} owned={document.ownerId === activeUserId} index={index} onOpen={() => openDocument(document.id)} />)}</div> : <div className="dashboard-empty"><span className="dashboard-empty-icon"><AlignLeft size={20} /></span><h3>{documents.length === 0 ? "A fresh page is waiting." : "No documents found."}</h3><p>{documents.length === 0 ? "Create your first document or bring in a file to get started." : "Try another search or choose a different filter."}</p>{documents.length === 0 && <button onClick={() => void createDocument()}><Plus size={16} />Create a document</button>}</div>}
      </section> : activeDocument ? <div className="editor-layout" key={activeDocument.id}><DocumentEditor document={activeDocument} currentUserId={activeUserId} onChange={(content, importComplete) => updateDocument(activeDocument.id, { content, ...(importComplete ? { importHtml: undefined } : {}) })} onRename={(title) => updateDocument(activeDocument.id, { title })} featureActions={<>
        <CollaborationPresence client={client} documentId={activeDocument.id} userId={activeUserId} name={demoMode ? getDemoUser(demoUserId).name : currentEmail.split("@")[0]} email={currentEmail} demoMode={demoMode} />
        <button className="document-feature-button" aria-label="Comments and suggestions" title="Comments and suggestions" onClick={() => setActivityPanel("comments")}><MessageSquareText size={15} /></button>
        <button className="document-feature-button" aria-label="Version history" title="Version history" onClick={() => setActivityPanel("history")}><History size={15} /></button>
        <button className="document-feature-button" aria-label="Export as Markdown" title="Export as Markdown" onClick={() => downloadMarkdown(activeDocument)}><FileDown size={15} /></button>
        <button className="document-feature-button" aria-label="Print or save as PDF" title="Print or save as PDF" onClick={() => window.print()}><Printer size={15} /></button>
      </>} /></div> : null}
    </section>
    {activityPanel === "comments" && activeDocument && <DocumentFeedbackPanel document={activeDocument} client={client} user={user} currentUserId={activeUserId} userEmail={currentEmail} demoMode={demoMode} onDemoUpdate={(feedback) => updateDocument(activeDocument.id, { feedback })} onClose={() => setActivityPanel(null)} />}
    {activityPanel === "history" && activeDocument && <VersionHistoryPanel document={activeDocument} client={client} demoMode={demoMode} onRestore={(version) => updateDocument(activeDocument.id, { title: version.title, content: version.content })} onClose={() => setActivityPanel(null)} />}
    {shareDialogOpen && activeDocument && activeDocument.ownerId === activeUserId && (demoMode || (client && user)) && <ShareDialog document={activeDocument} userEmail={currentEmail} linkUrl={shareUrl} demoMode={demoMode} onGrant={grantAccess} onRevoke={revokeAccess} onPermissionChange={changePersonPermission} onLinkPermissionChange={changeLinkPermission} onClose={() => setShareDialogOpen(false)} />}
  </main>;
}
