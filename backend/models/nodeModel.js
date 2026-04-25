const database = require("../database");

const nodeSelect = `
  SELECT
    nodes.id,
    nodes.name,
    nodes.ip_address,
    nodes.status,
    nodes.user_id,
    nodes.created_at,
    users.email AS user_email
  FROM nodes
  LEFT JOIN users ON users.id = nodes.user_id
`;

function listNodes(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.status) {
    conditions.push("nodes.status = ?");
    params.push(String(filters.status).toLowerCase());
  }

  if (filters.userId !== undefined) {
    conditions.push("nodes.user_id = ?");
    params.push(filters.userId);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  return database.all(
    `${nodeSelect} ${whereClause} ORDER BY nodes.created_at DESC, nodes.id DESC`,
    params,
  );
}

function findById(id) {
  return database.get(`${nodeSelect} WHERE nodes.id = ?`, [id]);
}

function findByIdForUser(id, userId) {
  return database.get(
    `${nodeSelect} WHERE nodes.id = ? AND nodes.user_id = ?`,
    [id, userId],
  );
}

async function createNode({ name, ipAddress, status, userId }) {
  const result = await database.run(
    `
      INSERT INTO nodes (name, ip_address, status, user_id)
      VALUES (?, ?, ?, ?)
    `,
    [name, ipAddress, status, userId],
  );

  await createStatusHistory({
    nodeId: result.id,
    userId,
    nodeName: name,
    ipAddress,
    previousStatus: null,
    newStatus: status,
  });

  return findById(result.id);
}

async function updateNode(id, userId, { name, ipAddress, status }) {
  await database.run(
    `
      UPDATE nodes
      SET
        name = ?,
        ip_address = ?,
        status = ?,
        user_id = ?
      WHERE id = ? AND user_id = ?
    `,
    [name, ipAddress, status, userId, id, userId],
  );

  return findByIdForUser(id, userId);
}

function deleteNode(id, userId) {
  return database.run("DELETE FROM nodes WHERE id = ? AND user_id = ?", [
    id,
    userId,
  ]);
}

function createStatusHistory({
  nodeId,
  userId,
  nodeName,
  ipAddress,
  previousStatus,
  newStatus,
}) {
  return database.run(
    `
      INSERT INTO node_status_history (
        node_id,
        user_id,
        node_name,
        ip_address,
        previous_status,
        new_status
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    [nodeId, userId, nodeName, ipAddress, previousStatus, newStatus],
  );
}

function listStatusHistory({ userId, limit = 10 }) {
  return database.all(
    `
      SELECT
        id,
        node_id,
        user_id,
        node_name,
        ip_address,
        previous_status,
        new_status,
        changed_at
      FROM node_status_history
      WHERE user_id = ?
      ORDER BY changed_at DESC, id DESC
      LIMIT ?
    `,
    [userId, limit],
  );
}

function deleteStatusHistory(userId) {
  return database.run("DELETE FROM node_status_history WHERE user_id = ?", [
    userId,
  ]);
}

module.exports = {
  createNode,
  createStatusHistory,
  deleteNode,
  deleteStatusHistory,
  findById,
  findByIdForUser,
  listStatusHistory,
  listNodes,
  updateNode,
};
