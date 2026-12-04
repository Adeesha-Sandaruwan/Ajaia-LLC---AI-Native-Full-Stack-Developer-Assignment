import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";

const localValues = new Map<string, string>();
const localStorageMock: Storage = {
  get length() { return localValues.size; },
  clear: () => localValues.clear(),
  getItem: (key) => localValues.get(key) ?? null,
  key: (index) => [...localValues.keys()][index] ?? null,
  removeItem: (key) => { localValues.delete(key); },
  setItem: (key, value) => { localValues.set(key, String(value)); },
};

Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorageMock });

function deleteDatabase(name: string) {
  return new Promise<void>((resolve, reject) => {
    const request = window.indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked."));
  });
}

test("migrates documents and preserves rich text and sharing across reloads", async () => {
  localStorage.clear();
  await deleteDatabase("paper-workspace");

  const formattedContent = {
    type: "doc",
    content: [{
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Quarterly plan", marks: [{ type: "bold" }] }],
    }],
  };
  const legacyDocuments = [
    { id: "owned-doc", title: "My plan", content: formattedContent, updatedAt: 1 },
    { id: "shared-doc", title: "Team plan", content: formattedContent, updatedAt: 2, ownerId: "maya", sharedWith: ["adeesha"] },
  ];
  localStorage.setItem("papertrail.documents.v1", JSON.stringify(legacyDocuments));

  const { loadDocuments, saveDocuments } = await import("./document-storage");
  const migrated = await loadDocuments("adeesha", ["adeesha", "maya", "jordan"]);
  assert.equal(migrated.mode, "indexeddb");
  assert.equal(migrated.documents.length, 2);
  assert.equal(migrated.documents[0].ownerId, "adeesha", "documents from the original version receive the default owner");
  assert.deepEqual(migrated.documents[1].sharedWith, ["adeesha"]);
  assert.deepEqual(migrated.documents[1].content, formattedContent, "TipTap formatting is preserved during migration");
  assert.equal(localStorage.getItem("papertrail.documents.v1"), null, "legacy storage is cleared after a successful migration");

  const editedSharedDocument = {
    ...migrated.documents[1],
    title: "Team plan v2",
    sharedWith: ["adeesha", "jordan"],
    content: {
      type: "doc",
      content: [{ type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Review draft" }] }] }] }],
    },
    importHtml: "<p>temporary import content</p>",
  };
  await saveDocuments([editedSharedDocument]);

  const afterRefresh = await loadDocuments("adeesha", ["adeesha", "maya", "jordan"]);
  assert.equal(afterRefresh.documents.length, 1);
  assert.equal(afterRefresh.documents[0].title, "Team plan v2");
  assert.deepEqual(afterRefresh.documents[0].sharedWith, ["adeesha", "jordan"]);
  assert.deepEqual(afterRefresh.documents[0].content, editedSharedDocument.content, "list structure remains intact after reload");
  assert.equal(afterRefresh.documents[0].importHtml, undefined, "temporary import HTML is not persisted");
});
