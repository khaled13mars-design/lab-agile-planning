const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createDatabase } = require("./database.cjs");

test("SQLite persists tasks across database reopen", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taskforge-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "database", "taskforge.db");
  let db = createDatabase(file);
  t.after(() => { try { db.close(); } catch {} });
  const tasks = [
    { id: "one", title: "Build", status: "todo", priority: "high" },
    { id: "two", title: "Test", status: "done", priority: "medium" }
  ];
  assert.deepEqual(db.replaceAll(tasks), { count: 2 });
  db.close();
  db = createDatabase(file);
  assert.equal(db.count(), 2);
  assert.deepEqual(new Set(db.getAll().map(task => task.id)), new Set(["one", "two"]));
  db.close();
});

test("replaceAll is atomic and rejects invalid input", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taskforge-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = createDatabase(path.join(dir, "taskforge.db"));
  t.after(() => db.close());
  db.replaceAll([{ id: "safe", title: "Keep me", status: "todo", priority: "medium" }]);
  assert.throws(() => db.replaceAll(null), /array/);
  assert.throws(() => db.replaceAll([{ id: "duplicate", title: "First", status: "todo", priority: "medium" }, { id: "duplicate", title: "Second", status: "todo", priority: "medium" }]));
  assert.equal(db.count(), 1);
  assert.equal(db.getAll()[0].id, "safe");
});

test("replaceAll rejects invalid records without changing existing data", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taskforge-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = createDatabase(path.join(dir, "taskforge.db"));
  t.after(() => db.close());
  db.replaceAll([{ id: "keep", title: "Keep", status: "todo", priority: "low" }]);
  assert.throws(() => db.replaceAll([{ id: "bad", title: "Bad", status: "unknown", priority: "low" }]));
  assert.equal(db.count(), 1);
  assert.equal(db.getAll()[0].id, "keep");
});

test("readBackup validates and reads a TaskForge SQLite backup", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taskforge-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = createDatabase(path.join(dir, "source.db"));
  t.after(() => source.close());
  source.replaceAll([{ id: "restore-me", title: "Restore me", status: "todo", priority: "high" }]);
  const backupPath = await source.backup(path.join(dir, "backups", "valid.db"));
  assert.equal(source.readBackup(backupPath)[0].id, "restore-me");
  const invalidPath = path.join(dir, "not-a-database.db");
  fs.writeFileSync(invalidPath, "not sqlite");
  assert.throws(() => source.readBackup(invalidPath));
});

test("SQLite backup is a readable independent database", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "taskforge-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = createDatabase(path.join(dir, "source.db"));
  t.after(() => source.close());
  source.replaceAll([{ id: "backup-task", title: "Backup me", status: "done", priority: "low" }]);
  const backupPath = await source.backup(path.join(dir, "backups", "copy.db"));
  const copy = createDatabase(backupPath);
  t.after(() => copy.close());
  assert.equal(copy.count(), 1);
  assert.equal(copy.getAll()[0].title, "Backup me");
});
