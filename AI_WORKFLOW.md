# AI Workflow Note

## How AI assistance was used

Codex was used as a coding assistant to inspect the existing Next.js project, map the assignment requirements to the current implementation, draft and revise application code, and prepare documentation. Work was organized on feature branches and pushed in small, reviewable commits.

AI assistance covered React and TypeScript implementation, Supabase schema and row-level security migrations, UI copy, setup instructions, and error handling. The implementation was reviewed against the assignment requirements and existing project structure before being kept.

## Validation

The project was checked with ESLint and a production Next.js build. The repository also includes an automated persistence test, runnable with `npm test`. Validation was local; the Supabase database and Vercel deployment use external project settings that must be configured separately.

## Human and project-specific configuration

The owner must supply Supabase project credentials, apply the SQL migrations, configure Auth redirects and email templates, and set Vercel environment variables. Email delivery depends on the Supabase project's SMTP configuration and rate limits. No service-role key is required in the browser.

## Design decisions

- The no-login demo uses browser storage and seeded accounts to make sharing and collaboration flows demonstrable without creating real accounts.
- Real accounts use Supabase Auth, Postgres, row-level security, and private Realtime presence channels.
- Markdown export is generated in the browser. PDF export uses the browser print dialog.
- Simultaneous live text editing is outside the implemented scope; presence shows who is viewing the document.
