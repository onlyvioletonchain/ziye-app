import fs from "node:fs";
import path from "node:path";

export function loadMigrations(root) {
  const dir = path.join(root, "migrations");
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => fs.readFileSync(path.join(dir, name), "utf8"))
    .join("\n");
}
