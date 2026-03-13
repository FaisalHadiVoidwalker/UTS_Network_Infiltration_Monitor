const database = require("../database");

const publicUserSelect = `
  SELECT id, email, created_at
  FROM users
`;

async function createUser({ email, password }) {
  const result = await database.run(
    `
      INSERT INTO users (email, password)
      VALUES (?, ?)
    `,
    [email, password]
  );

  return findById(result.id);
}

function findByEmail(email) {
  return database.get(
    `
      SELECT id, email, password, created_at
      FROM users
      WHERE email = ?
    `,
    [email]
  );
}

function findById(id) {
  return database.get(`${publicUserSelect} WHERE id = ?`, [id]);
}

module.exports = {
  createUser,
  findByEmail,
  findById,
};
