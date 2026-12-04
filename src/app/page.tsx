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
};

const STORAGE_KEY = "papertrail.documents.v1";
const WORKSPACE_STORAGE_KEY = "papertrail.workspace-name.v1";
const emptyContent = { type: "doc", content: [{ type: "paragraph" }] };

function newDocument(): DocumentRecord {
  return {
    id: crypto.randomUUID(),
    title: "Untitled document",
    content: emptyContent,
    updatedAt: Date.now(),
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

function DocumentEditor({
  document,
  onContentChange,
  onRename,
}: {
  document: DocumentRecord;
  onContentChange: (content: Record<string, unknown>, importComplete?: boolean) => void;
  onRename: (title: string) => void;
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
          <div className="document-meta">
            <span>Personal document</span><span className="meta-dot">·</span><span>Private</span>
          </div>
        </div>
        <div className="save-status"><span className="saved-check">✓</span> Saved on this device</div>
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
  const [workspaceName, setWorkspaceName] = useState("My workspace");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        setWorkspaceName(window.localStorage.getItem(WORKSPACE_STORAGE_KEY) || "My workspace");
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((item): item is DocumentRecord =>
              item && typeof item.id === "string" && typeof item.title === "string" && item.content && typeof item.content === "object",
            );
            setDocuments(valid);
            setActiveId(valid[0]?.id ?? null);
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

  const activeDocument = useMemo(() => documents.find((document) => document.id === activeId) ?? null, [documents, activeId]);

  const createDocument = useCallback(() => {
    const document = newDocument();
    setDocuments((current) => [document, ...current]);
    setActiveId(document.id);
  }, []);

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
        ...newDocument(),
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
  }, []);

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
        <div className="sidebar-section-heading"><span>YOUR DOCUMENTS</span><span className="document-count">{documents.length}</span></div>
        <nav className="document-list" aria-label="Your documents">
          {documents.map((document) => (
            <button
              key={document.id}
              onClick={() => { setActiveId(document.id); setMobileNavOpen(false); }}
              className={`document-nav-item ${activeId === document.id ? "document-nav-item-active" : ""}`}
              aria-current={activeId === document.id ? "page" : undefined}
            >
              <span className="file-icon" aria-hidden="true"><span /></span>
              <span className="nav-document-copy"><span className="nav-document-title">{document.title}</span><span className="nav-document-date">Edited {formatDate(document.updatedAt)}</span></span>
            </button>
          ))}
          {documents.length === 0 && ready && <p className="sidebar-empty">Your documents will appear here.</p>}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">A</div>
          <div className="account-copy"><strong>{workspaceName}</strong><span>Personal account</span></div>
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
            <div className="header-avatar">A</div>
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
              onContentChange={(content, importComplete) => updateDocument(activeDocument.id, {
                content,
                ...(importComplete ? { importHtml: undefined } : {}),
              })}
              onRename={(title) => updateDocument(activeDocument.id, { title })}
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
    </main>
  );
}
