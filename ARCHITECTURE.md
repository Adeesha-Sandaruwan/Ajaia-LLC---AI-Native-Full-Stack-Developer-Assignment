# Architecture note

## Product slice

Paper is a single-page Next.js editor. The app prioritizes a complete document loop: create or import content, edit rich text, rename it, reopen it, and share it with a seeded demo user. The interface is client rendered where browser storage and the TipTap editing surface are needed; the root layout and metadata use the Next.js App Router.

## Data and persistence

TipTap JSON is the canonical document format. It retains headings, marks, lists, ownership, and the list of demo user IDs with access. `src/lib/document-storage.ts` stores documents in IndexedDB, migrates earlier `localStorage` documents, and falls back to `localStorage` if IndexedDB cannot be used. Workspace name and selected demo account are small browser preferences in `localStorage`.

The share flow is a local demonstration. A document owner can add or remove one of the seeded accounts; the app filters owned and shared documents for the selected account. This demonstrates the data flow, but it is not server-enforced authorization or multi-device collaboration.

## Imports and validation

The importer accepts `.txt` and `.md` files up to 5 MB. It rejects other extensions, oversized files, and empty content. Markdown is parsed and sanitized before it enters TipTap; plain text is escaped and converted into paragraphs. Rich-text documents and share lists are saved together, so refreshes reopen the same content and access model.

## Scope choices

IndexedDB keeps the product testable on a static Next.js/Vercel deployment without requiring a reviewer to configure a database account. The tradeoff is browser-local data. Real accounts, server-side authorization, simultaneous collaboration, and cross-device sync are intentionally outside this slice.
