# Paper — document creation and editing

A small Next.js document editor built for the first feature of the Ajaia take-home assignment.

## Run locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To create a production build, run `npm run build` and then `npm start`.

## Included in this feature

- Create documents from the sidebar button or `Ctrl+N` / `⌘N`.
- Rename a document by editing its title above the editor.
- Edit rich text with bold, italic, underline, Heading 1, Heading 2, bulleted lists, and numbered lists.
- Reopen documents from the sidebar. Content and formatting are saved automatically in this browser using `localStorage` and remain available after refresh.

Documents are local to the current browser profile and device. This first feature does not include accounts, cloud sync, collaboration, or sharing; persistence and sharing across users are separate assignment capabilities.
