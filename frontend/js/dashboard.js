function getPagePath(pageName) {
  if (typeof window.resolvePagePath === "function") {
    return window.resolvePagePath(pageName);
  }

  return window.location.pathname.includes("/pages/")
    ? `./${pageName}`
    : `pages/${pageName}`;
}

function renderNodeDiagram(nodes) {
  const diagram = document.getElementById("nodes-diagram");
  const nodeCount = document.getElementById("node-count");

  if (!diagram || !nodeCount) {
    return;
  }

  nodeCount.textContent = String(nodes.length);

  if (!nodes.length) {
    diagram.innerHTML = `
      <div class="network-root-wrapper">
        <div class="network-root">
          <div class="network-node-card node-server">
            <div class="network-node-title">Server</div>
            <div class="network-node-meta">Belum ada node yang terhubung</div>
          </div>
        </div>
      </div>
      <div class="empty-network-state">
        Tambahkan node pertama Anda untuk mulai memantau jaringan.
      </div>
    `;
    return;
  }

  const nodeCards = nodes
    .map(
      (node) => `
        <article class="network-child">
          <div class="network-node-card node-${node.status}">
            <div class="d-flex justify-content-between align-items-start gap-3">
              <div>
                <div class="network-node-title">${node.name}</div>
                <div class="network-node-meta">${node.ip_address}</div>
              </div>
              <span class="status-chip status-${node.status}">${formatStatusLabel(node.status)}</span>
            </div>
          </div>
        </article>
      `,
    )
    .join("");

  diagram.innerHTML = `
    <div class="network-root-wrapper">
      <div class="network-root">
        <div class="network-node-card node-server">
          <div class="network-node-title">Server</div>
          <div class="network-node-meta">${nodes.length} node sedang dipantau</div>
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

function populateNodeSelectors(nodes) {
  const selectors = [
    document.getElementById("update-node-id"),
    document.getElementById("delete-node-id"),
  ];

  const options = nodes
    .map(
      (node) =>
        `<option value="${node.id}">${node.name} (${node.ip_address})</option>`,
    )
    .join("");

  selectors.forEach((selector) => {
    if (!selector) {
      return;
    }

    selector.innerHTML = `<option value="">Pilih node</option>${options}`;
  });
}

async function loadNodes() {
  const response = await window.apiFetch("/nodes", {
    method: "GET",
    redirectOnUnauthorized: true,
  });

  const nodes = Array.isArray(response) ? response : response.data || [];

  renderNodeDiagram(nodes);
  populateNodeSelectors(nodes);

  return nodes;
}

function bindAddNodeForm(feedback) {
  const form = document.getElementById("add-node-form");

  if (!form) {
    console.error("Form tambah node tidak ditemukan");
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    feedback.innerHTML = "";

    const button = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);

    const payload = {
      name: formData.get("name"),
      ip_address: formData.get("ip_address"),
      status: formData.get("status") || "normal",
    };

    button.disabled = true;
    button.textContent = "Menambahkan...";

    try {
      await window.apiFetch("/nodes", {
        method: "POST",
        body: JSON.stringify(payload),
        redirectOnUnauthorized: true,
      });

      form.reset();
      await loadNodes();

      showAlert(feedback, "success", "Node berhasil ditambahkan.");
    } catch (error) {
      if (error.status !== 401) {
        showAlert(feedback, "danger", error.message);
      }
    } finally {
      button.disabled = false;
      button.textContent = "Tambah Node";
    }
  });
}

function bindUpdateNodeForm(feedback) {
  const form = document.getElementById("update-node-form");

  if (!form) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    feedback.innerHTML = "";

    const button = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const nodeId = formData.get("node_id");
    const status = formData.get("status");

    if (!nodeId) {
      showAlert(feedback, "warning", "Pilih node yang ingin diperbarui.");
      return;
    }

    button.disabled = true;
    button.textContent = "Memperbarui...";

    try {
      await window.apiFetch(`/nodes/${nodeId}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
        redirectOnUnauthorized: true,
      });

      await loadNodes();

      showAlert(feedback, "success", "Status node berhasil diperbarui.");
    } catch (error) {
      if (error.status !== 401) {
        showAlert(feedback, "danger", error.message);
      }
    } finally {
      button.disabled = false;
      button.textContent = "Perbarui Status Node";
    }
  });
}

function bindDeleteNodeForm(feedback) {
  const form = document.getElementById("delete-node-form");

  if (!form) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    feedback.innerHTML = "";

    const button = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const nodeId = formData.get("node_id");

    if (!nodeId) {
      showAlert(feedback, "warning", "Pilih node yang ingin dihapus.");
      return;
    }

    button.disabled = true;
    button.textContent = "Menghapus...";

    try {
      await window.apiFetch(`/nodes/${nodeId}`, {
        method: "DELETE",
        redirectOnUnauthorized: true,
      });

      form.reset();
      await loadNodes();

      showAlert(feedback, "success", "Node berhasil dihapus.");
    } catch (error) {
      if (error.status !== 401) {
        showAlert(feedback, "danger", error.message);
      }
    } finally {
      button.disabled = false;
      button.textContent = "Hapus Node";
    }
  });
}

function bindReloadButton(feedback) {
  const button = document.getElementById("reload-nodes-button");

  if (!button) {
    return;
  }

  button.addEventListener("click", async () => {
    feedback.innerHTML = "";
    button.disabled = true;
    button.textContent = "Memuat ulang...";

    try {
      await loadNodes();
      showAlert(feedback, "success", "Node berhasil dimuat ulang.");
    } catch (error) {
      if (error.status !== 401) {
        showAlert(feedback, "danger", error.message);
      }
    } finally {
      button.disabled = false;
      button.textContent = "Muat Ulang Node";
    }
  });
}

function bindRefreshObserver(feedback) {
  const refreshButton = document.getElementById("refresh-button");
  const tokenBox = document.getElementById("dashboard-token");

  if (!refreshButton || !tokenBox) {
    return;
  }

  refreshButton.addEventListener("click", () => {
    window.setTimeout(async () => {
      tokenBox.textContent = localStorage.getItem("token") || "";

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

  try {
    await loadNodes();
  } catch (error) {
    if (error.status !== 401) {
      showAlert(feedback, "danger", error.message);
    }
  }
}

window.addEventListener("load", initializeNodesDashboard);

