const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const dataDirectory = path.join(__dirname, "data");
const defaultDbPath = path.join(
  dataDirectory,
  "network-infiltration-monitor.sqlite",
);
const dbPath = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : defaultDbPath;
const databaseDirectory = path.dirname(dbPath);

if (!fs.existsSync(databaseDirectory)) {
  fs.mkdirSync(databaseDirectory, { recursive: true });
}
const db = new sqlite3.Database(dbPath, (error) => {
  if (error) {
    console.error("Failed to connect to the SQLite database.", error);
  }
});

const supportedNodeStatuses = ["normal", "warning", "compromised", "offline"];
const nodeStatusListSql = supportedNodeStatuses
  .map((status) => `'${status}'`)
  .join(", ");

const createUsersTableSql = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime'))
  )
`;

const createAppMetadataTableSql = `
  CREATE TABLE IF NOT EXISTS app_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT (datetime('now','localtime'))
  )
`;

const createNodesTableSql = `
  CREATE TABLE IF NOT EXISTS nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'normal'
      CHECK (status IN (${nodeStatusListSql})),
    user_id INTEGER,
    created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  )
`;

const createNodesUserIndexSql = `
  CREATE INDEX IF NOT EXISTS idx_nodes_user_id
  ON nodes (user_id)
`;

const createNodesStatusIndexSql = `
  CREATE INDEX IF NOT EXISTS idx_nodes_status
  ON nodes (status)
`;

const createNodeStatusHistoryTableSql = `
  CREATE TABLE IF NOT EXISTS node_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id INTEGER,
    user_id INTEGER NOT NULL,
    node_name TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    previous_status TEXT
      CHECK (previous_status IS NULL OR previous_status IN (${nodeStatusListSql})),
    new_status TEXT NOT NULL
      CHECK (new_status IN (${nodeStatusListSql})),
    changed_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`;

const createNodeStatusHistoryUserIndexSql = `
  CREATE INDEX IF NOT EXISTS idx_node_status_history_user_id
  ON node_status_history (user_id)
`;

const createNodeStatusHistoryNodeIndexSql = `
  CREATE INDEX IF NOT EXISTS idx_node_status_history_node_id
  ON node_status_history (node_id)
`;

const createNodeStatusHistoryChangedAtIndexSql = `
  CREATE INDEX IF NOT EXISTS idx_node_status_history_changed_at
  ON node_status_history (changed_at)
`;

const backfillNodeStatusHistorySql = `
  INSERT INTO node_status_history (
    node_id,
    user_id,
    node_name,
    ip_address,
    previous_status,
    new_status,
    changed_at
  )
  SELECT
    nodes.id,
    nodes.user_id,
    nodes.name,
    nodes.ip_address,
    NULL,
    nodes.status,
    nodes.created_at
  FROM nodes
  WHERE nodes.user_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM node_status_history
      WHERE node_status_history.node_id = nodes.id
        AND node_status_history.previous_status IS NULL
    )
`;

const schemaSql = [
  createAppMetadataTableSql.trim(),
  createUsersTableSql.trim(),
  createNodesTableSql.trim(),
  createNodesUserIndexSql.trim(),
  createNodesStatusIndexSql.trim(),
  createNodeStatusHistoryTableSql.trim(),
  createNodeStatusHistoryUserIndexSql.trim(),
  createNodeStatusHistoryNodeIndexSql.trim(),
  createNodeStatusHistoryChangedAtIndexSql.trim(),
].join(";\n\n");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) {
        reject(error);
        return;
      }

      resolve({
        id: this.lastID,
        changes: this.changes,
      });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

function exec(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function closeDatabase() {
  return new Promise((resolve, reject) => {
    db.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function getTableMetadata(tableName) {
  return get(
    `
      SELECT name, sql
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `,
    [tableName],
  );
}

async function getTableColumns(tableName) {
  return all(`PRAGMA table_info(${tableName})`);
}

function hasExactColumns(columns, expectedColumns) {
  return (
    columns.length === expectedColumns.length &&
    expectedColumns.every(
      (columnName, index) => columns[index]?.name === columnName,
    )
  );
}

async function ensureUsersTable() {
  const usersTable = await getTableMetadata("users");

  if (!usersTable) {
    await run(createUsersTableSql);
    return;
  }

  const columns = await getTableColumns("users");
  const columnNames = columns.map((column) => column.name);

  if (hasExactColumns(columns, ["id", "email", "password", "created_at"])) {
    return;
  }

  const passwordSourceColumn = columnNames.includes("password")
    ? "password"
    : columnNames.includes("password_hash")
      ? "password_hash"
      : null;

  await run("DROP TABLE IF EXISTS users_new");
  await run(createUsersTableSql.replace("users", "users_new"));

  if (columnNames.includes("email") && passwordSourceColumn) {
    const createdAtExpression = columnNames.includes("created_at")
      ? "created_at"
      : "CURRENT_TIMESTAMP";

    await run(
      `
        INSERT INTO users_new (id, email, password, created_at)
        SELECT id, email, ${passwordSourceColumn}, ${createdAtExpression}
        FROM users
        WHERE email IS NOT NULL
      `,
    );
  }

  await run("DROP TABLE users");
  await run("ALTER TABLE users_new RENAME TO users");
}

async function ensureNodesTable() {
  const nodesTable = await getTableMetadata("nodes");

  if (!nodesTable) {
    await run(createNodesTableSql);
    return;
  }

  const columns = await getTableColumns("nodes");
  const columnNames = columns.map((column) => column.name);
  const hasRequiredConstraint = supportedNodeStatuses.every((status) =>
    String(nodesTable.sql || "").includes(`'${status}'`),
  );

  if (
    hasExactColumns(columns, [
      "id",
      "name",
      "ip_address",
      "status",
      "user_id",
      "created_at",
    ]) &&
    hasRequiredConstraint
  ) {
    return;
  }

  await run("DROP TABLE IF EXISTS nodes_new");
  await run(createNodesTableSql.replace("nodes", "nodes_new"));

  const ipAddressSourceColumn = columnNames.includes("ip_address")
    ? "ip_address"
    : columnNames.includes("ipAddress")
      ? "ipAddress"
      : null;

  if (columnNames.includes("name") && ipAddressSourceColumn) {
    const selectColumns = [];
    const targetColumns = [];

    if (columnNames.includes("id")) {
      targetColumns.push("id");
      selectColumns.push("id");
    }

    targetColumns.push("name", "ip_address", "status", "user_id", "created_at");
    selectColumns.push(
      "name",
      ipAddressSourceColumn,
      columnNames.includes("status")
        ? `CASE
             WHEN status IN (${nodeStatusListSql}) THEN status
             ELSE 'normal'
           END`
        : "'normal'",
      columnNames.includes("user_id") ? "user_id" : "NULL",
      columnNames.includes("created_at") ? "created_at" : "CURRENT_TIMESTAMP",
    );

    await run(
      `
        INSERT INTO nodes_new (${targetColumns.join(", ")})
        SELECT ${selectColumns.join(", ")}
        FROM nodes
      `,
    );
  }

  await run("DROP TABLE nodes");
  await run("ALTER TABLE nodes_new RENAME TO nodes");
}

async function backfillNodeStatusHistoryOnce() {
  const metadataKey = "node_status_history_backfilled";
  const metadata = await get("SELECT value FROM app_metadata WHERE key = ?", [
    metadataKey,
  ]);

  if (metadata) {
    return;
  }

  await run(backfillNodeStatusHistorySql);
  await run(
    `
      INSERT INTO app_metadata (key, value, updated_at)
      VALUES (?, ?, datetime('now','localtime'))
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `,
    [metadataKey, "true"],
  );
}

let initializationPromise = null;

async function initializeDatabase() {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      try {
        await exec("PRAGMA foreign_keys = OFF");
        await run(createAppMetadataTableSql);
        await ensureUsersTable();
        await ensureNodesTable();
        await run(createNodeStatusHistoryTableSql);
        await backfillNodeStatusHistoryOnce();
        await run(createNodesUserIndexSql);
        await run(createNodesStatusIndexSql);
        await run(createNodeStatusHistoryUserIndexSql);
        await run(createNodeStatusHistoryNodeIndexSql);
        await run(createNodeStatusHistoryChangedAtIndexSql);
      } finally {
        await exec("PRAGMA foreign_keys = ON");
      }
    })().catch((error) => {
      initializationPromise = null;
      throw error;
    });
  }

  return initializationPromise;
}

module.exports = {
  all,
  closeDatabase,
  db,
  dbPath,
  exec,
  get,
  initializeDatabase,
  run,
  schemaSql,
  supportedNodeStatuses,
};
