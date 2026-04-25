function resolvePagePath(pageName) {
  return window.location.pathname.includes("/pages/")
    ? `./${pageName}`
    : `pages/${pageName}`;
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ipAddressRegex =
  /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)){3}$/;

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

function getReadableApiError({ status, message, url }) {
  if (status === 0) {
    return "Failed to connect to server. Check whether the API is running.";
  }

  if (status === 401 && url.includes("/auth/login")) {
    return "Invalid credentials. Check your email and password.";
  }

  if (status === 401) {
    return "Your session is no longer valid. Please log in again.";
  }

  if (status === 409) {
    return "This email is already registered.";
  }

  if (status === 400) {
    if (message === "Invalid ip_address format.") {
      return "IP address must be in format 192.168.1.1.";
    }

    if (message === "name and ip_address are required.") {
      return "Node name and IP address are required.";
    }

    return message || "Please check the highlighted fields and try again.";
  }

  if (status >= 500) {
    return "Server error. Please try again in a moment.";
  }

  return message || "Request failed. Please try again.";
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
      const error = new Error(
        getReadableApiError({
          status: res.status,
          message: data.message,
          url,
        }),
      );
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
  }).catch((error) => {
    if (error.status) {
      throw error;
    }

    const networkError = new Error(
      getReadableApiError({ status: 0, message: error.message, url }),
    );
    networkError.status = 0;
    throw networkError;
  });
}

window.apiFetch = apiFetch;
window.resolvePagePath = resolvePagePath;

function showAlert(target, type, message) {
  if (!target) {
    return;
  }

  const role = type === "danger" || type === "warning" ? "alert" : "status";

  target.innerHTML = `
    <div class="inline-feedback inline-feedback-${type}" role="${role}">
      ${escapeHtml(message)}
    </div>
  `;
}

function setButtonLoading(button, isLoading, loadingText) {
  if (!button) {
    return;
  }

  if (!button.dataset.originalText) {
    button.dataset.originalText = button.textContent.trim();
  }

  if (!button.dataset.originalHtml) {
    button.dataset.originalHtml = button.innerHTML;
  }

  if (!button.dataset.originalAriaLabel && button.hasAttribute("aria-label")) {
    button.dataset.originalAriaLabel = button.getAttribute("aria-label");
  }

  button.disabled = isLoading;

  if (isLoading) {
    if (button.classList.contains("icon-button")) {
      button.setAttribute("aria-label", loadingText || button.dataset.originalText);
      button.innerHTML = `<span class="button-spinner" aria-hidden="true"></span>`;
      return;
    }

    button.innerHTML = `
      <span class="button-spinner" aria-hidden="true"></span>
      <span>${escapeHtml(loadingText || "Processing...")}</span>
    `;
    return;
  }

  button.innerHTML = button.dataset.originalHtml;

  if (button.dataset.originalAriaLabel) {
    button.setAttribute("aria-label", button.dataset.originalAriaLabel);
  }
}

function getFieldErrorElement(field) {
  const fieldId = field.id || field.name;
  const errorId = `${fieldId}-error`;
  let errorElement = document.getElementById(errorId);

  if (!errorElement) {
    errorElement = document.createElement("div");
    errorElement.id = errorId;
    errorElement.className = "field-error";
    errorElement.setAttribute("aria-live", "polite");
    field.insertAdjacentElement("afterend", errorElement);
  }

  field.setAttribute("aria-describedby", errorId);

  return errorElement;
}

function setFieldError(field, message) {
  const errorElement = getFieldErrorElement(field);

  field.classList.add("is-invalid");
  field.setAttribute("aria-invalid", "true");
  errorElement.textContent = message;
}

function clearFieldError(field) {
  const fieldId = field.id || field.name;
  const errorElement = document.getElementById(`${fieldId}-error`);

  field.classList.remove("is-invalid");
  field.removeAttribute("aria-invalid");

  if (errorElement) {
    errorElement.textContent = "";
  }
}

function clearFormErrors(form) {
  form
    .querySelectorAll("input, select, textarea")
    .forEach((field) => clearFieldError(field));
}

function getFieldLabel(field) {
  const label = field.id
    ? document.querySelector(`label[for="${field.id}"]`)
    : null;

  return label?.textContent?.trim() || "Field";
}

function getNativeValidationMessage(field) {
  const label = getFieldLabel(field);

  if (field.validity.valueMissing) {
    return `${label} wajib diisi.`;
  }

  if (field.validity.typeMismatch && field.type === "email") {
    return "Format email tidak valid.";
  }

  if (field.validity.tooShort) {
    return `${label} minimal ${field.minLength} karakter.`;
  }

  if (field.validity.patternMismatch) {
    return `${label} tidak valid.`;
  }

  return field.validationMessage || `${label} tidak valid.`;
}

function bindInlineValidation(form) {
  form.addEventListener(
    "invalid",
    (event) => {
      event.preventDefault();
      setFieldError(event.target, getNativeValidationMessage(event.target));
    },
    true,
  );

  form.querySelectorAll("input, select, textarea").forEach((field) => {
    const clearError = () => clearFieldError(field);
    field.addEventListener("input", clearError);
    field.addEventListener("change", clearError);
  });
}

function validateEmailPasswordForm(form) {
  const emailField = form.elements.email;
  const passwordField = form.elements.password;
  let isValid = true;

  clearFormErrors(form);

  const email = String(emailField.value || "").trim();
  const password = String(passwordField.value || "");

  if (!email) {
    setFieldError(emailField, "Email wajib diisi.");
    isValid = false;
  } else if (!emailRegex.test(email)) {
    setFieldError(emailField, "Format email tidak valid. Contoh: analyst@nim.local.");
    isValid = false;
  }

  if (!password) {
    setFieldError(passwordField, "Kata sandi wajib diisi.");
    isValid = false;
  } else if (password.length < 6) {
    setFieldError(passwordField, "Kata sandi minimal 6 karakter.");
    isValid = false;
  }

  return isValid;
}

window.showAlert = showAlert;
window.uiFeedback = {
  bindInlineValidation,
  clearFieldError,
  clearFormErrors,
  ipAddressRegex,
  setButtonLoading,
  setFieldError,
};

function bindTokenModal(tokenBox) {
  const modal = document.getElementById("token-modal");
  const openButton = document.getElementById("token-modal-button");

  if (!modal || !openButton || !tokenBox) {
    return;
  }

  const panel = modal.querySelector(".token-modal-panel");
  const closeTargets = modal.querySelectorAll("[data-token-modal-close]");

  function openModal() {
    tokenBox.textContent = localStorage.getItem("token") || "";
    modal.hidden = false;
    document.body.classList.add("modal-open");
    panel?.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    openButton.focus();
  }

  openButton.addEventListener("click", openModal);

  closeTargets.forEach((target) => {
    target.addEventListener("click", closeModal);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) {
      closeModal();
    }
  });
}

function bindRegisterForm() {
  const form = document.getElementById("register-form");
  const feedback = document.getElementById("register-feedback");

  if (!form || !feedback) {
    return;
  }

  bindInlineValidation(form);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    feedback.innerHTML = "";

    const submitButton = form.querySelector('button[type="submit"]');

    if (submitButton.disabled) {
      return;
    }

    if (!validateEmailPasswordForm(form)) {
      return;
    }

    const formData = new FormData(form);
    const payload = {
      email: String(formData.get("email")).trim(),
      password: formData.get("password"),
    };

    setButtonLoading(submitButton, true, "Membuat akun...");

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
      setButtonLoading(submitButton, false);
    }
  });
}

function bindLoginForm() {
  const form = document.getElementById("login-form");
  const feedback = document.getElementById("login-feedback");

  if (!form || !feedback) {
    return;
  }

  bindInlineValidation(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.innerHTML = "";

    const submitButton = form.querySelector('button[type="submit"]');

    if (submitButton.disabled) {
      return;
    }

    if (!validateEmailPasswordForm(form)) {
      return;
    }

    const formData = new FormData(form);
    const payload = {
      email: String(formData.get("email")).trim(),
      password: formData.get("password"),
    };

    setButtonLoading(submitButton, true, "Sedang masuk...");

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
      setButtonLoading(submitButton, false);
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

  bindTokenModal(tokenBox);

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

      if (refreshButton.disabled) {
        return;
      }

      setButtonLoading(refreshButton, true, "Memperbarui...");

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
      } finally {
        setButtonLoading(refreshButton, false);
      }
    });
  }

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      if (feedback) {
        feedback.innerHTML = "";
      }

      if (logoutButton.disabled) {
        return;
      }

      setButtonLoading(logoutButton, true, "Keluar...");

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


