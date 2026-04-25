function getPagePath(pageName) {
  if (typeof window.resolvePagePath === "function") {
    return window.resolvePagePath(pageName);
  }

  return window.location.pathname.includes("/pages/")
    ? `./${pageName}`
    : `pages/${pageName}`;
}

function escapeHtml(value) {
  const htmlEscapes = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return String(value ?? "").replace(/[&<>"']/g, (match) => htmlEscapes[match]);
}

const nodeStatuses = ["normal", "warning", "compromised", "offline"];
let allNodes = [];
let currentStatusFilter = "all";

const dashboardIpAddressRegex =
  window.uiFeedback?.ipAddressRegex ||
  /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)){3}$/;

function bindDashboardInlineValidation(form) {
  if (window.uiFeedback?.bindInlineValidation) {
    window.uiFeedback.bindInlineValidation(form);
  }
}

function clearDashboardFormErrors(form) {
  if (window.uiFeedback?.clearFormErrors) {
    window.uiFeedback.clearFormErrors(form);
  }
}

function setDashboardFieldError(field, message) {
  if (window.uiFeedback?.setFieldError) {
    window.uiFeedback.setFieldError(field, message);
  }
}

function setDashboardButtonLoading(button, isLoading, loadingText) {
  if (window.uiFeedback?.setButtonLoading) {
    window.uiFeedback.setButtonLoading(button, isLoading, loadingText);
    return;
  }

  if (!button.dataset.originalText) {
    button.dataset.originalText = button.textContent.trim();
  }

  button.disabled = isLoading;
  button.textContent = isLoading ? loadingText : button.dataset.originalText;
}

function getActionFeedback(anchor) {
  const container =
    anchor.closest("form") ||
    anchor.closest(".action-card") ||
    anchor.closest(".stat-card") ||
    document.getElementById("dashboard-feedback");

  if (!container) {
    return null;
  }

  let actionFeedback = container.querySelector(".action-feedback");

  if (!actionFeedback) {
    actionFeedback = document.createElement("div");
    actionFeedback.className = "action-feedback";
    actionFeedback.setAttribute("aria-live", "polite");
    container.appendChild(actionFeedback);
  }

  return actionFeedback;
}

function clearActionFeedback(anchor) {
  const actionFeedback = getActionFeedback(anchor);

  if (actionFeedback) {
    actionFeedback.innerHTML = "";
  }
}

function showActionMessage(anchor, type, message) {
  showAlert(getActionFeedback(anchor), type, message);
}

function validateAddNodeForm(form) {
  const nameField = form.elements.name;
  const ipAddressField = form.elements.ip_address;
  const name = String(nameField.value || "").trim();
  const ipAddress = String(ipAddressField.value || "").trim();
  let isValid = true;

  clearDashboardFormErrors(form);

  if (!name) {
    setDashboardFieldError(nameField, "Nama node wajib diisi.");
    isValid = false;
  }

  if (!ipAddress) {
    setDashboardFieldError(ipAddressField, "Alamat IP wajib diisi.");
    isValid = false;
  } else if (!dashboardIpAddressRegex.test(ipAddress)) {
    setDashboardFieldError(
      ipAddressField,
      "IP address must be in format 192.168.1.1.",
    );
    isValid = false;
  }

  return isValid;
}

function validateNodeSelection(form, fieldName, message) {
  const field = form.elements[fieldName];

  clearDashboardFormErrors(form);

  if (!field.value) {
    setDashboardFieldError(field, message);
    return false;
  }

  return true;
}

function getStatusCounts(nodes) {
  const counts = nodeStatuses.reduce((summary, status) => {
    summary[status] = 0;
    return summary;
  }, {});

  nodes.forEach((node) => {
    if (counts[node.status] !== undefined) {
      counts[node.status] += 1;
    }
  });

  return counts;
}

function renderNodeSummary(nodes) {
  const nodeCount = document.getElementById("node-count");

  if (nodeCount) {
    nodeCount.textContent = String(nodes.length);
  }

  const statusCounts = getStatusCounts(nodes);

  nodeStatuses.forEach((status) => {
    const statusCount = document.getElementById(`status-count-${status}`);

    if (statusCount) {
      statusCount.textContent = String(statusCounts[status]);
    }
  });
}

function getFilteredNodes(nodes) {
  if (currentStatusFilter === "all") {
    return nodes;
  }

  return nodes.filter((node) => node.status === currentStatusFilter);
}

function renderNodeDiagram(nodes, totalNodeCount) {
  const diagram = document.getElementById("nodes-diagram");

  if (!diagram) {
    return;
  }

  const isFiltered = currentStatusFilter !== "all";
  const serverMeta = isFiltered
    ? `${nodes.length} dari ${totalNodeCount} node ditampilkan`
    : `${nodes.length} node sedang dipantau`;

  if (!nodes.length) {
    const emptyMessage = totalNodeCount
      ? `Tidak ada node dengan status ${formatStatusLabel(currentStatusFilter)}.`
      : "Tambahkan node pertama Anda untuk mulai memantau jaringan.";
    const emptyMeta = totalNodeCount
      ? serverMeta
      : "Belum ada node yang terhubung";

    diagram.innerHTML = `
      <div class="network-root-wrapper">
        <div class="network-root">
          <div class="network-node-card node-server">
            <div class="network-node-title">Server</div>
            <div class="network-node-meta">${emptyMeta}</div>
          </div>
        </div>
      </div>
      <div class="empty-network-state">
        ${emptyMessage}
      </div>
    `;
    return;
  }

  const nodeCards = nodes
    .map((node) => {
      const nodeName = escapeHtml(node.name);
      const ipAddress = escapeHtml(node.ip_address);
      const statusLabel = formatStatusLabel(node.status);
      const statusDescription = escapeHtml(getStatusDescription(node.status));

      return `
        <article class="network-child">
          <div class="network-node-card node-${node.status}">
            <div class="d-flex justify-content-between align-items-start gap-3">
              <div>
                <div class="network-node-title">${nodeName}</div>
                <div class="network-node-meta">${ipAddress}</div>
              </div>
              <span
                class="status-chip status-${node.status}"
                title="${statusDescription}"
                aria-label="${statusLabel}: ${statusDescription}"
              >${statusLabel}</span>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  diagram.innerHTML = `
    <div class="network-root-wrapper">
      <div class="network-root">
        <div class="network-node-card node-server">
          <div class="network-node-title">Server</div>
          <div class="network-node-meta">${serverMeta}</div>
        </div>
      </div>
    </div>
    <div class="network-connector"></div>
    <div class="network-children">${nodeCards}</div>
  `;
}

function formatStatusLabel(status) {
  const labels = {
    normal: "Normal",
    warning: "Warning",
    compromised: "Compromised",
    offline: "Offline",
  };

  return labels[status] || status;
}

function getStatusDescription(status) {
  const descriptions = {
    normal: "Berjalan stabil",
    warning: "Perlu diperiksa",
    compromised: "Indikasi kompromi",
    offline: "Tidak terhubung",
  };

  return descriptions[status] || "Status tidak diketahui";
}

function populateNodeSelectors(nodes) {
  const selectors = [
    document.getElementById("update-node-id"),
    document.getElementById("delete-node-id"),
  ];

  const options = nodes
    .map((node) => {
      const nodeName = escapeHtml(node.name);
      const ipAddress = escapeHtml(node.ip_address);

      return `<option value="${node.id}">${nodeName} (${ipAddress})</option>`;
    })
    .join("");

  selectors.forEach((selector) => {
    if (!selector) {
      return;
    }

    selector.innerHTML = `<option value="">Pilih node</option>${options}`;
  });
}

function formatHistoryDate(value) {
  if (!value) {
    return "Waktu tidak tersedia";
  }

  const date = new Date(String(value).replace(" ", "T"));

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderStatusHistory(history) {
  const historyList = document.getElementById("status-history-list");

  if (!historyList) {
    return;
  }

  if (!history.length) {
    historyList.innerHTML = `
      <div class="empty-history-state">
        Belum ada riwayat perubahan status.
      </div>
    `;
    return;
  }

  historyList.innerHTML = history
    .map((event) => {
      const nodeName = escapeHtml(event.node_name);
      const ipAddress = escapeHtml(event.ip_address);
      const changedAt = escapeHtml(formatHistoryDate(event.changed_at));
      const previousStatus = event.previous_status;
      const newStatus = event.new_status;
      const historyTitle = previousStatus
        ? "Status node diperbarui"
        : "Node mulai dipantau";
      const statusFlow = previousStatus
        ? `
          <span class="history-status-chip status-${previousStatus}">
            ${formatStatusLabel(previousStatus)}
          </span>
          <span class="history-arrow">ke</span>
          <span class="history-status-chip status-${newStatus}">
            ${formatStatusLabel(newStatus)}
          </span>
        `
        : `
          <span class="history-status-chip status-${newStatus}">
            Status awal ${formatStatusLabel(newStatus)}
          </span>
        `;

      return `
        <article class="status-history-item">
          <div class="history-item-top">
            <div>
              <div class="history-title">${historyTitle}</div>
              <div class="history-node">${nodeName}</div>
              <div class="history-meta">${ipAddress}</div>
            </div>
            <time class="history-time">${changedAt}</time>
          </div>
          <div class="history-status-flow">
            ${statusFlow}
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadStatusHistory() {
  const response = await window.apiFetch("/nodes/status-history?limit=8", {
    method: "GET",
    redirectOnUnauthorized: true,
  });

  const history = Array.isArray(response) ? response : response.data || [];

  renderStatusHistory(history);

  return history;
}

async function clearStatusHistory(feedback, button) {
  const actionFeedback = getActionFeedback(button);

  if (feedback) {
    feedback.innerHTML = "";
  }

  clearActionFeedback(button);
  setDashboardButtonLoading(button, true, "Menghapus...");

  try {
    const result = await window.apiFetch("/nodes/status-history", {
      method: "DELETE",
      redirectOnUnauthorized: true,
    });

    await loadStatusHistory();

    const deletedCount = result.deleted_count || 0;
    const message = deletedCount
      ? `${deletedCount} riwayat status berhasil dihapus.`
      : "Riwayat status sudah kosong.";

    showAlert(actionFeedback, "success", message);
  } catch (error) {
    if (error.status !== 401) {
      showAlert(actionFeedback, "danger", error.message);
    }
  } finally {
    setDashboardButtonLoading(button, false);
  }
}

function bindClearStatusHistory(feedback) {
  const button = document.getElementById("clear-status-history-button");

  if (!button) {
    return;
  }

  button.addEventListener("click", () => {
    const confirmed = window.confirm(
      "Hapus semua riwayat status? Catatan yang dihapus tidak dapat dikembalikan.",
    );

    if (!confirmed) {
      return;
    }

    clearStatusHistory(feedback, button);
  });
}

function renderDashboard(nodes) {
  const filteredNodes = getFilteredNodes(nodes);

  renderNodeSummary(nodes);
  renderNodeDiagram(filteredNodes, nodes.length);
  populateNodeSelectors(nodes);
}

async function loadNodes() {
  const response = await window.apiFetch("/nodes", {
    method: "GET",
    redirectOnUnauthorized: true,
  });

  const nodes = Array.isArray(response) ? response : response.data || [];
  allNodes = nodes;

  renderDashboard(allNodes);
  await loadStatusHistory();

  return allNodes;
}

function bindStatusFilter() {
  const filter = document.getElementById("status-filter");

  if (!filter) {
    return;
  }

  filter.addEventListener("change", () => {
    currentStatusFilter = filter.value;
    renderDashboard(allNodes);
  });
}

function pickRandomNode(nodes) {
  return nodes[Math.floor(Math.random() * nodes.length)];
}

function setSimulationButtonsDisabled(isDisabled) {
  document
    .querySelectorAll("[data-simulation-button]")
    .forEach((button) => {
      button.disabled = isDisabled;
    });
}

async function updateNodeStatus(nodeId, status) {
  return window.apiFetch(`/nodes/${nodeId}`, {
    method: "PUT",
    body: JSON.stringify({ status }),
    redirectOnUnauthorized: true,
  });
}

async function simulateSingleNodeStatus({
  feedback,
  button,
  targetStatus,
  loadingText,
  emptyMessage,
  completeMessage,
  candidateFilter,
  confirmMessage,
}) {
  const actionFeedback = getActionFeedback(button);

  if (feedback) {
    feedback.innerHTML = "";
  }

  clearActionFeedback(button);

  if (!allNodes.length) {
    showAlert(actionFeedback, "warning", "Tambahkan node terlebih dahulu.");
    return;
  }

  const candidates = allNodes.filter((node) =>
    candidateFilter ? candidateFilter(node) : node.status !== targetStatus,
  );

  if (!candidates.length) {
    showAlert(actionFeedback, "info", emptyMessage);
    return;
  }

  if (confirmMessage && !window.confirm(confirmMessage)) {
    return;
  }

  const selectedNode = pickRandomNode(candidates);

  setSimulationButtonsDisabled(true);
  setDashboardButtonLoading(button, true, loadingText);

  try {
    await updateNodeStatus(selectedNode.id, targetStatus);
    await loadNodes();

    showAlert(
      actionFeedback,
      "success",
      completeMessage(selectedNode.name),
    );
  } catch (error) {
    if (error.status !== 401) {
      showAlert(actionFeedback, "danger", error.message);
    }
  } finally {
    setDashboardButtonLoading(button, false);
    setSimulationButtonsDisabled(false);
  }
}

async function resetAllNodesToNormal(feedback, button) {
  const actionFeedback = getActionFeedback(button);

  if (feedback) {
    feedback.innerHTML = "";
  }

  clearActionFeedback(button);

  if (!allNodes.length) {
    showAlert(actionFeedback, "warning", "Tambahkan node terlebih dahulu.");
    return;
  }

  const nodesToReset = allNodes.filter((node) => node.status !== "normal");

  if (!nodesToReset.length) {
    showAlert(
      actionFeedback,
      "info",
      "Semua node sudah berada pada status normal.",
    );
    return;
  }

  const confirmed = window.confirm(
    `Reset ${nodesToReset.length} node ke status normal? Semua status warning, compromised, dan offline akan diganti menjadi normal.`,
  );

  if (!confirmed) {
    return;
  }

  setSimulationButtonsDisabled(true);
  setDashboardButtonLoading(button, true, "Mereset...");

  try {
    await Promise.all(
      nodesToReset.map((node) => updateNodeStatus(node.id, "normal")),
    );
    await loadNodes();

    showAlert(
      actionFeedback,
      "success",
      `${nodesToReset.length} node berhasil dikembalikan ke status normal.`,
    );
  } catch (error) {
    if (error.status !== 401) {
      showAlert(actionFeedback, "danger", error.message);
    }
  } finally {
    setDashboardButtonLoading(button, false);
    setSimulationButtonsDisabled(false);
  }
}

function bindIncidentSimulation(feedback) {
  const warningButton = document.getElementById("simulate-warning-button");
  const compromisedButton = document.getElementById(
    "simulate-compromised-button",
  );
  const resetButton = document.getElementById("reset-simulation-button");

  if (warningButton) {
    warningButton.addEventListener("click", () => {
      simulateSingleNodeStatus({
        feedback,
        button: warningButton,
        targetStatus: "warning",
        loadingText: "Mensimulasikan...",
        emptyMessage: "Tidak ada node normal untuk skenario warning.",
        completeMessage: (nodeName) =>
          `Gangguan berhasil disimulasikan pada ${nodeName}.`,
        candidateFilter: (node) => node.status === "normal",
        confirmMessage:
          "Jalankan simulasi gangguan? Satu node normal akan dipilih secara acak dan statusnya berubah menjadi warning.",
      });
    });
  }

  if (compromisedButton) {
    compromisedButton.addEventListener("click", () => {
      simulateSingleNodeStatus({
        feedback,
        button: compromisedButton,
        targetStatus: "compromised",
        loadingText: "Mensimulasikan...",
        emptyMessage: "Semua node sudah berada pada status compromised.",
        completeMessage: (nodeName) =>
          `Indikasi kompromi berhasil disimulasikan pada ${nodeName}.`,
        confirmMessage:
          "Jalankan simulasi compromised? Satu node akan dipilih secara acak dan statusnya berubah menjadi compromised.",
      });
    });
  }

  if (resetButton) {
    resetButton.addEventListener("click", () => {
      resetAllNodesToNormal(feedback, resetButton);
    });
  }
}

function bindAddNodeForm(feedback) {
  const form = document.getElementById("add-node-form");

  if (!form) {
    console.error("Form tambah node tidak ditemukan");
    return;
  }

  bindDashboardInlineValidation(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    const button = form.querySelector('button[type="submit"]');

    if (button.disabled) {
      return;
    }

    if (feedback) {
      feedback.innerHTML = "";
    }

    clearActionFeedback(form);

    if (!validateAddNodeForm(form)) {
      return;
    }

    const formData = new FormData(form);

    const payload = {
      name: String(formData.get("name")).trim(),
      ip_address: String(formData.get("ip_address")).trim(),
      status: formData.get("status") || "normal",
    };

    setDashboardButtonLoading(button, true, "Menambahkan...");

    try {
      await window.apiFetch("/nodes", {
        method: "POST",
        body: JSON.stringify(payload),
        redirectOnUnauthorized: true,
      });

      form.reset();
      await loadNodes();

      showActionMessage(form, "success", "Node created successfully.");
    } catch (error) {
      if (error.status !== 401) {
        showActionMessage(form, "danger", error.message);
      }
    } finally {
      setDashboardButtonLoading(button, false);
    }
  });
}

function bindUpdateNodeForm(feedback) {
  const form = document.getElementById("update-node-form");

  if (!form) {
    return;
  }

  bindDashboardInlineValidation(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    const button = form.querySelector('button[type="submit"]');

    if (button.disabled) {
      return;
    }

    if (feedback) {
      feedback.innerHTML = "";
    }

    clearActionFeedback(form);

    const formData = new FormData(form);
    const nodeId = formData.get("node_id");
    const status = formData.get("status");

    if (
      !validateNodeSelection(
        form,
        "node_id",
        "Pilih node yang ingin diperbarui.",
      )
    ) {
      return;
    }

    setDashboardButtonLoading(button, true, "Memperbarui...");

    try {
      await window.apiFetch(`/nodes/${nodeId}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
        redirectOnUnauthorized: true,
      });

      await loadNodes();
      form.reset();

      showActionMessage(form, "success", "Status node berhasil diperbarui.");
    } catch (error) {
      if (error.status !== 401) {
        showActionMessage(form, "danger", error.message);
      }
    } finally {
      setDashboardButtonLoading(button, false);
    }
  });
}

function bindDeleteNodeForm(feedback) {
  const form = document.getElementById("delete-node-form");

  if (!form) {
    return;
  }

  bindDashboardInlineValidation(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    const button = form.querySelector('button[type="submit"]');

    if (button.disabled) {
      return;
    }

    if (feedback) {
      feedback.innerHTML = "";
    }

    clearActionFeedback(form);

    const formData = new FormData(form);
    const nodeId = formData.get("node_id");

    if (
      !validateNodeSelection(form, "node_id", "Pilih node yang ingin dihapus.")
    ) {
      return;
    }

    const selectedNodeLabel =
      form.elements.node_id.selectedOptions[0]?.textContent?.trim() || "node";
    const confirmed = window.confirm(
      `Are you sure you want to delete ${selectedNodeLabel}? This action cannot be undone.`,
    );

    if (!confirmed) {
      return;
    }

    setDashboardButtonLoading(button, true, "Menghapus...");

    try {
      await window.apiFetch(`/nodes/${nodeId}`, {
        method: "DELETE",
        redirectOnUnauthorized: true,
      });

      form.reset();
      await loadNodes();

      showActionMessage(form, "success", "Node berhasil dihapus.");
    } catch (error) {
      if (error.status !== 401) {
        showActionMessage(form, "danger", error.message);
      }
    } finally {
      setDashboardButtonLoading(button, false);
    }
  });
}

function bindReloadButton(feedback) {
  const button = document.getElementById("reload-nodes-button");

  if (!button) {
    return;
  }

  button.addEventListener("click", async () => {
    if (button.disabled) {
      return;
    }

    if (feedback) {
      feedback.innerHTML = "";
    }

    setDashboardButtonLoading(button, true, "Memuat ulang...");

    try {
      await loadNodes();
      showAlert(feedback, "success", "Node berhasil dimuat ulang.");
    } catch (error) {
      if (error.status !== 401) {
        showAlert(feedback, "danger", error.message);
      }
    } finally {
      setDashboardButtonLoading(button, false);
    }
  });
}

function bindRefreshObserver(feedback) {
  const refreshButton = document.getElementById("refresh-button");
  const tokenBox = document.getElementById("dashboard-token");

  if (!refreshButton) {
    return;
  }

  refreshButton.addEventListener("click", () => {
    window.setTimeout(async () => {
      if (tokenBox) {
        tokenBox.textContent = localStorage.getItem("token") || "";
      }

      try {
        await loadNodes();
      } catch (error) {
        if (error.status !== 401) {
          showAlert(feedback, "danger", error.message);
        }
      }
    }, 50);
  });
}

async function initializeNodesDashboard() {
  const dashboard = document.getElementById("dashboard");

  if (!dashboard) {
    return;
  }

  const token = localStorage.getItem("token");

  if (!token) {
    window.location.href = getPagePath("login.html");
    return;
  }

  const feedback = document.getElementById("dashboard-feedback");

  bindAddNodeForm(feedback);
  bindUpdateNodeForm(feedback);
  bindDeleteNodeForm(feedback);
  bindReloadButton(feedback);
  bindRefreshObserver(feedback);
  bindStatusFilter();
  bindIncidentSimulation(feedback);
  bindClearStatusHistory(feedback);

  try {
    await loadNodes();
  } catch (error) {
    if (error.status !== 401) {
      showAlert(feedback, "danger", error.message);
    }
  }
}

window.addEventListener("load", initializeNodesDashboard);

