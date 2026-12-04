# Architecture note

## Product slice

Paper is a Next.js App Router document editor. It prioritizes a complete workflow: create/import, edit rich text, reopen, invite a person by email, set public link access, and demonstrate viewer/editor permissions. TipTap JSON is the canonical document format.

## Authentication and storage

Supabase Auth uses email magic links. The browser and server use `@supabase/ssr`; the Next.js 16 proxy refreshes session cookies. Supabase Postgres stores documents and email-based document shares. The migration in `supabase/migrations` enables row-level security and gives the document owner, invited emails, and editors separate read/write rules.

Public links use an unguessable database token. Anonymous clients do not receive direct table access: a narrowly scoped database function returns a document only for its matching active token, and a second function accepts writes only while that token has Editor access. Changing the link to Restricted disables both functions for that token. Access by email is granted immediately and becomes available after the recipient signs in with that address; the app does not send a separate invitation notification.

Existing browser-local documents remain available for a user-triggered migration into their signed-in Supabase account. This avoids silently assigning local drafts to a real account. Existing demo share IDs are not treated as real email invitations.

## File handling and validation

The importer accepts `.txt` and `.md` files up to 5 MB, and rejects other extensions, oversized files, and empty content. Markdown is parsed and sanitized before it enters TipTap; plain text is escaped and converted to paragraphs. Share forms validate and normalize email addresses, and database constraints enforce valid permission values.

## Scope and tradeoffs

Supabase provides real cross-user persistence and access checks; Vercel hosts the Next.js app. This keeps the reviewer setup to a Supabase project and two public environment variables, with no service-role key in the browser. Public links intentionally permit anyone holding the token to view or edit according to the owner's choice. The app does not implement groups, comments, simultaneous live editing, or invitation notifications.
