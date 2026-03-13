function resolvePagePath(pageName) {
  return window.location.pathname.includes("/pages/")
    ? `./${pageName}`
    : `pages/${pageName}`;
}

function apiFetch(url, options = {}) {
  const token = localStorage.getItem("token");
  const {
    redirectOnUnauthorized = false,
    headers: customHeaders = {},
    ...fetchOptions
  } = options;

  return fetch(`http://localhost:3000/api${url}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...customHeaders,
    },
    ...fetchOptions,
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const error = new Error(data.message || "Permintaan gagal.");
      error.status = res.status;
      error.data = data;

      if (redirectOnUnauthorized && res.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("userEmail");
        window.location.href = resolvePagePath("login.html");
      }

      throw error;
    }

    return data;
  });
}

window.apiFetch = apiFetch;
window.resolvePagePath = resolvePagePath;

function showAlert(target, type, message) {
  target.innerHTML = `<div class="alert alert-${type} mb-0" role="alert">${message}</div>`;
}

function bindRegisterForm() {
  const form = document.getElementById("register-form");
  const feedback = document.getElementById("register-feedback");

  if (!form || !feedback) {
    return;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const payload = {
      email: formData.get("email"),
      password: formData.get("password"),
    };

    submitButton.disabled = true;
    submitButton.textContent = "Membuat akun...";

    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      showAlert(
        feedback,
        "success",
        "Pendaftaran berhasil. Mengalihkan ke halaman masuk...",
      );
      form.reset();

      window.location.href = resolvePagePath("login.html");
    } catch (error) {
      showAlert(feedback, "danger", error.message);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Daftar";
    }
  });
}

function bindLoginForm() {
  const form = document.getElementById("login-form");
  const feedback = document.getElementById("login-feedback");

  if (!form || !feedback) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.innerHTML = "";

    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const payload = {
      email: formData.get("email"),
      password: formData.get("password"),
    };

    submitButton.disabled = true;
    submitButton.textContent = "Sedang masuk...";

    try {
      const result = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      localStorage.setItem("token", result.token);
      localStorage.setItem("userEmail", result.user?.email || payload.email);

      window.location.href = resolvePagePath("dashboard.html");
    } catch (error) {
      showAlert(feedback, "danger", error.message);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Masuk";
    }
  });
}

async function initializeDashboardAuth() {
  const dashboard = document.getElementById("dashboard");

  if (!dashboard) {
    return;
  }

  const token = localStorage.getItem("token");
  const userEmail = document.getElementById("dashboard-user");
  const tokenBox = document.getElementById("dashboard-token");
  const logoutButton = document.getElementById("logout-button");
  const refreshButton = document.getElementById("refresh-button");
  const feedback = document.getElementById("dashboard-feedback");

  if (!token) {
    window.location.href = resolvePagePath("login.html");
    return;
  }

  if (tokenBox) {
    tokenBox.textContent = token;
  }

  if (userEmail) {
    userEmail.textContent = localStorage.getItem("userEmail") || "Memuat...";
  }

  try {
    const result = await apiFetch("/auth/me", {
      method: "GET",
      redirectOnUnauthorized: true,
    });

    if (userEmail) {
      userEmail.textContent = result.user?.email || "Pengguna terautentikasi";
    }

    if (result.user?.email) {
      localStorage.setItem("userEmail", result.user.email);
    }
  } catch (error) {
    if (error.status !== 401 && feedback) {
      showAlert(feedback, "danger", error.message);
    }
  }

  if (refreshButton) {
    refreshButton.addEventListener("click", async () => {
      if (feedback) {
        feedback.innerHTML = "";
      }

      try {
        const result = await apiFetch("/auth/refresh", {
          method: "POST",
          body: JSON.stringify({}),
          redirectOnUnauthorized: true,
        });

        localStorage.setItem("token", result.token);

        if (tokenBox) {
          tokenBox.textContent = result.token;
        }

        if (feedback) {
          showAlert(feedback, "success", "Token JWT berhasil diperbarui.");
        }
      } catch (error) {
        if (feedback && error.status !== 401) {
          showAlert(feedback, "danger", error.message);
        }
      }
    });
  }

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      if (feedback) {
        feedback.innerHTML = "";
      }

      try {
        await apiFetch("/auth/logout", {
          method: "POST",
          body: JSON.stringify({}),
          redirectOnUnauthorized: true,
        });
      } catch (error) {
        if (feedback && error.status !== 401) {
          showAlert(feedback, "warning", error.message);
        }
      } finally {
        localStorage.removeItem("token");
        localStorage.removeItem("userEmail");
        window.location.href = resolvePagePath("login.html");
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  bindRegisterForm();
  bindLoginForm();
  initializeDashboardAuth();
});


