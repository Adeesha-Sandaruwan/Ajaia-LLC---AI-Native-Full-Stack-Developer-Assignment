# Paper

Paper is a responsive document workspace for creating, editing, importing, and sharing rich-text documents. You can try it without signing in using the browser-local demo, or sign in with email for Supabase-backed accounts and cross-device sharing.

**Live app:** [ajaia-llc-ai-native-full-stack-deve-peach.vercel.app](https://ajaia-llc-ai-native-full-stack-deve-peach.vercel.app/)

## Features

- Create, rename, edit, save, and reopen documents.
- Format text with headings, bold, italic, underline, bulleted lists, and numbered lists.
- Import `.txt` and `.md` files up to 5 MB.
- Share by email with Viewer or Editor permissions, or create a public viewer/editor link.
- Try seeded demo accounts—Adeesha, Maya, and Jordan—to simulate sharing without email.
- Add comments and suggestions, view presence indicators, and restore earlier document versions.
- Export Markdown or print/save as PDF.

The demo stores its documents and simulated sharing data in this browser. It does not sync to Supabase or other devices. Presence indicates who is viewing; simultaneous live text editing is not implemented.

## Run locally

### Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project for real accounts and cross-device sharing. Supabase is optional for the no-login demo.

### Install dependencies

```bash
npm install
```

### Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Continue without signing in** for the local demo, or enter your email to use real account mode.

### Optional: configure Supabase

Copy `.env.example` to `.env.local` and set the project URL and publishable key:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Use the publishable key only. Never put a Supabase secret or service-role key in a `NEXT_PUBLIC_` variable.

In the Supabase SQL Editor, run the migration files in `supabase/migrations` in filename order:

1. `20261204000000_real_document_sharing.sql`
2. `20261204010000_fix_document_insert_rls.sql`
3. `20261204020000_harden_document_insert_rls.sql`
4. `20261204030000_document_stretch_features.sql`

If you already ran the initial sharing migration, apply any missing migrations—especially the hardened document insert policy and collaboration features migrations.

In **Supabase → Authentication → URL Configuration**:

- For local development, set the Site URL to `http://localhost:3000`.
- Add `http://localhost:3000/auth/confirm` to the allowed Redirect URLs.
- For the deployed app, add `https://ajaia-llc-ai-native-full-stack-deve-peach.vercel.app/auth/confirm`.
- You may also allow `/auth/callback` for older sign-in emails.

In **Supabase → Authentication → Email Templates**, use these links:

**Magic Link**

```html
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=magiclink">Sign in to Paper</a>
```

**Confirm Signup**

```html
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=signup">Confirm your Paper account</a>
```

The app verifies these token-hash links at `/auth/confirm`. Supabase’s built-in email provider has a low project-wide send limit and may restrict recipients. Configure custom SMTP for reliable email delivery to external addresses.

## Data and sharing

Real accounts use Supabase Auth and Postgres. Row-level security limits document access to owners and people who have been granted access. Public links use unguessable tokens and can be disabled by changing general access back to **Restricted**.

Demo accounts and sharing are simulated locally in browser storage. Use the profile menu to switch between Adeesha, Maya, and Jordan and view a document as different users.

Older browser-local documents can be imported into a real account from the migration banner after signing in. Existing demo sharing is not converted into real email access; share those documents again using actual email addresses.

## Quality checks

```bash
npm run lint
npm test
npm run build
```

## Deploy to Vercel

Import this repository into Vercel as a Next.js project. Set these environment variables for the environments you deploy:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Add the deployed app’s `/auth/confirm` URL to Supabase Auth’s allowed Redirect URLs and configure the email templates above. The app uses the standard Next.js production build:

```bash
npm run build
```

## Project notes

- [Architecture note](./ARCHITECTURE.md)
- [AI workflow note](./AI_WORKFLOW.md)
- [Submission contents](./SUBMISSION.md)
