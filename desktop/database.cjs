const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

function createDatabase(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new Database(filePath);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.exec(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS tasks_updated_at_idx ON tasks(updated_at);
    `);
    const columns = new Set(db.pragma("table_info(tasks)").map(column => column.name));
    if (!["id", "payload", "updated_at"].every(column => columns.has(column))) throw new Error("TaskForge database schema is incomplete.");
  } catch (error) {
    try { db.close(); } catch {}
    throw error;
  }

  const getAll = () => db.prepare("SELECT payload FROM tasks ORDER BY updated_at DESC")
    .all().map(row => JSON.parse(row.payload));

  const replaceAll = tasks => {
    if (!Array.isArray(tasks)) throw new TypeError("Tasks must be an array.");
    const seen = new Set();
    for (const task of tasks) {
      if (!task || typeof task.id !== "string" || !task.id.trim() || typeof task.title !== "string" || !task.title.trim()) throw new TypeError("Every task must have a non-empty string id and title.");
      if (seen.has(task.id)) throw new Error("Duplicate task id: " + task.id);
      seen.add(task.id);
      if (!["todo", "progress", "done"].includes(task.status)) throw new TypeError("Invalid task status.");
      if (!["high", "medium", "low"].includes(task.priority)) throw new TypeError("Invalid task priority.");
    }
    const insert = db.prepare("INSERT INTO tasks (id, payload, updated_at) VALUES (?, ?, ?)");
    const transaction = db.transaction(items => {
      db.prepare("DELETE FROM tasks").run();
      for (const task of items) insert.run(task.id, JSON.stringify(task), task.updatedAt || task.createdAt || new Date().toISOString());
    });
    transaction(tasks);
    return { count: db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count };
  };

  const readBackup = filePath => {
    const source = new Database(filePath, { readonly: true, fileMustExist: true });
    try {
      const integrity = source.pragma("integrity_check", { simple: true });
      if (integrity !== "ok") throw new Error("The selected backup failed SQLite integrity checks.");
      const table = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasks'").get();
      if (!table) throw new Error("The selected file is not a TaskForge database.");
      const rows = source.prepare("SELECT payload FROM tasks ORDER BY updated_at DESC").all();
      const imported = rows.map(row => JSON.parse(row.payload));
      const ids = new Set();
      for (const task of imported) {
        if (!task || typeof task.id !== "string" || typeof task.title !== "string" || !["todo", "progress", "done"].includes(task.status) || !["high", "medium", "low"].includes(task.priority) || ids.has(task.id)) throw new Error("The backup contains invalid or duplicate task records.");
        ids.add(task.id);
      }
      return imported;
    } finally { source.close(); }
  };
  const backup = async destination => {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    await db.backup(destination);
    return destination;
  };

  return Object.freeze({
    getAll,
    replaceAll,
    readBackup,
    backup,
    close: () => db.close(),
    count: () => db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count
  });
}

module.exports = { createDatabase };
