# Paper — collaborative document editor

A small Next.js document editor for the Ajaia AI-Native Full Stack Developer assignment.

## Local setup

Requirements: Node.js 20.9 or newer and a Supabase project.

1. Run [`supabase/migrations/20261204000000_real_document_sharing.sql`](./supabase/migrations/20261204000000_real_document_sharing.sql) in the Supabase SQL Editor.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key from the Supabase project settings. The publishable key is designed for client use; row-level security protects the database. Never put a Supabase secret/service-role key in a `NEXT_PUBLIC_` variable.
3. In Supabase Auth URL Configuration, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` as a redirect URL. Add the equivalent callback URL for the deployed domain. Keep email confirmation enabled.
4. Install and start the app:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Enter your email and follow the magic link. New accounts are created through Supabase Auth.

Run the checks with `npm run lint`, `npm test`, and `npm run build`.

## Documents and sharing

- Create and edit rich-text documents with headings, bold, italic, underline, and lists.
- Import `.txt` and `.md` files up to 5 MB. Markdown headings, emphasis, and lists are converted to editor content. Unsupported types, empty files, and oversized files are rejected.
- Documents and sharing permissions are stored in Supabase Postgres. Rich-text content is saved as TipTap JSON.
- Add people by email and assign Viewer or Editor access. Their access is stored immediately; after they create an account or sign in with that same email address, they see the document under **Shared with me**. The app does not send a separate invitation notification. Supabase sends the sign-in link when each person requests it; configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for external addresses.
- Turn on **Anyone with the link** to create a public viewer or editor link. The URL contains an unguessable token. Turning general access back to **Restricted** immediately disables that link.
- Older browser-local documents remain on the device until the signed-in owner chooses **Import documents**. Previous demo-account access lists are not carried over; re-share those documents using real email addresses.

## Deploy to Vercel

Import the GitHub repository as a Next.js project. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel for the environments you deploy. Add the Vercel app's `/auth/callback` URL to Supabase Auth's allowed redirects. Configure SMTP in Supabase if reviewers need sign-in links at addresses outside the Supabase organization. The app requires no service-role key and uses Vercel's standard Next.js build (`npm run build`).

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the architecture and scope decisions.
