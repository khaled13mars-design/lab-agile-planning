const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

function createDatabase(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new Database(filePath);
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

  const getAll = () => db.prepare("SELECT payload FROM tasks ORDER BY updated_at DESC")
    .all().map(row => JSON.parse(row.payload));

  const replaceAll = tasks => {
    if (!Array.isArray(tasks)) throw new TypeError("Tasks must be an array.");
    const insert = db.prepare("INSERT INTO tasks (id, payload, updated_at) VALUES (?, ?, ?)");
    const transaction = db.transaction(items => {
      db.prepare("DELETE FROM tasks").run();
      for (const task of items) {
        if (!task || typeof task.id !== "string" || !task.id || typeof task.title !== "string") continue;
        insert.run(task.id, JSON.stringify(task), task.updatedAt || task.createdAt || new Date().toISOString());
      }
    });
    transaction(tasks);
    return { count: db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count };
  };

  const backup = async destination => {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    await db.backup(destination);
    return destination;
  };

  return Object.freeze({
    getAll,
    replaceAll,
    backup,
    close: () => db.close(),
    count: () => db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count
  });
}

module.exports = { createDatabase };
