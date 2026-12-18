import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DB_PATH = path.resolve(process.env.ANIVAULT_DB_PATH || path.join(ROOT_DIR, "db.json"));
const SEED_PATH = path.join(ROOT_DIR, "db.seed.json");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PORT = Number(process.env.ANIVAULT_DB_PORT || (process.argv.includes("--serve-dist") ? 3001 : 3001));
const SERVE_DIST = process.argv.includes("--serve-dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

let writeChain = Promise.resolve();

async function ensureDbFile() {
  try {
    await fs.access(DB_PATH);
  } catch {
    try {
      const seedRaw = await fs.readFile(SEED_PATH, "utf8");
      await fs.writeFile(DB_PATH, seedRaw, "utf8");
    } catch {
      await fs.writeFile(
        DB_PATH,
        JSON.stringify({ version: 1, prefs: { theme: "dark" }, entries: [] }, null, 2),
        "utf8"
      );
    }
  }
}

async function readDb() {
  await ensureDbFile();
  const raw = await fs.readFile(DB_PATH, "utf8");
  const parsed = JSON.parse(raw);
  return {
    version: typeof parsed.version === "number" ? parsed.version : 1,
    prefs: parsed.prefs && typeof parsed.prefs === "object" ? parsed.prefs : { theme: "dark" },
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
  };
}

function writeDb(nextDb) {
  const payload = JSON.stringify(nextDb, null, 2) + "\n";
  writeChain = writeChain.then(async () => {
    const tmpPath = `${DB_PATH}.tmp`;
    await fs.writeFile(tmpPath, payload, "utf8");
    await fs.rename(tmpPath, DB_PATH);
  });
  return writeChain;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) return {};
  return JSON.parse(text);
}

async function serveStatic(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath.split("?")[0];
  let filePath = path.join(DIST_DIR, safePath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    filePath = path.join(DIST_DIR, "index.html");
  }
  const ext = path.extname(filePath).toLowerCase();
  const content = await fs.readFile(filePath);
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    sendJson(res, 400, { error: "Missing URL" });
    return;
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  try {
    if (pathname.startsWith("/mangadex-api/") && req.method === "GET") {
      const targetPath = pathname.slice("/mangadex-api".length) + url.search;
      const upstream = await fetch(`https://api.mangadex.org${targetPath}`, {
        headers: {
          Accept: "application/json",
          "User-Agent": "AniVault/2.0",
        },
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      res.end(text);
      return;
    }

    if (pathname.startsWith("/mangadex-covers/") && req.method === "GET") {
      const targetPath = pathname.slice("/mangadex-covers".length);
      const upstream = await fetch(`https://uploads.mangadex.org/covers${targetPath}`, {
        headers: { "User-Agent": "AniVault/2.0" },
      });
      if (!upstream.ok) {
        res.writeHead(upstream.status);
        res.end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, {
        "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=86400",
      });
      res.end(buf);
      return;
    }

    if (pathname === "/api/health" && req.method === "GET") {
      const db = await readDb();
      sendJson(res, 200, {
        ok: true,
        storage: "db.json",
        dbPath: DB_PATH,
        count: db.entries.length,
      });
      return;
    }

    if (pathname === "/api/db" && req.method === "GET") {
      const db = await readDb();
      sendJson(res, 200, { ...db, dbPath: DB_PATH });
      return;
    }

    if (pathname === "/api/entries" && req.method === "GET") {
      const db = await readDb();
      sendJson(res, 200, { entries: db.entries });
      return;
    }

    if (pathname === "/api/entries" && req.method === "POST") {
      const body = await readBody(req);
      const db = await readDb();
      const now = new Date().toISOString();
      const entry = {
        ...body,
        id: body.id || `entry-${crypto.randomUUID().slice(0, 8)}`,
        updatedAt: body.updatedAt || now,
      };
      const idx = db.entries.findIndex((item) => item.id === entry.id);
      if (idx >= 0) {
        db.entries[idx] = entry;
      } else {
        db.entries.unshift(entry);
      }
      await writeDb(db);
      sendJson(res, 201, { entry, entries: db.entries });
      return;
    }

    if (pathname === "/api/entries" && req.method === "PUT") {
      const body = await readBody(req);
      const db = await readDb();
      db.entries = Array.isArray(body.entries) ? body.entries : [];
      await writeDb(db);
      sendJson(res, 200, { entries: db.entries });
      return;
    }

    if (pathname.startsWith("/api/entries/")) {
      const id = decodeURIComponent(pathname.slice("/api/entries/".length));
      if (req.method === "PATCH") {
        const patch = await readBody(req);
        const db = await readDb();
        const idx = db.entries.findIndex((item) => item.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: "Entry not found" });
          return;
        }
        const updated = {
          ...db.entries[idx],
          ...patch,
          id,
          updatedAt: patch.updatedAt || new Date().toISOString(),
        };
        db.entries[idx] = updated;
        await writeDb(db);
        sendJson(res, 200, { entry: updated, entries: db.entries });
        return;
      }

      if (req.method === "DELETE") {
        const db = await readDb();
        const before = db.entries.length;
        db.entries = db.entries.filter((item) => item.id !== id);
        if (db.entries.length === before) {
          sendJson(res, 404, { error: "Entry not found" });
          return;
        }
        await writeDb(db);
        sendJson(res, 200, { ok: true, entries: db.entries });
        return;
      }
    }

    if (pathname === "/api/prefs" && req.method === "PATCH") {
      const patch = await readBody(req);
      const db = await readDb();
      db.prefs = { ...db.prefs, ...patch };
      await writeDb(db);
      sendJson(res, 200, { prefs: db.prefs });
      return;
    }

    if (pathname === "/api/reset" && req.method === "POST") {
      const seedRaw = await fs.readFile(SEED_PATH, "utf8");
      const seed = JSON.parse(seedRaw);
      const db = await readDb();
      const next = {
        version: 1,
        prefs: db.prefs,
        entries: Array.isArray(seed.entries) ? seed.entries : [],
      };
      await writeDb(next);
      sendJson(res, 200, next);
      return;
    }

    if (SERVE_DIST && !pathname.startsWith("/api/")) {
      await serveStatic(pathname, res);
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : "Internal server error" });
  }
});

ensureDbFile().then(() => {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`AniVault db.json API listening on http://127.0.0.1:${PORT} (${DB_PATH})`);
  });
});
