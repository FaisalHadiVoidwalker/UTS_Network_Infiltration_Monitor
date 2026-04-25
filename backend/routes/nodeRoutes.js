const express = require("express");

const {
  createNode,
  deleteNode,
  deleteStatusHistory,
  getNodeById,
  listStatusHistory,
  listNodes,
  updateNode,
} = require("../controllers/nodeController");
const { authenticateToken } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authenticateToken);

router.get("/", listNodes);
router.get("/status-history", listStatusHistory);
router.get("/:id", getNodeById);
router.post("/", createNode);
router.put("/:id", updateNode);
router.delete("/status-history", deleteStatusHistory);
router.delete("/:id", deleteNode);

module.exports = router;
