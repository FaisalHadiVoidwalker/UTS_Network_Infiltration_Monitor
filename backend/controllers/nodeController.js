const nodeModel = require("../models/nodeModel");

const ipRegex =
  /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)){3}$/;

const allowedStatuses = ["normal", "warning", "compromised", "offline"];

function serializeNode(node) {
  if (!node) {
    return null;
  }

  return {
    id: node.id,
    name: node.name,
    ip_address: node.ip_address,
    status: node.status,
    user_id: node.user_id,
    created_at: node.created_at,
  };
}

function serializeStatusHistory(history) {
  if (!history) {
    return null;
  }

  return {
    id: history.id,
    node_id: history.node_id,
    node_name: history.node_name,
    ip_address: history.ip_address,
    previous_status: history.previous_status,
    new_status: history.new_status,
    changed_at: history.changed_at,
  };
}

function normalizeNodeInput(input = {}) {
  return {
    name: input.name !== undefined ? String(input.name).trim() : undefined,
    ipAddress:
      input.ipAddress !== undefined
        ? String(input.ipAddress).trim()
        : input.ip_address !== undefined
          ? String(input.ip_address).trim()
          : undefined,
    status:
      input.status !== undefined
        ? String(input.status).trim().toLowerCase()
        : undefined,
  };
}

function validateNodeInput(input, isPartial = false) {
  if (
    (!isPartial || input.name !== undefined) &&
    input.name !== undefined &&
    !input.name
  ) {
    return "name cannot be empty.";
  }

  if (
    (!isPartial || input.ipAddress !== undefined) &&
    input.ipAddress !== undefined &&
    !input.ipAddress
  ) {
    return "ip_address cannot be empty.";
  }

  if (input.ipAddress !== undefined && !ipRegex.test(input.ipAddress)) {
    return "Invalid ip_address format.";
  }

  if (
    input.status !== undefined &&
    !allowedStatuses.includes(String(input.status).toLowerCase())
  ) {
    return "status must be one of: normal, warning, compromised, offline.";
  }

  return null;
}

async function listNodes(req, res, next) {
  try {
    const status =
      req.query.status !== undefined
        ? String(req.query.status).trim().toLowerCase()
        : undefined;

    if (status && !allowedStatuses.includes(status)) {
      res.status(400).json({
        message:
          "status query parameter must be one of: normal, warning, compromised, offline.",
      });
      return;
    }

    const nodes = await nodeModel.listNodes({
      status,
      userId: req.user.id,
    });

    res.json(nodes.map(serializeNode));
  } catch (error) {
    next(error);
  }
}

async function getNodeById(req, res, next) {
  try {
    const node = await nodeModel.findByIdForUser(req.params.id, req.user.id);

    if (!node) {
      res.status(404).json({
        message: "Node not found.",
      });
      return;
    }

    res.json({
      data: serializeNode(node),
    });
  } catch (error) {
    next(error);
  }
}

async function listStatusHistory(req, res, next) {
  try {
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 50)
      : 10;

    const history = await nodeModel.listStatusHistory({
      userId: req.user.id,
      limit,
    });

    res.json(history.map(serializeStatusHistory));
  } catch (error) {
    next(error);
  }
}

async function deleteStatusHistory(req, res, next) {
  try {
    const result = await nodeModel.deleteStatusHistory(req.user.id);

    res.json({
      message: "Status history deleted successfully.",
      deleted_count: result.changes,
    });
  } catch (error) {
    next(error);
  }
}

async function createNode(req, res, next) {
  try {
    const payload = normalizeNodeInput(req.body);
    const validationError = validateNodeInput(payload);

    if (validationError) {
      res.status(400).json({ message: validationError });
      return;
    }

    if (!payload.name || !payload.ipAddress) {
      res.status(400).json({
        message: "name and ip_address are required.",
      });
      return;
    }

    const node = await nodeModel.createNode({
      name: payload.name,
      ipAddress: payload.ipAddress,
      status: payload.status || "normal",
      userId: req.user.id,
    });

    res.status(201).json({
      message: "Node created successfully.",
      data: serializeNode(node),
    });
  } catch (error) {
    next(error);
  }
}

async function updateNode(req, res, next) {
  try {
    const existingNode = await nodeModel.findByIdForUser(
      req.params.id,
      req.user.id,
    );

    if (!existingNode) {
      res.status(404).json({
        message: "Node not found.",
      });
      return;
    }

    const payload = normalizeNodeInput(req.body);
    const validationError = validateNodeInput(payload, true);

    if (validationError) {
      res.status(400).json({ message: validationError });
      return;
    }

    if (
      payload.name === undefined &&
      payload.ipAddress === undefined &&
      payload.status === undefined
    ) {
      res.status(400).json({
        message:
          "Provide at least one field to update: name, ip_address, or status.",
      });
      return;
    }

    const updatedNode = await nodeModel.updateNode(req.params.id, req.user.id, {
      name: payload.name !== undefined ? payload.name : existingNode.name,
      ipAddress:
        payload.ipAddress !== undefined
          ? payload.ipAddress
          : existingNode.ip_address,
      status:
        payload.status !== undefined ? payload.status : existingNode.status,
    });

    if (
      payload.status !== undefined &&
      payload.status !== existingNode.status
    ) {
      await nodeModel.createStatusHistory({
        nodeId: updatedNode.id,
        userId: req.user.id,
        nodeName: updatedNode.name,
        ipAddress: updatedNode.ip_address,
        previousStatus: existingNode.status,
        newStatus: updatedNode.status,
      });
    }

    res.json({
      message: "Node updated successfully.",
      data: serializeNode(updatedNode),
    });
  } catch (error) {
    next(error);
  }
}

async function deleteNode(req, res, next) {
  try {
    const existingNode = await nodeModel.findByIdForUser(
      req.params.id,
      req.user.id,
    );

    if (!existingNode) {
      res.status(404).json({
        message: "Node not found.",
      });
      return;
    }

    await nodeModel.deleteNode(req.params.id, req.user.id);

    res.json({
      message: "Node deleted successfully.",
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createNode,
  deleteNode,
  deleteStatusHistory,
  getNodeById,
  listStatusHistory,
  listNodes,
  updateNode,
};
