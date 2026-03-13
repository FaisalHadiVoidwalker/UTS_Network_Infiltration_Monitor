const express = require("express");

const {
  createNode,
  deleteNode,
  getNodeById,
  listNodes,
  updateNode,
} = require("../controllers/nodeController");
const { authenticateToken } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authenticateToken);

router.get("/", listNodes);
router.get("/:id", getNodeById);
router.post("/", createNode);
router.put("/:id", updateNode);
router.delete("/:id", deleteNode);

module.exports = router;
