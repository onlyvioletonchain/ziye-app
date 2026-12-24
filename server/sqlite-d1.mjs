import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openSqliteD1(file, migrationSql) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(migrationSql);
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const binds = [];
      const api = {
        bind(...args) {
          binds.push(...args);
          return api;
        },
        async first() {
          return statement.get(...binds) ?? null;
        },
        async all() {
          return { results: statement.all(...binds) };
        },
        async run() {
          const info = statement.run(...binds);
          return { success: true, meta: info };
        },
      };
      return api;
    },
  };
}
