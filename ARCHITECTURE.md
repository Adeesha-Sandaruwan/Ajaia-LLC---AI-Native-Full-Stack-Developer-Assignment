# Architecture note

## Product slice

Paper is a Next.js App Router document editor. It prioritizes a complete workflow: create/import, edit rich text, reopen, invite a person by email, set public link access, and demonstrate viewer/editor permissions. TipTap JSON is the canonical document format.

## Authentication and storage

Supabase Auth uses email magic links. The browser and server use `@supabase/ssr`; the Next.js 16 proxy refreshes session cookies. Supabase Postgres stores documents and email-based document shares. The migration in `supabase/migrations` enables row-level security and gives the document owner, invited emails, and editors separate read/write rules.

Private Supabase Realtime channels publish presence only to document members. Comments and suggestions use a separate RLS-protected table. A database trigger stores up to 50 previous title/content snapshots for version history. The browser print dialog provides PDF output, and a TipTap JSON converter exports Markdown.

Public links use an unguessable database token. Anonymous clients do not receive direct table access: a narrowly scoped database function returns a document only for its matching active token, and a second function accepts writes only while that token has Editor access. Changing the link to Restricted disables both functions for that token. Email invitations use Supabase Auth's token-hash email verification endpoint, so recipients can accept the link in their own browser without exposing an admin key.

Existing browser-local documents remain available for a user-triggered migration into their signed-in Supabase account. This avoids silently assigning local drafts to a real account. Existing demo share IDs are not treated as real email invitations.

The no-login demo stores documents, seeded-account shares, feedback, and versions in the browser's IndexedDB with localStorage fallback. Same-origin BroadcastChannel messages simulate presence across demo tabs; demo accounts can switch from the profile menu. This keeps demo activity separate from real account data.

## File handling and validation

The importer accepts `.txt` and `.md` files up to 5 MB, and rejects other extensions, oversized files, and empty content. Markdown is parsed and sanitized before it enters TipTap; plain text is escaped and converted to paragraphs. Share forms validate and normalize email addresses, and database constraints enforce valid permission values.

## Scope and tradeoffs

Supabase provides real cross-user persistence and access checks; Vercel hosts the Next.js app. This keeps the reviewer setup to a Supabase project and two public environment variables, with no service-role key in the browser. Public links intentionally permit anyone holding the token to view or edit according to the owner's choice. The app does not implement groups or simultaneous live text editing; presence shows who is currently viewing a document.
