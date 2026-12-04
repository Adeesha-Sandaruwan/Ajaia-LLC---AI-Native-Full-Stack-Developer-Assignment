"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import DOMPurify from "dompurify";
import { marked } from "marked";

type DocumentRecord = {
  id: string;
  title: string;
  content: Record<string, unknown>;
  updatedAt: number;
  importHtml?: string;
  ownerId: string;
  sharedWith: string[];
};

type DemoUser = { id: string; name: string; email: string; initials: string };

const DEMO_USERS: DemoUser[] = [
  { id: "adeesha", name: "Adeesha Sandaruwan", email: "adeesha@example.com", initials: "AS" },
  { id: "maya", name: "Maya Chen", email: "maya@example.com", initials: "MC" },
  { id: "jordan", name: "Jordan Lee", email: "jordan@example.com", initials: "JL" },
];
const DEFAULT_USER_ID = DEMO_USERS[0].id;

const STORAGE_KEY = "papertrail.documents.v1";
const WORKSPACE_STORAGE_KEY = "papertrail.workspace-name.v1";
const ACTIVE_USER_STORAGE_KEY = "papertrail.active-user.v1";
const emptyContent = { type: "doc", content: [{ type: "paragraph" }] };

function newDocument(ownerId: string): DocumentRecord {
  return {
    id: crypto.randomUUID(),
    title: "Untitled document",
    content: emptyContent,
    updatedAt: Date.now(),
    ownerId,
    sharedWith: [],
  };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`toolbar-button ${active ? "toolbar-button-active" : ""}`}
    >
      {children}
    </button>
  );
}

function EditorToolbar({ editor }: { editor: Editor }) {
  const marks = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      bold: currentEditor.isActive("bold"),
      italic: currentEditor.isActive("italic"),
      underline: currentEditor.isActive("underline"),
      h1: currentEditor.isActive("heading", { level: 1 }),
      h2: currentEditor.isActive("heading", { level: 2 }),
      bullet: currentEditor.isActive("bulletList"),
      ordered: currentEditor.isActive("orderedList"),
    }),
  });

  return (
    <div className="toolbar" role="toolbar" aria-label="Text formatting">
      <div className="toolbar-group">
        <select
          aria-label="Text style"
          className="style-select"
          value={marks.h1 ? "heading-1" : marks.h2 ? "heading-2" : "paragraph"}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "paragraph") editor.chain().focus().setParagraph().run();
            else editor.chain().focus().toggleHeading({ level: value === "heading-1" ? 1 : 2 }).run();
          }}
        >
          <option value="paragraph">Normal text</option>
          <option value="heading-1">Heading 1</option>
          <option value="heading-2">Heading 2</option>
        </select>
      </div>
      <span className="toolbar-divider" />
      <div className="toolbar-group">
        <ToolbarButton label="Bold" active={marks.bold} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></ToolbarButton>
        <ToolbarButton label="Italic" active={marks.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></ToolbarButton>
        <ToolbarButton label="Underline" active={marks.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolbarButton>
      </div>
      <span className="toolbar-divider" />
      <div className="toolbar-group">
        <ToolbarButton label="Bulleted list" active={marks.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}><span className="list-icon">•≡</span></ToolbarButton>
        <ToolbarButton label="Numbered list" active={marks.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}><span className="list-icon">1≡</span></ToolbarButton>
      </div>
    </div>
  );
}

function DocumentNavItem({
  document,
  active,
  detail,
  onClick,
}: {
  document: DocumentRecord;
  active: boolean;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`document-nav-item ${active ? "document-nav-item-active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <span className="file-icon" aria-hidden="true"><span /></span>
      <span className="nav-document-copy"><span className="nav-document-title">{document.title}</span><span className="nav-document-date">{detail}</span></span>
    </button>
  );
}

function ShareDialog({
  document,
  owner,
  users,
  onGrant,
  onRevoke,
  onClose,
}: {
  document: DocumentRecord;
  owner: DemoUser;
  users: DemoUser[];
  onGrant: (userId: string) => void;
  onRevoke: (userId: string) => void;
  onClose: () => void;
}) {
  const eligibleUsers = users.filter((user) => user.id !== document.ownerId && !document.sharedWith.includes(user.id));
  const [selectedUserId, setSelectedUserId] = useState("");

  return (
    <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title">
        <header className="share-dialog-header">
          <div><p className="share-eyebrow">DOCUMENT ACCESS</p><h2 id="share-dialog-title">Share “{document.title}”</h2></div>
          <button className="share-close-button" aria-label="Close sharing dialog" onClick={onClose}>×</button>
        </header>
        <p className="share-description">Add a demo account to this document. Shared people can open and edit it in this browser.</p>

        <div className="share-people-list">
          <div className="share-person-row">
            <span className="person-avatar">{owner.initials}</span>
            <span className="person-copy"><strong>{owner.name}</strong><span>{owner.email}</span></span>
            <span className="access-badge owner-badge">Owner</span>
          </div>
          {document.sharedWith.map((userId) => {
            const user = users.find((candidate) => candidate.id === userId);
            if (!user) return null;
            return (
              <div className="share-person-row" key={user.id}>
                <span className="person-avatar person-avatar-shared">{user.initials}</span>
                <span className="person-copy"><strong>{user.name}</strong><span>{user.email}</span></span>
                <span className="access-badge">Can edit</span>
                <button className="remove-access-button" onClick={() => onRevoke(user.id)}>Remove</button>
              </div>
            );
          })}
          {document.sharedWith.length === 0 && <p className="no-shares-yet">Only you have access right now.</p>}
        </div>

        {eligibleUsers.length > 0 ? (
          <form className="add-person-form" onSubmit={(event) => {
            event.preventDefault();
            if (selectedUserId) {
              onGrant(selectedUserId);
              setSelectedUserId("");
            }
          }}>
            <label htmlFor="share-user-select">Give access to</label>
            <div className="add-person-controls">
              <select id="share-user-select" value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)}>
                <option value="">Choose a demo account</option>
                {eligibleUsers.map((user) => <option value={user.id} key={user.id}>{user.name} · {user.email}</option>)}
              </select>
              <button className="grant-access-button" type="submit" disabled={!selectedUserId}>Share</button>
            </div>
          </form>
        ) : (
          <p className="all-shared-note">All demo accounts already have access.</p>
        )}
        <p className="share-demo-note">Demo sharing is stored in this browser. Switch accounts from the sidebar to view shared access.</p>
      </section>
    </div>
  );
}

function DocumentEditor({
  document,
  owner,
  currentUserId,
  onContentChange,
  onRename,
  onOpenShare,
}: {
  document: DocumentRecord;
  owner: DemoUser;
  currentUserId: string;
  onContentChange: (content: Record<string, unknown>, importComplete?: boolean) => void;
  onRename: (title: string) => void;
  onOpenShare: () => void;
}) {
  const editor = useEditor({
    extensions: [StarterKit, Underline],
    content: document.importHtml ?? document.content,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "document-prose",
        "aria-label": "Document content",
      },
    },
    onUpdate: ({ editor: currentEditor }) => onContentChange(currentEditor.getJSON() as Record<string, unknown>),
    onCreate: ({ editor: currentEditor }) => {
      if (document.importHtml) onContentChange(currentEditor.getJSON() as Record<string, unknown>, true);
    },
  });
  const [title, setTitle] = useState(document.title);

  const commitTitle = () => {
    const nextTitle = title.trim() || "Untitled document";
    setTitle(nextTitle);
    onRename(nextTitle);
  };

  if (!editor) return <div className="editor-loading" aria-label="Loading editor" />;

  return (
    <>
      <div className="document-topbar">
        <div className="title-wrap">
          <input
            aria-label="Document title"
            className="document-title"
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                setTitle(document.title);
                event.currentTarget.blur();
              }
            }}
          />
          <div className="document-meta">{document.ownerId === currentUserId ? <><span>Owned by you</span><span className="meta-dot">·</span><span>{document.sharedWith.length ? `Shared with ${document.sharedWith.length}` : "Private"}</span></> : <><span>Shared by {owner.name}</span><span className="meta-dot">·</span><span>Can edit</span></>}</div>
        </div>
        <div className="document-actions">
          <div className="save-status"><span className="saved-check">✓</span> Saved on this device</div>
          {document.ownerId === currentUserId && <button className="share-document-button" onClick={onOpenShare}><span aria-hidden="true">↗</span> Share{document.sharedWith.length > 0 && <span className="share-count">{document.sharedWith.length}</span>}</button>}
        </div>
      </div>
      <EditorToolbar editor={editor} />
      <div className="paper-scroll">
        <div className="paper">
          <EditorContent editor={editor} />
        </div>
      </div>
    </>
  );
}

function formatDate(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function Home() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeUserId, setActiveUserId] = useState(DEFAULT_USER_ID);
  const [workspaceName, setWorkspaceName] = useState("My workspace");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const storedUserId = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
        const loadedUserId = DEMO_USERS.some((user) => user.id === storedUserId) ? storedUserId as string : DEFAULT_USER_ID;
        setActiveUserId(loadedUserId);
        setWorkspaceName(window.localStorage.getItem(WORKSPACE_STORAGE_KEY) || "My workspace");
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((item): item is DocumentRecord =>
              item && typeof item.id === "string" && typeof item.title === "string" && item.content && typeof item.content === "object",
            ).map((document) => ({
              ...document,
              ownerId: DEMO_USERS.some((user) => user.id === document.ownerId) ? document.ownerId : DEFAULT_USER_ID,
              sharedWith: Array.isArray(document.sharedWith)
                ? document.sharedWith.filter((userId) => typeof userId === "string" && DEMO_USERS.some((user) => user.id === userId))
                : [],
            }));
            setDocuments(valid);
            setActiveId(valid.find((document) => document.ownerId === loadedUserId || document.sharedWith.includes(loadedUserId))?.id ?? null);
          }
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      } finally {
        setReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) {
      const savedDocuments = documents.map((document) => {
        const saved = { ...document };
        delete saved.importHtml;
        return saved;
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedDocuments));
    }
  }, [documents, ready]);

  useEffect(() => {
    if (ready) window.localStorage.setItem(WORKSPACE_STORAGE_KEY, workspaceName);
  }, [workspaceName, ready]);

  useEffect(() => {
    if (ready) window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, activeUserId);
  }, [activeUserId, ready]);

  const activeUser = DEMO_USERS.find((user) => user.id === activeUserId) ?? DEMO_USERS[0];
  const ownedDocuments = useMemo(() => documents.filter((document) => document.ownerId === activeUserId), [documents, activeUserId]);
  const sharedDocuments = useMemo(() => documents.filter((document) => document.ownerId !== activeUserId && document.sharedWith.includes(activeUserId)), [documents, activeUserId]);
  const accessibleDocuments = useMemo(() => [...ownedDocuments, ...sharedDocuments], [ownedDocuments, sharedDocuments]);
  const activeDocument = useMemo(() => accessibleDocuments.find((document) => document.id === activeId) ?? accessibleDocuments[0] ?? null, [accessibleDocuments, activeId]);

  const createDocument = useCallback(() => {
    const document = newDocument(activeUserId);
    setDocuments((current) => [document, ...current]);
    setActiveId(document.id);
  }, [activeUserId]);

  const importFile = useCallback(async (file: File) => {
    setUploadError("");
    const isMarkdown = file.name.toLowerCase().endsWith(".md");
    const isText = file.name.toLowerCase().endsWith(".txt");
    if (!isMarkdown && !isText) {
      setUploadError("Choose a .txt or .md file to import.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("This file is larger than 5 MB. Choose a smaller text or Markdown file.");
      return;
    }

    setUploading(true);
    try {
      const source = await file.text();
      if (!source.trim()) throw new Error("This file is empty. Choose a file with some text to import.");

      const html = isMarkdown
        ? DOMPurify.sanitize(await marked.parse(source, { async: false, gfm: true }), { USE_PROFILES: { html: true } })
        : source.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((paragraph) =>
            `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`,
          ).join("");

      const importedDocument: DocumentRecord = {
        ...newDocument(activeUserId),
        title: file.name.replace(/\.(txt|md)$/i, "").trim() || "Untitled document",
        importHtml: html,
      };
      setDocuments((current) => [importedDocument, ...current]);
      setActiveId(importedDocument.id);
      setMobileNavOpen(false);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "We couldn’t read that file. Try another .txt or .md file.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [activeUserId]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        createDocument();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [createDocument]);

  const updateDocument = useCallback((id: string, updates: Partial<DocumentRecord>) => {
    setDocuments((current) => current.map((document) =>
      document.id === id ? { ...document, ...updates, updatedAt: Date.now() } : document,
    ));
  }, []);

  const switchDemoUser = (userId: string) => {
    setActiveUserId(userId);
    const firstAvailable = documents.find((document) => document.ownerId === userId || document.sharedWith.includes(userId));
    setActiveId(firstAvailable?.id ?? null);
    setMobileNavOpen(false);
  };

  const grantAccess = (userId: string) => {
    if (!activeDocument || activeDocument.ownerId !== activeUserId) return;
    updateDocument(activeDocument.id, { sharedWith: [...new Set([...activeDocument.sharedWith, userId])] });
  };

  const revokeAccess = (userId: string) => {
    if (!activeDocument || activeDocument.ownerId !== activeUserId) return;
    updateDocument(activeDocument.id, { sharedWith: activeDocument.sharedWith.filter((sharedUserId) => sharedUserId !== userId) });
  };

  return (
    <main className="app-shell">
      {mobileNavOpen && <button className="sidebar-scrim" aria-label="Close workspace navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#" aria-label="Paper home">
          <span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span>
        </a>
        <label className="workspace-name-wrap">
          <span className="workspace-label">WORKSPACE NAME</span>
          <input
            className="workspace-name-input"
            aria-label="Workspace name"
            value={workspaceName}
            maxLength={48}
            onChange={(event) => setWorkspaceName(event.target.value)}
            onBlur={() => setWorkspaceName((current) => current.trim() || "My workspace")}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                setWorkspaceName(window.localStorage.getItem(WORKSPACE_STORAGE_KEY) || "My workspace");
                event.currentTarget.blur();
              }
            }}
          />
        </label>
        <button className="new-document-button" onClick={() => { createDocument(); setMobileNavOpen(false); }}>
          <span className="plus-icon">＋</span> New document <span className="shortcut">⌘ N</span>
        </button>
        <button className="import-document-button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
          <span className="upload-icon" aria-hidden="true">↥</span>{uploading ? "Importing file…" : "Import a file"}
        </button>
        <p className="upload-helper">.txt or .md · up to 5 MB</p>
        <div className="sidebar-section-heading"><span>MY DOCUMENTS</span><span className="document-count">{ownedDocuments.length}</span></div>
        <nav className="document-list" aria-label="My documents">
          {ownedDocuments.map((document) => <DocumentNavItem key={document.id} document={document} active={activeDocument?.id === document.id} detail={`Edited ${formatDate(document.updatedAt)}`} onClick={() => { setActiveId(document.id); setMobileNavOpen(false); }} />)}
          {ownedDocuments.length === 0 && ready && <p className="sidebar-empty">Documents you create will appear here.</p>}
        </nav>
        <div className="sidebar-section-heading shared-section-heading"><span>SHARED WITH ME</span><span className="document-count">{sharedDocuments.length}</span></div>
        <nav className="document-list" aria-label="Documents shared with me">
          {sharedDocuments.map((document) => {
            const owner = DEMO_USERS.find((user) => user.id === document.ownerId) ?? DEMO_USERS[0];
            return <DocumentNavItem key={document.id} document={document} active={activeDocument?.id === document.id} detail={`From ${owner.name}`} onClick={() => { setActiveId(document.id); setMobileNavOpen(false); }} />;
          })}
          {sharedDocuments.length === 0 && ready && <p className="sidebar-empty">Shared documents will appear here.</p>}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">{activeUser.initials}</div>
          <label className="account-copy"><span>DEMO ACCOUNT</span><select aria-label="Switch demo account" className="account-select" value={activeUserId} onChange={(event) => switchDemoUser(event.target.value)}>{DEMO_USERS.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</select></label>
          <span className="more-dots" aria-hidden="true">•••</span>
        </div>
      </aside>

      <section className="main-panel">
        <header className="app-header">
          <div className="header-leading">
            <button className="mobile-menu-button" aria-label="Open workspace navigation" onClick={() => setMobileNavOpen(true)}><span>☰</span></button>
            <div className="breadcrumb"><span>{workspaceName}</span><span className="breadcrumb-slash">/</span><strong>{activeDocument?.title ?? "Documents"}</strong></div>
          </div>
          <div className="header-actions">
            <span className="keyboard-hint">All changes saved locally</span>
            <button className="header-import-button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              <span aria-hidden="true">↥</span>{uploading ? "Importing" : "Import"}
            </button>
            <div className="header-avatar">{activeUser.initials}</div>
          </div>
        </header>

        <input
          ref={fileInputRef}
          className="visually-hidden-input"
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          aria-label="Choose a text or Markdown file to import"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = "";
          }}
        />

        {uploadError && <div className="upload-error" role="alert"><span aria-hidden="true">!</span>{uploadError}<button aria-label="Dismiss import error" onClick={() => setUploadError("")}>×</button></div>}

        {!ready ? (
          <div className="welcome-state"><div className="welcome-icon">✎</div><p>Opening your workspace…</p></div>
        ) : activeDocument ? (
          <div className="editor-layout" key={activeDocument.id}>
            <DocumentEditor
              document={activeDocument}
              owner={DEMO_USERS.find((user) => user.id === activeDocument.ownerId) ?? DEMO_USERS[0]}
              currentUserId={activeUserId}
              onContentChange={(content, importComplete) => updateDocument(activeDocument.id, {
                content,
                ...(importComplete ? { importHtml: undefined } : {}),
              })}
              onRename={(title) => updateDocument(activeDocument.id, { title })}
              onOpenShare={() => setShareDialogOpen(true)}
            />
          </div>
        ) : (
          <div className="welcome-state">
            <div className="welcome-icon">✎</div>
            <p className="welcome-eyebrow">A clear space to think</p>
            <h1>Your ideas start here.</h1>
            <p className="welcome-description">Create a document and get your thoughts down. Everything saves automatically on this device.</p>
            <div className="welcome-actions">
              <button className="welcome-button" onClick={createDocument}><span>＋</span> Create a document</button>
              <button className="welcome-button welcome-import-button" onClick={() => fileInputRef.current?.click()} disabled={uploading}><span>↥</span> {uploading ? "Importing…" : "Import a file"}</button>
            </div>
            <p className="upload-format-note">Bring in a .txt or .md file · up to 5 MB</p>
          </div>
        )}
      </section>
      {shareDialogOpen && activeDocument && activeDocument.ownerId === activeUserId && (
        <ShareDialog
          document={activeDocument}
          owner={activeUser}
          users={DEMO_USERS}
          onGrant={grantAccess}
          onRevoke={revokeAccess}
          onClose={() => setShareDialogOpen(false)}
        />
      )}
    </main>
  );
}
