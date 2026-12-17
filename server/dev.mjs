import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const dbProc = spawn(process.execPath, [path.join(__dirname, "db-server.mjs")], {
  cwd: rootDir,
  stdio: "inherit",
});

const viteBin = path.join(rootDir, "node_modules", "vite", "bin", "vite.js");
const webProc = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: "inherit",
});

function shutdown(signal) {
  dbProc.kill(signal);
  webProc.kill(signal);
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

dbProc.on("exit", (code) => {
  if (code && code !== 0) {
    webProc.kill();
    process.exit(code);
  }
});

webProc.on("exit", (code) => {
  dbProc.kill();
  process.exit(code ?? 0);
});
