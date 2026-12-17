import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { SEED_DATABASE } from "@/lib/seed";
import type { LibraryDatabase, LibraryEntry, ThemeMode } from "@/types/library";

const LOCAL_STORAGE_KEY = "anivault.fallback.v1";
const IDB_NAME = "anivault-storage";
const IDB_STORE = "kv";
const IDB_KEY = "library-db";
const NATIVE_DB_FILE = "anivault-db.json";

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function cloneSeedDatabase(): LibraryDatabase {
  return {
    version: 1,
    prefs: { ...SEED_DATABASE.prefs },
    entries: SEED_DATABASE.entries.map((e) => ({ ...e })),
  };
}

function normalizeDb(raw: unknown): LibraryDatabase | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = raw as Partial<LibraryDatabase>;
  return {
    version: typeof parsed.version === "number" ? parsed.version : 1,
    prefs: parsed.prefs && typeof parsed.prefs === "object" ? parsed.prefs : { theme: "dark" },
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    dbPath: typeof parsed.dbPath === "string" ? parsed.dbPath : undefined,
  };
}

function readLocalStorage(): LibraryDatabase | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return normalizeDb(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalStorage(db: LibraryDatabase): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors (IndexedDB / native file holds larger libraries)
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdb(): Promise<LibraryDatabase | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(normalizeDb(req.result));
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdb(db: LibraryDatabase): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(
        { version: db.version, prefs: db.prefs, entries: db.entries },
        IDB_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readNativeFile(): Promise<LibraryDatabase | null> {
  if (!isNativeApp()) return null;
  try {
    const res = await Filesystem.readFile({
      path: NATIVE_DB_FILE,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    const text = typeof res.data === "string" ? res.data : await res.data.text();
    const parsed = normalizeDb(JSON.parse(text));
    if (parsed) {
      parsed.dbPath = `App data/${NATIVE_DB_FILE}`;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeNativeFile(db: LibraryDatabase): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Filesystem.writeFile({
      path: NATIVE_DB_FILE,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      data: JSON.stringify(
        { version: db.version, prefs: db.prefs, entries: db.entries },
        null,
        2
      ),
    });
  } catch {
    // ignore filesystem errors; IndexedDB & localStorage still mirror data
  }
}

async function readDeviceDatabase(): Promise<LibraryDatabase> {
  if (isNativeApp()) {
    const fromNative = await readNativeFile();
    if (fromNative) {
      writeLocalStorage(fromNative);
      await writeIdb(fromNative);
      return fromNative;
    }
  }

  const fromIdb = await readIdb();
  if (fromIdb) {
    writeLocalStorage(fromIdb);
    if (isNativeApp()) {
      await writeNativeFile(fromIdb);
      fromIdb.dbPath = `App data/${NATIVE_DB_FILE}`;
    }
    return fromIdb;
  }

  const fromLocal = readLocalStorage();
  if (fromLocal) {
    await writeIdb(fromLocal);
    if (isNativeApp()) {
      await writeNativeFile(fromLocal);
      fromLocal.dbPath = `App data/${NATIVE_DB_FILE}`;
    }
    return fromLocal;
  }

  // First launch on phone / static web: initialize from bundled seed entries
  const seeded = cloneSeedDatabase();
  if (isNativeApp()) {
    seeded.dbPath = `App data/${NATIVE_DB_FILE}`;
  }
  await writeDeviceDatabase(seeded);
  return seeded;
}

async function writeDeviceDatabase(db: LibraryDatabase): Promise<void> {
  writeLocalStorage(db);
  await Promise.all([writeIdb(db), writeNativeFile(db)]);
}

async function fetchJsonApi<T>(input: string, init?: RequestInit): Promise<T> {
  if (isNativeApp()) {
    throw new Error("Native app uses local device storage");
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(input, { ...init, signal: controller.signal });
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("application/json")) {
      throw new Error("API unavailable");
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export interface LoadResult {
  db: LibraryDatabase;
  backendConnected: boolean;
}

export async function loadDatabase(): Promise<LoadResult> {
  if (typeof navigator !== "undefined" && navigator.storage?.persist) {
    void navigator.storage.persist().catch(() => {});
  }

  if (isNativeApp()) {
    return { db: await readDeviceDatabase(), backendConnected: false };
  }

  try {
    const db = await fetchJsonApi<LibraryDatabase>("/api/db", { cache: "no-store" });
    await writeDeviceDatabase(db);
    return { db, backendConnected: true };
  } catch {
    return { db: await readDeviceDatabase(), backendConnected: false };
  }
}

export async function createEntryApi(
  entry: Omit<LibraryEntry, "id" | "updatedAt"> & { id?: string; updatedAt?: string }
): Promise<{ entries: LibraryEntry[]; entry: LibraryEntry; backendConnected: boolean }> {
  const payload: LibraryEntry = {
    ...entry,
    id: entry.id || `entry-${Date.now().toString(36)}`,
    updatedAt: entry.updatedAt || new Date().toISOString(),
  };

  try {
    const data = await fetchJsonApi<{ entries: LibraryEntry[]; entry: LibraryEntry }>("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries: data.entries });
    return { entries: data.entries, entry: data.entry, backendConnected: true };
  } catch {
    const db = await readDeviceDatabase();
    const entries = [payload, ...db.entries];
    await writeDeviceDatabase({ ...db, entries });
    return { entries, entry: payload, backendConnected: false };
  }
}

export async function updateEntryApi(
  id: string,
  patch: Partial<LibraryEntry>
): Promise<{ entries: LibraryEntry[]; backendConnected: boolean }> {
  const nextPatch = { ...patch, updatedAt: new Date().toISOString() };
  try {
    const data = await fetchJsonApi<{ entries: LibraryEntry[] }>(
      `/api/entries/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPatch),
      }
    );
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries: data.entries });
    return { entries: data.entries, backendConnected: true };
  } catch {
    const db = await readDeviceDatabase();
    const entries = db.entries.map((item) =>
      item.id === id ? { ...item, ...nextPatch } : item
    );
    await writeDeviceDatabase({ ...db, entries });
    return { entries, backendConnected: false };
  }
}

export async function deleteEntryApi(
  id: string
): Promise<{ entries: LibraryEntry[]; backendConnected: boolean }> {
  try {
    const data = await fetchJsonApi<{ entries: LibraryEntry[] }>(
      `/api/entries/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries: data.entries });
    return { entries: data.entries, backendConnected: true };
  } catch {
    const db = await readDeviceDatabase();
    const entries = db.entries.filter((item) => item.id !== id);
    await writeDeviceDatabase({ ...db, entries });
    return { entries, backendConnected: false };
  }
}

export async function replaceEntriesApi(
  entries: LibraryEntry[]
): Promise<{ entries: LibraryEntry[]; backendConnected: boolean }> {
  try {
    const data = await fetchJsonApi<{ entries: LibraryEntry[] }>("/api/entries", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
    });
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries: data.entries });
    return { entries: data.entries, backendConnected: true };
  } catch {
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries });
    return { entries, backendConnected: false };
  }
}

export async function resetSamplesApi(): Promise<{
  entries: LibraryEntry[];
  backendConnected: boolean;
}> {
  try {
    const data = await fetchJsonApi<{ entries: LibraryEntry[] }>("/api/reset", {
      method: "POST",
    });
    const db = await readDeviceDatabase();
    await writeDeviceDatabase({ ...db, entries: data.entries });
    return { entries: data.entries, backendConnected: true };
  } catch {
    const db = await readDeviceDatabase();
    const seeded = cloneSeedDatabase();
    await writeDeviceDatabase({ ...db, entries: seeded.entries });
    return { entries: seeded.entries, backendConnected: false };
  }
}

export async function saveThemeApi(theme: ThemeMode): Promise<void> {
  const db = await readDeviceDatabase();
  await writeDeviceDatabase({ ...db, prefs: { ...db.prefs, theme } });
  try {
    await fetchJsonApi("/api/prefs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    });
  } catch {
    // Device storage already updated
  }
}
