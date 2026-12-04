export type PersistedDocument = {
  id: string;
  title: string;
  content: Record<string, unknown>;
  updatedAt: number;
  ownerId: string;
  sharedWith: string[];
  sharePermissions?: Record<string, "viewer" | "editor">;
  publicPermission?: "restricted" | "viewer" | "editor";
  shareToken?: string;
  feedback?: import("@/lib/sharing-service").DocumentFeedback[];
  versions?: import("@/lib/sharing-service").DocumentVersion[];
  importHtml?: string;
};

export type StorageMode = "indexeddb" | "localstorage";

const DATABASE_NAME = "paper-workspace";
const DATABASE_VERSION = 1;
const DOCUMENT_STORE = "documents";
const LEGACY_STORAGE_KEY = "papertrail.documents.v1";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DOCUMENT_STORE)) {
        database.createObjectStore(DOCUMENT_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error("Could not open the document database."));
    };
    request.onblocked = () => {
      databasePromise = null;
      reject(new Error("The document database upgrade is blocked by another tab."));
    };
  });
  return databasePromise;
}

function normalizeDocuments(value: unknown, defaultOwnerId: string, knownUserIds: string[]): PersistedDocument[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is PersistedDocument =>
    item && typeof item.id === "string" && typeof item.title === "string" && item.content && typeof item.content === "object",
  ).map((document) => ({
    ...document,
    ownerId: knownUserIds.includes(document.ownerId) ? document.ownerId : defaultOwnerId,
    sharedWith: Array.isArray(document.sharedWith)
      ? document.sharedWith.filter((userId) => typeof userId === "string" && knownUserIds.includes(userId))
      : [],
  }));
}

function withoutTemporaryContent(document: PersistedDocument): PersistedDocument {
  const stored = { ...document };
  delete stored.importHtml;
  return stored;
}

function readLegacyDocuments(defaultOwnerId: string, knownUserIds: string[]): PersistedDocument[] {
  try {
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    return legacy ? normalizeDocuments(JSON.parse(legacy), defaultOwnerId, knownUserIds) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(documents: PersistedDocument[]) {
  const stored = documents.map(withoutTemporaryContent);
  window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(stored));
}

function removeLegacyDocuments() {
  try { window.localStorage.removeItem(LEGACY_STORAGE_KEY); }
  catch { /* IndexedDB remains the source of truth when local storage is unavailable. */ }
}

async function readIndexedDocuments(database: IDBDatabase): Promise<PersistedDocument[]> {
  const transaction = database.transaction(DOCUMENT_STORE, "readonly");
  const request = transaction.objectStore(DOCUMENT_STORE).getAll();
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as PersistedDocument[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read saved documents."));
  });
}

async function writeIndexedDocuments(database: IDBDatabase, documents: PersistedDocument[]) {
  const transaction = database.transaction(DOCUMENT_STORE, "readwrite");
  const store = transaction.objectStore(DOCUMENT_STORE);
  store.clear();
  documents.forEach((document) => store.put(withoutTemporaryContent(document)));
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save documents."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Document saving was interrupted."));
  });
}

export async function loadDocuments(defaultOwnerId: string, knownUserIds: string[]) {
  try {
    const database = await openDatabase();
    const saved = await readIndexedDocuments(database);
    if (saved.length > 0) {
      return { documents: normalizeDocuments(saved, defaultOwnerId, knownUserIds), mode: "indexeddb" as const };
    }

    const migrated = readLegacyDocuments(defaultOwnerId, knownUserIds);
    if (migrated.length > 0) {
      await writeIndexedDocuments(database, migrated);
      removeLegacyDocuments();
    }
    return { documents: migrated, mode: "indexeddb" as const };
  } catch {
    return { documents: readLegacyDocuments(defaultOwnerId, knownUserIds), mode: "localstorage" as const };
  }
}

export async function saveDocuments(documents: PersistedDocument[]): Promise<StorageMode> {
  const savedDocuments = documents.map(withoutTemporaryContent);
  try {
    const database = await openDatabase();
    await writeIndexedDocuments(database, savedDocuments);
    removeLegacyDocuments();
    return "indexeddb";
  } catch {
    writeLocalFallback(savedDocuments);
    return "localstorage";
  }
}
