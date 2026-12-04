import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentFeedback, DocumentVersion, FeedbackKind, FeedbackStatus } from "@/lib/sharing-service";

type FeedbackRow = {
  id: string;
  kind: FeedbackKind;
  body: string;
  suggested_text: string | null;
  status: FeedbackStatus;
  author_id: string;
  author_email: string;
  created_at: string;
};

function mapFeedback(row: FeedbackRow): DocumentFeedback {
  return {
    id: row.id,
    kind: row.kind,
    body: row.body,
    suggestedText: row.suggested_text ?? undefined,
    status: row.status,
    authorId: row.author_id,
    authorEmail: row.author_email,
    createdAt: Date.parse(row.created_at),
  };
}

export async function listDocumentFeedback(client: SupabaseClient, documentId: string) {
  const { data, error } = await client.from("document_feedback").select("*").eq("document_id", documentId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as FeedbackRow[]).map(mapFeedback);
}

export async function addDocumentFeedback(
  client: SupabaseClient,
  documentId: string,
  user: User,
  input: { kind: FeedbackKind; body: string; suggestedText?: string },
) {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error("Your account needs an email address to add feedback.");
  const { data, error } = await client.from("document_feedback").insert({
    document_id: documentId,
    kind: input.kind,
    body: input.body.trim(),
    suggested_text: input.suggestedText?.trim() || null,
    author_id: user.id,
    author_email: email,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return mapFeedback(data as FeedbackRow);
}

export async function setDocumentFeedbackStatus(client: SupabaseClient, feedbackId: string, status: FeedbackStatus) {
  const { error } = await client.from("document_feedback").update({ status }).eq("id", feedbackId);
  if (error) throw new Error(error.message);
}

type VersionRow = { id: string; title: string; content: Record<string, unknown>; created_at: string; created_by: string | null };

export async function listDocumentVersions(client: SupabaseClient, documentId: string) {
  const { data, error } = await client.from("document_versions").select("*").eq("document_id", documentId).order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return ((data ?? []) as VersionRow[]).map((row): DocumentVersion => ({
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: Date.parse(row.created_at),
    createdBy: row.created_by,
  }));
}
