"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { explainEmailSendError } from "@/lib/auth-email-errors";

export function SignInScreen({ client, onDemo }: { client: SupabaseClient | null; onDemo: () => void }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client) return;
    setSending(true);
    setError("");
    const { error: authError } = await client.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (authError) setError(explainEmailSendError(authError));
    else setSent(true);
    setSending(false);
  };

  return <main className="auth-shell">
    <section className="auth-card">
      <Link className="brand auth-brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link>
      <p className="welcome-eyebrow">YOUR IDEAS, TOGETHER</p>
      <h1>Sign in to your workspace.</h1>
      <p className="auth-description">Use your email to get a secure sign-in link. Share documents with people by their real email address.</p>
      {sent ? <div className="auth-success" role="status"><span>✉</span><div><strong>Check your inbox</strong><p>A sign-in link is on its way to {email.trim().toLowerCase()}.</p></div></div> : <form className="auth-form" onSubmit={signIn}>
        <label htmlFor="auth-email">Email address</label>
        <input id="auth-email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
        <button className="auth-submit" disabled={sending || !client}>{sending ? "Sending link…" : "Continue with email"}</button>
        {error && <p className="auth-error" role="alert">{error}</p>}
      </form>}
      <div className="auth-divider"><span>or</span></div>
      <button className="demo-submit" type="button" onClick={onDemo}>Continue without signing in</button>
      <p className="demo-signin-note">Try seeded accounts and simulated sharing. Demo data stays in this browser.</p>
      <p className="auth-footnote">A new account is created automatically the first time you sign in.</p>
    </section>
  </main>;
}

export function SetupScreen({ onDemo }: { onDemo?: () => void }) {
  return <main className="auth-shell"><section className="auth-card setup-card">
    <Link className="brand auth-brand" href="/"><span className="brand-mark"><span /></span><span>paper<span className="brand-period">.</span></span></Link>
    <p className="welcome-eyebrow">ONE LAST SETUP STEP</p>
    <h1>Connect your workspace.</h1>
    <p className="auth-description">Real accounts and cross-device sharing need a Supabase project. Continue without signing in to try the local demo.</p>
    <pre className="setup-env"><code>NEXT_PUBLIC_SUPABASE_URL=…{"\n"}NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=…</code></pre>
    <p className="auth-footnote">Run the SQL migration in <code>supabase/migrations</code> before signing in. External email sign-in links require custom SMTP in Supabase.</p>
    {onDemo && <button className="demo-submit setup-demo-submit" type="button" onClick={onDemo}>Continue without signing in</button>}
  </section></main>;
}
