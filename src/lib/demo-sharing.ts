import { loadDocuments, saveDocuments, type PersistedDocument } from "@/lib/document-storage";
import type { RemoteDocument } from "@/lib/sharing-service";

export const DEMO_MODE_KEY = "papertrail.demo-mode.v1";
export const DEMO_ACCOUNT_KEY = "papertrail.demo-account.v1";
export const DEMO_USERS = [
  { id: "demo-adeesha", name: "Adeesha Sandaruwan", email: "adeesha@example.com" },
  { id: "demo-maya", name: "Maya Chen", email: "maya@example.com" },
  { id: "demo-jordan", name: "Jordan Lee", email: "jordan@example.com" },
] as const;

const legacyDemoIds = ["adeesha", "maya", "jordan"];
const knownDemoIds = [...DEMO_USERS.map((user) => user.id), ...legacyDemoIds];
export const DEFAULT_DEMO_USER_ID = DEMO_USERS[0].id;

export function getDemoUser(userId: string) {
  return DEMO_USERS.find((user) => user.id === userId) ?? DEMO_USERS[0];
}

export function localToDemoDocument(document: PersistedDocument, viewerId: string): RemoteDocument {
  const legacyIdMap = new Map(legacyDemoIds.map((id, index) => [id, DEMO_USERS[index].id]));
  const ownerId = DEMO_USERS.some((user) => user.id === document.ownerId) ? document.ownerId : legacyIdMap.get(document.ownerId) ?? viewerId;
  const owner = getDemoUser(ownerId);
  const legacyEmails = new Map(legacyDemoIds.map((id, index) => [id, DEMO_USERS[index].email]));
  const sharedWith = (document.sharedWith ?? []).map((value) => legacyEmails.get(value) ?? value)
    .filter((email) => DEMO_USERS.some((user) => user.email === email));
  const sharePermissions = Object.fromEntries(Object.entries(document.sharePermissions ?? {}).map(([key, permission]) => [legacyEmails.get(key) ?? key, permission]));
  const permission = sharePermissions[getDemoUser(viewerId).email];
  return {
    id: document.id,
    title: document.title,
    content: document.content,
    updatedAt: document.updatedAt,
    ownerId,
    ownerEmail: owner.email,
    sharedWith,
    sharePermissions,
    shareToken: document.shareToken ?? document.id,
    publicPermission: document.publicPermission ?? "restricted",
    canEdit: ownerId === viewerId || permission === "editor",
    importHtml: document.importHtml,
    feedback: document.feedback,
    versions: document.versions,
  };
}

export function demoDocumentToLocal(document: RemoteDocument): PersistedDocument {
  return {
    id: document.id,
    title: document.title,
    content: document.content,
    updatedAt: document.updatedAt,
    ownerId: document.ownerId,
    sharedWith: document.sharedWith,
    sharePermissions: document.sharePermissions,
    publicPermission: document.publicPermission,
    shareToken: document.shareToken,
    importHtml: document.importHtml,
    feedback: document.feedback,
    versions: document.versions,
  };
}

export async function loadDemoDocuments(viewerId: string) {
  const result = await loadDocuments(viewerId, knownDemoIds);
  return result.documents.map((document) => localToDemoDocument(document, viewerId));
}

export async function saveDemoDocuments(documents: RemoteDocument[]) {
  return saveDocuments(documents.map(demoDocumentToLocal));
}
