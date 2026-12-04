import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Permission = "viewer" | "editor";
export type PublicPermission = "restricted" | Permission;

export type SharedPerson = { email: string; permission: Permission };
export type FeedbackKind = "comment" | "suggestion";
export type FeedbackStatus = "open" | "resolved" | "accepted" | "rejected";
export type DocumentFeedback = {
  id: string;
  kind: FeedbackKind;
  body: string;
  suggestedText?: string;
  status: FeedbackStatus;
  authorId: string;
  authorEmail: string;
  createdAt: number;
};
export type DocumentVersion = { id: string; title: string; content: Record<string, unknown>; createdAt: number; createdBy?: string | null };

export type RemoteDocument = {
  id: string;
  title: string;
  content: Record<string, unknown>;
  updatedAt: number;
  ownerId: string;
  ownerEmail: string;
  sharedWith: string[];
  sharePermissions: Record<string, Permission>;
  shareToken: string;
  publicPermission: PublicPermission;
  canEdit: boolean;
  importHtml?: string;
  feedback?: DocumentFeedback[];
  versions?: DocumentVersion[];
};

type DocumentRow = {
  id: string;
  owner_id: string;
  owner_email: string;
  title: string;
  content: Record<string, unknown>;
  share_token: string;
  public_permission: PublicPermission;
  updated_at: string;
};

type ShareRow = { document_id: string; email: string; permission: Permission };

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function mapDocument(row: DocumentRow, shareRows: ShareRow[], user: User): RemoteDocument {
  const people = shareRows.filter((share) => share.document_id === row.id);
  const currentPermission = people.find((share) => share.email === user.email?.toLowerCase())?.permission;
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    updatedAt: Date.parse(row.updated_at),
    ownerId: row.owner_id,
    ownerEmail: row.owner_email,
    sharedWith: people.map((share) => share.email),
    sharePermissions: Object.fromEntries(people.map((share) => [share.email, share.permission])),
    shareToken: row.share_token,
    publicPermission: row.public_permission,
    canEdit: row.owner_id === user.id || currentPermission === "editor",
  };
}

export async function listDocuments(client: SupabaseClient, user: User): Promise<RemoteDocument[]> {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error("Your account does not have a verified email address.");

  const ownedResult = await client.from("documents").select("*").eq("owner_id", user.id).order("updated_at", { ascending: false });
  throwIfError(ownedResult.error);
  const accessResult = await client.from("document_shares").select("document_id,email,permission").eq("email", email);
  throwIfError(accessResult.error);
  const accessRows = (accessResult.data ?? []) as ShareRow[];
  const sharedIds = [...new Set(accessRows.map((share) => share.document_id))];
  const sharedResult = sharedIds.length
    ? await client.from("documents").select("*").in("id", sharedIds).order("updated_at", { ascending: false })
    : { data: [], error: null };
  throwIfError(sharedResult.error);

  const rows = [...(ownedResult.data ?? []), ...(sharedResult.data ?? [])] as DocumentRow[];
  const ids = rows.map((row) => row.id);
  const allSharesResult = ids.length
    ? await client.from("document_shares").select("document_id,email,permission").in("document_id", ids)
    : { data: [], error: null };
  throwIfError(allSharesResult.error);
  const allShares = allSharesResult.data as ShareRow[];
  return rows.map((row) => mapDocument(row, allShares, user));
}

export async function createRemoteDocument(
  client: SupabaseClient,
  user: User,
  document: { title: string; content: Record<string, unknown> },
): Promise<RemoteDocument> {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error("Your account does not have a verified email address.");
  const result = await client.from("documents").insert({
    title: document.title,
    content: document.content,
  }).select("*").single();
  if (result.error?.code === "42501") {
    throw new Error("The database blocked document creation. Run 20261204020000_harden_document_insert_rls.sql in the SQL Editor for the same Supabase project configured in .env.local, then refresh and try again.");
  }
  throwIfError(result.error);
  return mapDocument(result.data as DocumentRow, [], user);
}

export async function saveRemoteDocument(client: SupabaseClient, document: RemoteDocument) {
  const result = await client.from("documents").update({
    title: document.title,
    content: document.content,
    updated_at: new Date().toISOString(),
  }).eq("id", document.id);
  throwIfError(result.error);
}

export async function setPersonAccess(
  client: SupabaseClient,
  documentId: string,
  email: string,
  permission: Permission | null,
  userId: string,
) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = permission
    ? await client.from("document_shares").upsert({
        document_id: documentId,
        email: normalizedEmail,
        permission,
        created_by: userId,
      }, { onConflict: "document_id,email" })
    : await client.from("document_shares").delete().eq("document_id", documentId).eq("email", normalizedEmail);
  throwIfError(result.error);
}

export async function setLinkAccess(client: SupabaseClient, documentId: string, permission: PublicPermission) {
  const result = await client.rpc("set_document_link_permission", { p_document_id: documentId, p_permission: permission });
  throwIfError(result.error);
  if (!result.data) throw new Error("Only the document owner can change link access.");
}

export async function getPublicDocument(client: SupabaseClient, token: string) {
  const result = await client.rpc("get_public_document", { p_share_token: token });
  throwIfError(result.error);
  const row = result.data?.[0] as { id: string; title: string; content: Record<string, unknown>; owner_email: string; permission: Permission; updated_at: string } | undefined;
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    ownerEmail: row.owner_email,
    permission: row.permission,
    updatedAt: Date.parse(row.updated_at),
  };
}

export async function savePublicDocument(client: SupabaseClient, token: string, title: string, content: Record<string, unknown>) {
  const result = await client.rpc("update_public_document", {
    p_share_token: token,
    p_title: title,
    p_content: content,
  });
  throwIfError(result.error);
  if (!result.data) throw new Error("This link does not have editing access.");
}
