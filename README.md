# Paper — document creation and editing

A small Next.js document editor built for the first feature of the Ajaia take-home assignment.

## Run locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To create a production build, run `npm run build` and then `npm start`.

Run the quality checks with `npm run lint` and `npm test`.

## Included in this feature

- Create documents from the sidebar button or `Ctrl+N` / `⌘N`.
- Rename a document by editing its title above the editor.
- Edit rich text with bold, italic, underline, Heading 1, Heading 2, bulleted lists, and numbered lists.
- Import `.txt` and `.md` files as new editable documents. Markdown headings, emphasis, and lists are converted into rich text; text files are split into readable paragraphs.
- Reopen documents from the sidebar. Content and formatting are saved automatically in this browser and remain available after refresh.

## Persistence

Documents are stored in the browser's IndexedDB as TipTap JSON, which preserves rich-text structure and the owner and sharing list. On browsers without usable IndexedDB, the app falls back to `localStorage`. Existing documents from the earlier `localStorage` version are migrated to IndexedDB on first load. Data remains on the current browser and device; no external database account or network connection is needed.

## Deployment

The app is compatible with Vercel and requires no environment variables. Import this GitHub repository as a Next.js project, or connect it to an existing Vercel project. Use `npm run build` as the build command. Vercel can create preview deployments from feature branches and a production deployment from the selected production branch.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the design and scope decisions.

## File import limits

The importer accepts `.txt` and `.md` files up to 5 MB. Other file types are not supported. Imported documents are saved locally in the current browser, like documents created in the editor.

## Sharing demo

The sidebar account selector switches between three seeded demo accounts: Adeesha Sandaruwan, Maya Chen, and Jordan Lee. As a document owner, use **Share** to grant either other account edit access. Switch to that account to find the document under **Shared with me** and open or edit it. The owner can remove access from the same dialog.

This is a lightweight local demo: account selection and access lists are stored in the current browser. It does not provide real authentication or cross-device sharing.
