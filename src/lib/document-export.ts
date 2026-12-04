import type { RemoteDocument } from "@/lib/sharing-service";

type RichNode = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Array<{ type: string }>; content?: RichNode[] };

function inlineMarkdown(node: RichNode): string {
  if (node.type === "hardBreak") return "  \n";
  let text = node.text ?? (node.content ?? []).map(inlineMarkdown).join("");
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") text = `**${text}**`;
    if (mark.type === "italic") text = `_${text}_`;
    if (mark.type === "strike") text = `~~${text}~~`;
    if (mark.type === "code") text = `\`${text}\``;
  }
  return text;
}

function blockMarkdown(node: RichNode, depth = 0): string {
  const children = node.content ?? [];
  if (node.type === "heading") {
    const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
    return `${"#".repeat(level)} ${children.map(inlineMarkdown).join("")}\n\n`;
  }
  if (node.type === "paragraph") return `${children.map(inlineMarkdown).join("")}\n\n`;
  if (node.type === "bulletList" || node.type === "orderedList") {
    return children.map((item, index) => {
      const prefix = node.type === "bulletList" ? "- " : `${index + Number(node.attrs?.start ?? 1)}. `;
      const body = (item.content ?? []).map((child) => child.type === "paragraph" ? (child.content ?? []).map(inlineMarkdown).join("") : blockMarkdown(child, depth + 1).trim()).join("\n");
      return `${"  ".repeat(depth)}${prefix}${body}`;
    }).join("\n") + "\n\n";
  }
  if (node.type === "blockquote") return children.map((child) => blockMarkdown(child, depth).trimEnd().split("\n").map((line) => `> ${line}`).join("\n")).join("\n") + "\n\n";
  if (node.type === "horizontalRule") return "---\n\n";
  return children.map((child) => blockMarkdown(child, depth)).join("");
}

export function documentToMarkdown(document: RemoteDocument) {
  return blockMarkdown(document.content as RichNode).trimEnd() + "\n";
}

export function downloadMarkdown(document: RemoteDocument) {
  const blob = new Blob([documentToMarkdown(document)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = `${document.title.trim() || "document"}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}
