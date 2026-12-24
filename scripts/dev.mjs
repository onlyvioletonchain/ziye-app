#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApi } from "../functions/_lib/api.js";
import { openSqliteD1 } from "../server/sqlite-d1.mjs";
import { loadMigrations } from "../server/migrations.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadDevVars() {
  const file = path.join(root, ".dev.vars");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDevVars();

const db = openSqliteD1(path.join(root, ".data/ziye.sqlite"), loadMigrations(root));

const env = {
  DB: db,
  DEV_AUTH_BYPASS: process.env.DEV_AUTH_BYPASS || "false",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  ALLOWED_EMAILS: process.env.ALLOWED_EMAILS || "",
  INVITE_CODE: process.env.INVITE_CODE || "",
  SESSION_SECRET: process.env.SESSION_SECRET || "ziye-local-dev-session-secret",
  MEDIA_BASE_URL: process.env.MEDIA_BASE_URL || "/library",
};

const apiPort = 8788;
const server = http.createServer(async (req, res) => {
  const url = `http://127.0.0.1:${apiPort}${req.url}`;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  });
  const response = await handleApi(request, env);
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.listen(apiPort, "127.0.0.1", () => {
  console.log(`Ziye API http://127.0.0.1:${apiPort}`);
});

const vite = spawn("npx", ["vite", "--host", "127.0.0.1", "--port", "5173"], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});

function shutdown() {
  vite.kill("SIGTERM");
  server.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
