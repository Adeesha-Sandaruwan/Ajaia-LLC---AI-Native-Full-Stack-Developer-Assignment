"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import type { RemoteDocument } from "@/lib/sharing-service";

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
  return <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className={`toolbar-button ${active ? "toolbar-button-active" : ""}`}>{children}</button>;
}

function EditorToolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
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
      canUndo: currentEditor.can().chain().undo().run(),
      canRedo: currentEditor.can().chain().redo().run(),
    }),
  });
  return (
    <div className="toolbar-sticky-wrap">
      <div className="toolbar" role="toolbar" aria-label="Text formatting">
        <div className="toolbar-group"><select aria-label="Text style" className="style-select" disabled={disabled} value={marks.h1 ? "heading-1" : marks.h2 ? "heading-2" : "paragraph"} onChange={(event) => {
          const value = event.target.value;
          if (value === "paragraph") editor.chain().focus().setParagraph().run();
          else editor.chain().focus().toggleHeading({ level: value === "heading-1" ? 1 : 2 }).run();
        }}><option value="paragraph">Normal text</option><option value="heading-1">Heading 1</option><option value="heading-2">Heading 2</option></select></div>
        <span className="toolbar-divider" />
        <div className="toolbar-group">
          <ToolbarButton label="Bold (Ctrl/Cmd+B)" disabled={disabled} active={marks.bold} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={16} /></ToolbarButton>
          <ToolbarButton label="Italic (Ctrl/Cmd+I)" disabled={disabled} active={marks.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={16} /></ToolbarButton>
          <ToolbarButton label="Underline (Ctrl/Cmd+U)" disabled={disabled} active={marks.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={16} /></ToolbarButton>
        </div>
        <span className="toolbar-divider" />
        <div className="toolbar-group">
          <ToolbarButton label="Bulleted list" disabled={disabled} active={marks.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={17} /></ToolbarButton>
          <ToolbarButton label="Numbered list" disabled={disabled} active={marks.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={17} /></ToolbarButton>
        </div>
        <span className="toolbar-divider" />
        <div className="toolbar-group">
          <ToolbarButton label="Undo (Ctrl/Cmd+Z)" disabled={disabled || !marks.canUndo} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={16} /></ToolbarButton>
          <ToolbarButton label="Redo (Ctrl/Cmd+Shift+Z)" disabled={disabled || !marks.canRedo} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16} /></ToolbarButton>
        </div>
      </div>
    </div>
  );
}

export function DocumentEditor({
  document,
  currentUserId,
  onChange,
  onRename,
  featureActions,
}: {
  document: RemoteDocument;
  currentUserId: string;
  onChange: (content: Record<string, unknown>, importComplete?: boolean) => void;
  onRename: (title: string) => void;
  onShare?: () => void;
  featureActions?: React.ReactNode;
}) {
  const [title, setTitle] = useState(document.title);
  const cancelTitleBlur = useRef(false);
  const lastEmittedContent = useRef<string | null>(null);
  const editor = useEditor({
    extensions: [StarterKit, Underline, Placeholder.configure({ placeholder: "Start writing your thoughts..." })],
    content: document.importHtml ?? document.content,
    editable: document.canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { class: "document-prose", "aria-label": "Document content" } },
    onUpdate: ({ editor: currentEditor }) => {
      const content = currentEditor.getJSON() as Record<string, unknown>;
      const serializedContent = JSON.stringify(content);
      if (serializedContent === lastEmittedContent.current) return;
      lastEmittedContent.current = serializedContent;
      onChange(content);
    },
    onCreate: ({ editor: currentEditor }) => {
      const content = currentEditor.getJSON() as Record<string, unknown>;
      lastEmittedContent.current = JSON.stringify(content);
      if (document.importHtml) onChange(content, true);
    },
  });
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(document.canEdit);
    const currentContent = JSON.stringify(editor.getJSON());
    const nextContent = JSON.stringify(document.content);
    if (!document.importHtml && currentContent !== nextContent) {
      lastEmittedContent.current = nextContent;
      editor.commands.setContent(document.content as never, { emitUpdate: false });
    }
  }, [editor, document.canEdit, document.content, document.importHtml]);
  const wordCount = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => currentEditor?.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length ?? 0,
  });

  const commitTitle = () => {
    if (cancelTitleBlur.current) {
      cancelTitleBlur.current = false;
      return;
    }
    const nextTitle = title.trim() || "Untitled document";
    setTitle(nextTitle);
    if (document.canEdit && nextTitle !== document.title) onRename(nextTitle);
  };

  if (!editor) return <div className="editor-loading" aria-label="Loading editor" />;
  return <>
    <div className="document-topbar">
      <div className="title-wrap">
        <input aria-label="Document title" className="document-title" value={title} maxLength={120} disabled={!document.canEdit} onChange={(event) => setTitle(event.target.value)} onBlur={commitTitle} onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") { cancelTitleBlur.current = true; setTitle(document.title); event.currentTarget.blur(); }
        }} />
        <div className="document-meta">{document.ownerId === currentUserId ? <><span>Owned by you</span><span className="meta-dot">·</span><span>{document.sharedWith.length ? `Shared with ${document.sharedWith.length}` : document.publicPermission !== "restricted" ? "Anyone with the link" : "Restricted"}</span></> : <><span>Shared by {document.ownerEmail}</span><span className="meta-dot">·</span><span>{document.canEdit ? "Can edit" : "Viewer"}</span></>}</div>
      </div>
      <div className="document-feature-actions">{featureActions}</div>
    </div>
    <EditorToolbar editor={editor} disabled={!document.canEdit} />
    <div className="paper-scroll"><div className="paper"><EditorContent editor={editor} /></div></div>
    <footer className="editor-footer"><span>{wordCount} {wordCount === 1 ? "word" : "words"}</span></footer>
  </>;
}
