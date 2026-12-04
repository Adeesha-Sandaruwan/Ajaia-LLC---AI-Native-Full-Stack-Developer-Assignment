# Paper — collaborative document editor

A small Next.js document editor for the Ajaia AI-Native Full Stack Developer assignment.

## Local setup

Requirements: Node.js 20.9 or newer. A Supabase project is optional for the no-login demo and required for real accounts and sharing.

1. For a fresh Supabase project, run the SQL files in [`supabase/migrations`](./supabase/migrations) in filename order. If sharing is already set up, run the latest missing migrations: [`20261204020000_harden_document_insert_rls.sql`](./supabase/migrations/20261204020000_harden_document_insert_rls.sql) (if not already applied) and [`20261204030000_document_stretch_features.sql`](./supabase/migrations/20261204030000_document_stretch_features.sql). Use the SQL Editor for the same project configured in `.env.local`.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key from the Supabase project settings. The publishable key is designed for client use; row-level security protects the database. Never put a Supabase secret/service-role key in a `NEXT_PUBLIC_` variable.
3. In Supabase Auth URL Configuration, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/confirm` as an allowed redirect URL. For the deployed site, add `https://ajaia-llc-ai-native-full-stack-deve-peach.vercel.app/auth/confirm` too. You may also allow `/auth/callback` on both origins for older sign-in emails. Keep email confirmation enabled.
4. In Supabase Auth > Email Templates, set the **Magic link** template link to `<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=magiclink">Sign in to Paper</a>`, and set the **Confirm signup** template link to `<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=signup">Confirm your Paper account</a>`. Use `RedirectTo` so the link follows the correct local or deployed app URL. These token-hash links let the recipient accept an invitation in their own browser.
5. Install and start the app:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Continue without signing in** for the local demo, or enter your email and follow the magic link for a real account. The demo includes seeded account switching and simulated sharing, and keeps all demo data in this browser; the real account path uses Supabase Auth and cloud storage.

Run the checks with `npm run lint`, `npm test`, and `npm run build`.

## Documents and sharing

- Create and edit rich-text documents with headings, bold, italic, underline, and lists.
- Import `.txt` and `.md` files up to 5 MB. Markdown headings, emphasis, and lists are converted to editor content. Unsupported types, empty files, and oversized files are rejected.
- Documents and sharing permissions are stored in Supabase Postgres. Rich-text content is saved as TipTap JSON.
- The no-login demo saves documents in IndexedDB with a localStorage fallback. It simulates cross-user sharing among seeded accounts in this browser; demo data does not sync to real accounts or other devices.
- Demo mode includes seeded Adeesha, Maya, and Jordan accounts. Use the account menu to switch users and try Viewer/Editor access, comments, suggestions, version history, presence across browser tabs, and public links. Demo data and links stay in this browser.
- Add people by email and assign Viewer or Editor access. They receive a sign-in email and, after signing in with that same address, see the document under **Shared with me**. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) to send email to external addresses.
- Supabase's built-in email provider has a low project-wide rate limit. If sign-in or invite email hits the limit, wait for it to reset or configure custom SMTP; document access remains saved if only the invitation email failed.
- Turn on **Anyone with the link** to create a public viewer or editor link. The URL contains an unguessable token. Turning general access back to **Restricted** immediately disables that link.
- Signed-in collaborators see real-time presence through private Supabase Realtime channels. Comments and suggestions are stored per document; editors can resolve comments and accept or decline suggestions. The database records up to 50 prior document versions and supports restoring them.
- Export Markdown from the editor toolbar. The PDF action opens the browser print dialog, where **Save as PDF** creates the file.
- Older browser-local documents remain on the device until the signed-in owner chooses **Import documents**. Previous demo-account access lists are not carried over; re-share those documents using real email addresses.

## Deploy to Vercel

Import the GitHub repository as a Next.js project. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel for the environments you deploy. Add the Vercel app's `/auth/confirm` URL to Supabase Auth's allowed redirects, and use the token-hash email templates described above. Configure SMTP in Supabase if reviewers need email at addresses outside the Supabase organization. The app requires no service-role key and uses Vercel's standard Next.js build (`npm run build`).

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the architecture and scope decisions.
