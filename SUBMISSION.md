# Submission

## Included

- **Local setup and run instructions:** [README.md](./README.md), including optional Supabase setup, local demo instructions, Auth configuration, and Vercel deployment notes.
- **Architecture note:** [ARCHITECTURE.md](./ARCHITECTURE.md), describing storage, authentication, access control, and scope decisions.
- **AI workflow note:** [AI_WORKFLOW.md](./AI_WORKFLOW.md), describing AI assistance, validation, and required project configuration.
- **Product:** Paper, a responsive Next.js document editor with rich-text editing, `.txt`/`.md` import, save/reopen, and editable workspace names.
- **Sharing:** real email-based access and public viewer/editor links using Supabase, plus a no-login demo with seeded accounts and simulated sharing.
- **Persistence and permissions:** Supabase Postgres and row-level security for signed-in use; IndexedDB/localStorage for browser-local demo use.
- **Collaboration stretch features:** presence indicators, comments and suggestions, version history with restore, Markdown export, and browser print-to-PDF.
- **Automated quality:** ESLint, a production build, and a persistence test (`npm test`).
- **Database migrations:** SQL setup for sharing, document insert RLS, and collaboration features in `supabase/migrations`.

## Live product

[Open the deployed Paper app](https://ajaia-llc-ai-native-full-stack-deve-peach.vercel.app/)

The supplied URL responded with HTTP 200 when checked on 2026-12-04. The no-login demo can be tried without Supabase email access. Real account persistence and sharing require the Supabase migrations and Vercel environment/Auth settings described in the README.
