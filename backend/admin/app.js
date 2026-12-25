const API_BASE = window.location.protocol.startsWith("http")
  ? `${window.location.origin}/api`
  : "http://127.0.0.1:8000/api";

const TOKEN_KEY = "clinicAdminToken";

const STATUSES = ["new", "contacted", "scheduled", "completed", "cancelled"];

const STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_COLORS = {
  new: "#d3a128",
  contacted: "#2f5fa8",
  scheduled: "#6c4bb6",
  completed: "#177245",
  cancelled: "#98a2b3",
};

const EXPENSE_CATEGORY_LABELS = {
  rent: "Rent",
  utilities: "Utilities",
  salaries: "Salaries",
  supplies: "Clinic supplies",
  equipment: "Equipment",
  maintenance: "Maintenance",
  marketing: "Marketing",
  travel: "Travel",
  professional_fees: "Professional fees",
  insurance: "Insurance",
  taxes: "Taxes",
  other: "Other",
};

const EXPENSE_PAYMENT_LABELS = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

const EXPENSE_CATEGORY_COLORS = {
  rent: "#2f5fa8",
  utilities: "#6c4bb6",
  salaries: "#177245",
  supplies: "#d3a128",
  equipment: "#b3261e",
  maintenance: "#0f766e",
  marketing: "#c2410c",
  travel: "#0369a1",
  professional_fees: "#4f46e5",
  insurance: "#be185d",
  taxes: "#475569",
  other: "#98a2b3",
};

const VIEW_META = {
  overview: {
    eyebrow: "CLINIC OPERATIONS",
    title: "Practice overview",
  },
  requests: {
    eyebrow: "REQUEST QUEUE",
    title: "Consultation requests",
  },
  expenses: {
    eyebrow: "FINANCE",
    title: "Expense tracker",
  },
  reports: {
    eyebrow: "REPORTS",
    title: "Reports & insights",
  },
  profile: {
    eyebrow: "ACCOUNT",
    title: "My account",
  },
};

const DEFAULT_REQUESTS = () => ({
  items: [],
  total: 0,
  limit: 20,
  offset: 0,
  status: "",
  q: "",
  dateFrom: "",
  dateTo: "",
  sort: "created_desc",
});

const DEFAULT_EXPENSES = () => ({
  items: [],
  total: 0,
  totalAmount: 0,
  limit: 20,
  offset: 0,
  q: "",
  category: "",
  paymentMethod: "",
  dateFrom: "",
  dateTo: "",
  sort: "date_desc",
});

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  admin: null,
  view: "overview",
  stats: null,
  overviewAnalytics: null,
  recent: [],
  reportAnalytics: null,
  reportDays: 30,
  requests: DEFAULT_REQUESTS(),
  expenseAnalytics: null,
  expenseDays: 30,
  expenses: DEFAULT_EXPENSES(),
  editingExpenseId: null,
  selected: null,
  pendingStatus: null,
  receipt: null,
  confirming: false,
  whatsappStatus: {
    enabled: true,
    configured: true,
    reachable: false,
    connected: false,
    status: "checking",
    has_creds: false,
    phone: null,
    name: null,
    qr_data_url: null,
    message: null,
  },
  whatsappPoll: null,
  loadingCount: 0,
};

const el = (id) => document.getElementById(id);
const numberFormat = new Intl.NumberFormat();

const currencyFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function fmt(value) {
  return numberFormat.format(Number(value) || 0);
}

function fmtMoney(value) {
  return currencyFormat.format(Number(value) || 0);
}

function fmtCompactMoney(value) {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 10000000) {
    return `₹${(amount / 10000000).toFixed(1).replace(/\.0$/, "")}Cr`;
  }
  if (Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  }
  if (Math.abs(amount) >= 1000) {
    return `₹${(amount / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `₹${Math.round(amount)}`;
}

function clinicTodayString() {
  if (state.expenseAnalytics?.period_end) return state.expenseAnalytics.period_end;
  return new Date().toLocaleDateString("en-CA");
}

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function setText(id, value) {
  const node = el(id);
  if (node) node.textContent = value;
}

function initials(name) {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "P";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function parseApiDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const text = String(value);
  const normalized = /Z$|[+-]\d{2}:\d{2}$/.test(text) ? text : `${text}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(value) {
  const date = parseApiDate(value);
  if (!date) return "—";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(value) {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
  }
  return formatDateTime(value);
}

function formatShortDay(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return "";
  const [year, month, day] = String(value).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function relativeTime(value) {
  const date = parseApiDate(value);
  if (!date) return "—";
  const diff = Date.now() - date.getTime();
  if (diff < 0) return "Just now";
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDateTime(value);
}

function phoneDigits(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

function whatsappDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function formattedWhatsApp(value) {
  const digits = whatsappDigits(value);
  return digits ? `+${digits}` : "—";
}

function statusArrayFromStats(stats) {
  return STATUSES.map((status) => ({ status, count: Number(stats[status]) || 0 }));
}

function setBusy(delta) {
  state.loadingCount = Math.max(0, state.loadingCount + delta);
  const bar = el("progress-bar");
  if (bar) bar.classList.toggle("active", state.loadingCount > 0);
}

function authHeaders(extra = {}) {
  const headers = new Headers(extra);
  if (state.token) headers.set("Authorization", `Bearer ${state.token}`);
  return headers;
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function api(path, options = {}) {
  const headers = authHeaders(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  setBusy(1);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (response.status === 401) {
      signOut(false);
      throw new Error("Your session expired. Please sign in again.");
    }

    if (!response.ok) {
      const data = await safeJson(response);
      let detail = "The request could not be completed.";
      if (typeof data?.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data?.detail)) {
        detail = data.detail.map((item) => item.msg || "Invalid value").join(", ");
      }
      throw new Error(detail);
    }

    if (response.status === 204) return null;
    return response.json();
  } finally {
    setBusy(-1);
  }
}

function toast(message, isError = false) {
  const node = el("toast");
  if (!node) return;
  node.textContent = message;
  node.classList.toggle("error", isError);
  node.hidden = false;
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => {
    node.hidden = true;
  }, 3800);
}

function handleError(error) {
  toast(error?.message || "Something went wrong. Please try again.", true);
}

/* ------------------------------------------------------------------ */
/* Session and profile                                                */
/* ------------------------------------------------------------------ */

function showLogin() {
  el("login-view").hidden = false;
  el("app").hidden = true;
  el("boot-screen").hidden = true;
  window.setTimeout(() => el("login-email")?.focus(), 60);
}

function showBoot() {
  el("login-view").hidden = true;
  el("app").hidden = true;
  el("boot-screen").hidden = false;
}

function renderProfile() {
  const admin = state.admin;
  if (!admin) return;
  const name = admin.full_name || "Clinic Admin";
  const avatarText = initials(admin.full_name || admin.email || "CA");

  setText("sidebar-admin-name", name);
  setText("sidebar-admin-email", admin.email);
  setText("sidebar-avatar", avatarText);
  setText("topbar-avatar", avatarText);
  el("topbar-avatar").title = `${name} · ${admin.email}`;
  if (el("profile-full-name")) el("profile-full-name").value = admin.full_name || "";
  if (el("profile-email")) el("profile-email").value = admin.email || "";
  if (el("profile-status")) {
    const active = Boolean(admin.is_active);
    el("profile-status").textContent = active ? "Active" : "Inactive";
    el("profile-status").className = `account-status ${active ? "active" : "inactive"}`;
  }
}

async function loadAdminProfile() {
  state.admin = await api("/auth/me");
  renderProfile();
  syncProfileInputs();
}

async function enterApp() {
  await loadAdminProfile();

  el("login-view").hidden = true;
  el("boot-screen").hidden = true;
  el("app").hidden = false;

  switchView("overview", { skipLoad: true });
  loadWhatsAppStatus({ silent: true }).catch(() => {});
  await refreshCurrent({ announce: false });
}

function signOut(showMessage = true) {
  state.token = "";
  state.admin = null;
  state.stats = null;
  state.overviewAnalytics = null;
  state.reportAnalytics = null;
  state.recent = [];
  state.requests = DEFAULT_REQUESTS();
  state.reportDays = 30;
  state.expenseAnalytics = null;
  state.expenseDays = 30;
  state.expenses = DEFAULT_EXPENSES();
  state.editingExpenseId = null;
  state.view = "overview";
  state.receipt = null;
  state.confirming = false;
  sessionStorage.removeItem(TOKEN_KEY);
  ["profile-current-password", "profile-new-password", "profile-confirm-password"]
    .forEach((id) => {
      const input = el(id);
      if (input) input.value = "";
    });

  closeExpenseModal();
  closeWhatsAppModal();
  closeDetail();
  closeSidebar();
  showLogin();

  if (showMessage) toast("Signed out.");
}

async function handleLogin(event) {
  event.preventDefault();
  const errorNode = el("login-error");
  const button = el("login-submit");
  errorNode.hidden = true;
  button.disabled = true;
  button.textContent = "Signing in…";

  const body = new URLSearchParams({
    username: el("login-email").value.trim(),
    password: el("login-password").value,
  });

  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!response.ok) {
      const data = await safeJson(response);
      throw new Error(
        typeof data?.detail === "string"
          ? data.detail
          : "Incorrect email or password.",
      );
    }

    const data = await response.json();
    state.token = data.access_token;
    sessionStorage.setItem(TOKEN_KEY, state.token);
    el("login-password").value = "";
    await enterApp();
  } catch (error) {
    errorNode.textContent = error.message || "Unable to sign in.";
    errorNode.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Sign in";
  }
}

/* ------------------------------------------------------------------ */
/* Data loading                                                       */
/* ------------------------------------------------------------------ */

async function loadStats() {
  const stats = await api("/admin/stats");
  state.stats = stats;
  renderStatsDependent();
}

async function loadOverviewData() {
  const [analytics, recent] = await Promise.all([
    api("/admin/analytics?days=14"),
    api("/admin/appointments?limit=6&sort=created_desc"),
  ]);

  state.overviewAnalytics = analytics;
  state.recent = recent.items;

  renderOverviewKpis();
  renderLineChart("overview-line-chart", analytics.daily, "ov");
  renderServiceList("overview-services", analytics.services);
  renderRecent();
}

async function loadRequests() {
  const data = await api(`/admin/appointments?${buildRequestParams().toString()}`);

  if (
    data.items.length === 0 &&
    data.total > 0 &&
    state.requests.offset >= data.total
  ) {
    state.requests.offset = Math.max(
      0,
      Math.floor((data.total - 1) / state.requests.limit) * state.requests.limit,
    );
    return loadRequests();
  }

  state.requests.items = data.items;
  state.requests.total = data.total;
  renderRequests();
}

async function loadReports() {
  const analytics = await api(`/admin/analytics?days=${state.reportDays}`);
  state.reportAnalytics = analytics;
  renderReports();
}

async function loadExpenses() {
  const data = await api(
    `/admin/expenses?${buildExpenseParams().toString()}`,
  );

  if (
    data.items.length === 0 &&
    data.total > 0 &&
    state.expenses.offset >= data.total
  ) {
    state.expenses.offset = Math.max(
      0,
      Math.floor((data.total - 1) / state.expenses.limit) * state.expenses.limit,
    );
    return loadExpenses();
  }

  state.expenses.items = data.items;
  state.expenses.total = data.total;
  state.expenses.totalAmount = data.total_amount;
  renderExpenses();
}

async function loadExpenseAnalytics() {
  const analytics = await api(
    `/admin/expenses/analytics?days=${state.expenseDays}`,
  );
  state.expenseAnalytics = analytics;
  renderExpenseAnalytics();
}

async function loadExpensesView() {
  await Promise.all([loadExpenses(), loadExpenseAnalytics()]);
}

async function refreshCurrent({ announce = true } = {}) {
  const tasks = [loadStats()];

  if (state.view === "overview") tasks.push(loadOverviewData());
  else if (state.view === "requests") tasks.push(loadRequests());
  else if (state.view === "expenses") tasks.push(loadExpensesView());
  else if (state.view === "reports") tasks.push(loadReports());
  else if (state.view === "profile") tasks.push(loadAdminProfile());

  await Promise.all(tasks);
  updateLastUpdated();
  loadWhatsAppStatus({ silent: true }).catch(() => {});
  if (announce) toast("Dashboard refreshed.");
}

async function refreshAfterMutation() {
  const tasks = [loadStats()];

  if (state.view === "overview") tasks.push(loadOverviewData());
  else if (state.view === "requests") tasks.push(loadRequests());
  else if (state.view === "expenses") tasks.push(loadExpensesView());
  else if (state.view === "reports") tasks.push(loadReports());

  await Promise.all(tasks);
  updateLastUpdated();
}

/* ------------------------------------------------------------------ */
/* WhatsApp connection                                                */
/* ------------------------------------------------------------------ */

function renderWhatsAppStatus() {
  const pill = el("whatsapp-status-pill");
  if (!pill) return;

  const wa = state.whatsappStatus || {};
  let label = "Offline";
  let variant = "offline";

  if (wa.status === "checking") {
    label = "Checking…";
  } else if (!wa.enabled) {
    label = "Disabled";
    variant = "disabled";
  } else if (!wa.configured) {
    label = "Setup";
  } else if (wa.connected) {
    label = "Connected";
    variant = "connected";
  } else if (!wa.reachable) {
    label = "Offline";
  } else if (wa.status === "qr") {
    label = "Scan QR";
    variant = "pending";
  } else if (wa.status === "connecting" || wa.status === "reconnecting") {
    label = "Connecting";
    variant = "pending";
  } else {
    label = "Not linked";
    variant = "pending";
  }

  pill.textContent = label;
  pill.className = `quick-status ${variant}`;

  const button = el("whatsapp-connect");
  if (button) {
    button.title = wa.connected
      ? `WhatsApp connected${wa.phone ? ` as ${wa.phone}` : ""}`
      : wa.message || "Open the WhatsApp connection panel";
  }
}

async function loadWhatsAppStatus({ silent = false } = {}) {
  try {
    const status = await api("/admin/whatsapp/status");
    state.whatsappStatus = status || state.whatsappStatus;
    renderWhatsAppStatus();
    renderWhatsAppModal();
    if (state.selected) renderReceiptSection();
    return state.whatsappStatus;
  } catch (error) {
    if (!silent) handleError(error);
    throw error;
  }
}

function stopWhatsAppPolling() {
  if (!state.whatsappPoll) return;
  window.clearInterval(state.whatsappPoll);
  state.whatsappPoll = null;
}

function startWhatsAppPolling() {
  stopWhatsAppPolling();
  state.whatsappPoll = window.setInterval(async () => {
    if (el("wa-modal").hidden) {
      stopWhatsAppPolling();
      return;
    }

    try {
      const status = await loadWhatsAppStatus({ silent: true });
      if (status.connected) {
        stopWhatsAppPolling();
        toast("WhatsApp connected.");
        if (state.selected) renderReceiptSection();
      }
    } catch {
      // The modal already shows the offline state.
    }
  }, 2200);
}

function renderWhatsAppModal() {
  const modal = el("wa-modal");
  if (!modal || modal.hidden) return;

  const wa = state.whatsappStatus || {};
  const statusNode = el("wa-modal-status");
  const qrWrap = el("wa-qr-wrap");
  const qrImage = el("wa-qr-image");
  const steps = el("wa-steps");
  const help = el("wa-modal-help");
  const pairButton = el("wa-pair-start");
  const doneButton = el("wa-modal-done");

  statusNode.classList.remove("error");
  qrWrap.hidden = true;
  steps.hidden = true;
  help.textContent = "";
  pairButton.hidden = false;
  pairButton.disabled = false;
  pairButton.textContent = "Show QR code";
  doneButton.hidden = true;
  qrImage.removeAttribute("src");

  if (!wa.enabled) {
    statusNode.textContent = "WhatsApp receipts are disabled on the server.";
    statusNode.classList.add("error");
    pairButton.hidden = true;
    help.textContent =
      "Set WHATSAPP_ENABLED=true in backend/.env, then restart the API.";
    return;
  }

  if (!wa.configured) {
    statusNode.textContent = "The backend is missing the worker token.";
    statusNode.classList.add("error");
    pairButton.hidden = true;
    help.textContent =
      "Set WHATSAPP_WORKER_TOKEN in backend/.env, then restart the API and worker.";
    return;
  }

  if (wa.status === "checking") {
    statusNode.textContent = "Checking the WhatsApp connection…";
    pairButton.hidden = true;
    return;
  }

  if (!wa.reachable) {
    const tokenIssue = (wa.message || "").toLowerCase().includes("token");
    statusNode.textContent = tokenIssue
      ? "The WhatsApp worker rejected the configured token."
      : "The WhatsApp worker is offline.";
    statusNode.classList.add("error");
    pairButton.textContent = "Retry connection";
    help.textContent = tokenIssue
      ? "Make sure WHATSAPP_WORKER_TOKEN matches in backend/.env, then restart the API and worker."
      : "Start the worker in a terminal: cd backend/whatsapp-worker, then npm start. Keep it running while the dashboard is in use.";
    return;
  }

  if (wa.connected) {
    statusNode.textContent = wa.phone
      ? `Connected as ${wa.phone}. Receipts are ready to send.`
      : "WhatsApp is connected. Receipts are ready to send.";
    pairButton.hidden = true;
    doneButton.hidden = false;
    help.textContent = wa.name
      ? `Linked account: ${wa.name}`
      : "You can close this panel and confirm bookings from request details.";
    return;
  }

  if (wa.status === "qr" && wa.qr_data_url) {
    statusNode.textContent =
      "Scan this QR code from WhatsApp on the clinic phone.";
    qrImage.src = wa.qr_data_url;
    qrWrap.hidden = false;
    steps.hidden = false;
    pairButton.hidden = true;
    help.textContent =
      "The QR code refreshes automatically if it expires. Keep the worker running after pairing.";
    return;
  }

  if (wa.status === "connecting" || wa.status === "reconnecting" || wa.status === "qr") {
    statusNode.textContent = "Preparing a secure WhatsApp connection…";
    pairButton.hidden = true;
    help.textContent =
      "This usually takes a few seconds. The QR code will appear here.";
    return;
  }

  if (wa.status === "logged_out") {
    statusNode.textContent = "The linked WhatsApp session was logged out.";
    statusNode.classList.add("error");
    pairButton.textContent = "Generate new QR";
    help.textContent =
      "Generate a new QR code and scan it with WhatsApp on the clinic phone.";
    return;
  }

  statusNode.textContent =
    wa.message || "No WhatsApp account is linked to this clinic yet.";
  pairButton.textContent = wa.has_creds ? "Reconnect" : "Show QR code";
  help.textContent =
    "Keep the clinic phone nearby. You only need to link it once; the saved session is reused after that.";
}

async function startWhatsAppConnection() {
  const status = await api("/admin/whatsapp/pair", { method: "POST" });
  state.whatsappStatus = status;
  renderWhatsAppStatus();
  renderWhatsAppModal();
  return status;
}

async function openWhatsAppModal() {
  const modal = el("wa-modal");
  if (!modal) return;

  el("wa-modal-backdrop").hidden = false;
  modal.hidden = false;
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  renderWhatsAppModal();
  startWhatsAppPolling();

  try {
    const status = await loadWhatsAppStatus({ silent: true });
    if (
      status.reachable &&
      !status.connected &&
      !["qr", "connecting", "reconnecting"].includes(status.status)
    ) {
      await startWhatsAppConnection();
    }
  } catch (error) {
    toast(error.message, true);
  }

  renderWhatsAppModal();
}

function closeWhatsAppModal() {
  stopWhatsAppPolling();
  const modal = el("wa-modal");
  if (modal) {
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }
  const backdrop = el("wa-modal-backdrop");
  if (backdrop) backdrop.hidden = true;
  document.body.classList.remove("modal-open");
}

async function handleWhatsAppPairClick() {
  const button = el("wa-pair-start");
  button.disabled = true;
  button.textContent = "Starting…";

  try {
    const status = await loadWhatsAppStatus({ silent: true });
    if (!status.reachable) {
      throw new Error(status.message || "The WhatsApp worker is offline.");
    }
    if (!status.connected) {
      await startWhatsAppConnection();
    }
  } catch (error) {
    toast(error.message, true);
    try {
      await loadWhatsAppStatus({ silent: true });
    } catch {
      // Keep the last known status.
    }
  } finally {
    button.disabled = false;
    renderWhatsAppModal();
  }
}

function updateLastUpdated() {
  el("last-updated").textContent = `Updated ${new Date().toLocaleTimeString(
    undefined,
    { hour: "2-digit", minute: "2-digit" },
  )}`;
}

/* ------------------------------------------------------------------ */
/* Overview rendering                                                 */
/* ------------------------------------------------------------------ */

function renderStatsDependent() {
  const stats = state.stats;
  if (!stats) return;

  const newBadge = el("nav-new-badge");
  newBadge.textContent = stats.new > 99 ? "99+" : String(stats.new);
  newBadge.hidden = stats.new === 0;

  const dot = el("notification-dot");
  dot.textContent = stats.new > 9 ? "9+" : String(stats.new);
  dot.hidden = stats.new === 0;

  setText("tab-count-all", fmt(stats.total));
  STATUSES.forEach((status) => {
    setText(`tab-count-${status}`, fmt(stats[status] || 0));
  });

  renderStatusTabs();
  renderOverviewKpis();
  renderDonut("overview-donut", statusArrayFromStats(stats), stats.total);
}

function renderOverviewKpis() {
  const stats = state.stats;
  if (!stats) return;

  const analytics = state.overviewAnalytics;
  const last7 =
    analytics && analytics.daily.length >= 7
      ? analytics.daily
          .slice(-7)
          .reduce((sum, day) => sum + (Number(day.total) || 0), 0)
      : stats.created_last_7_days;
  const prev7 =
    analytics && analytics.daily.length >= 14
      ? analytics.daily
          .slice(-14, -7)
          .reduce((sum, day) => sum + (Number(day.total) || 0), 0)
      : null;

  setText("kpi-total", fmt(stats.total));
  setText(
    "kpi-total-sub",
    analytics
      ? `${fmt(analytics.totals.today)} received today`
      : "All time",
  );
  setText("kpi-pending", fmt(stats.new + stats.contacted));
  setText(
    "kpi-pending-sub",
    `${fmt(stats.new)} new · ${fmt(stats.contacted)} contacted`,
  );
  setText("kpi-scheduled", fmt(stats.scheduled));
  setText(
    "kpi-scheduled-sub",
    stats.scheduled === 1 ? "Confirmed visit" : "Confirmed visits",
  );
  setText("kpi-completed", fmt(stats.completed));
  setText("kpi-completed-sub", "Closed successfully");
  setText("kpi-week", fmt(last7));

  const trend = el("kpi-week-trend");
  if (prev7 === null) {
    trend.textContent = "No prior-week data";
    trend.className = "kpi-sub trend flat";
  } else if (prev7 === 0) {
    trend.textContent = last7 > 0 ? "New activity this week" : "No activity this week";
    trend.className = `kpi-sub trend ${last7 > 0 ? "up" : "flat"}`;
  } else {
    const change = ((last7 - prev7) / prev7) * 100;
    trend.textContent = `${change >= 0 ? "+" : ""}${change.toFixed(1)}% vs prior week`;
    trend.className = `kpi-sub trend ${change > 0 ? "up" : change < 0 ? "down" : "flat"}`;
  }
}

function renderRecent() {
  const body = el("recent-body");
  if (!body) return;

  if (!state.recent.length) {
    body.innerHTML = `<tr><td colspan="5"><div class="empty-inline">No consultation requests yet.</div></td></tr>`;
    return;
  }

  body.innerHTML = state.recent
    .map((item) => {
      const service = item.service_title || item.service_slug;
      return `
        <tr data-id="${item.id}" tabindex="0" aria-label="Open request ${item.id}">
          <td>
            <div class="patient-cell">
              <span class="avatar small">${esc(initials(item.name))}</span>
              <div>
                <strong>${esc(item.name)}</strong>
                <span class="sub">#${item.id}</span>
              </div>
            </div>
          </td>
          <td>
            <span class="service-chip" title="${esc(service)}">${esc(service)}</span>
          </td>
          <td><span class="badge ${esc(item.status)}">${esc(STATUS_LABELS[item.status] || item.status)}</span></td>
          <td class="time-cell" title="${esc(formatDateTime(item.created_at))}">${esc(relativeTime(item.created_at))}</td>
          <td><span class="row-action">View →</span></td>
        </tr>`;
    })
    .join("");
}

/* ------------------------------------------------------------------ */
/* Requests rendering                                                 */
/* ------------------------------------------------------------------ */

function buildRequestParams({ includePaging = true } = {}) {
  const current = state.requests;
  const params = new URLSearchParams();

  if (current.status) params.set("status", current.status);
  if (current.q) params.set("q", current.q);
  if (current.dateFrom) params.set("date_from", current.dateFrom);
  if (current.dateTo) params.set("date_to", current.dateTo);
  if (current.sort) params.set("sort", current.sort);

  if (includePaging) {
    params.set("limit", String(current.limit));
    params.set("offset", String(current.offset));
  }

  return params;
}

function buildExpenseParams({ includePaging = true } = {}) {
  const current = state.expenses;
  const params = new URLSearchParams();

  if (current.q) params.set("q", current.q);
  if (current.category) params.set("category", current.category);
  if (current.paymentMethod) {
    params.set("payment_method", current.paymentMethod);
  }
  if (current.dateFrom) params.set("date_from", current.dateFrom);
  if (current.dateTo) params.set("date_to", current.dateTo);
  if (current.sort) params.set("sort", current.sort);

  if (includePaging) {
    params.set("limit", String(current.limit));
    params.set("offset", String(current.offset));
  }

  return params;
}

function renderExpenseAnalytics() {
  const analytics = state.expenseAnalytics;
  if (!analytics) return;

  el("expense-range-label").textContent =
    `${formatDay(analytics.period_start)} - ${formatDay(analytics.period_end)} · ${analytics.days} days`;

  setText("expense-kpi-month", fmtMoney(analytics.current_month_total));
  setText("expense-kpi-month-sub", `${analytics.current_month_count} entries this month`);

  setText("expense-kpi-prev", fmtMoney(analytics.previous_month_total));
  setText("expense-kpi-prev-sub", "Previous month");

  setText("expense-kpi-period-label", `Last ${analytics.days} days`);
  setText("expense-kpi-period", fmtMoney(analytics.period_total));
  setText("expense-kpi-period-sub", `${analytics.period_count} entries · ${fmtMoney(analytics.average_per_day)} avg/day`);

  const topCategory = analytics.top_category;
  setText(
    "expense-kpi-category",
    topCategory ? EXPENSE_CATEGORY_LABELS[topCategory] || topCategory : "—",
  );
  setText(
    "expense-kpi-category-sub",
    topCategory
      ? `${fmtMoney(analytics.top_category_total)} in period`
      : "No spending in period",
  );

  setText("expense-kpi-total", fmtMoney(analytics.all_time_total));
  setText("expense-kpi-total-sub", `${analytics.all_time_count} entries all time`);

  renderExpenseTrend(analytics.monthly);

  const categoryList = el("expense-categories");
  if (!analytics.categories.length) {
    categoryList.innerHTML = `<li class="expense-empty-inline">No spending in this period.</li>`;
  } else {
    const max = Math.max(...analytics.categories.map((item) => Number(item.total) || 0), 1);
    categoryList.innerHTML = analytics.categories.map((item) => {
      const label = EXPENSE_CATEGORY_LABELS[item.category] || item.category;
      const color = EXPENSE_CATEGORY_COLORS[item.category] || EXPENSE_CATEGORY_COLORS.other;
      const width = Math.max(3, Math.round((Number(item.total) / max) * 100));
      return `
        <li>
          <div class="expense-category-head">
            <span><i style="background:${color}"></i>${esc(label)}</span>
            <strong>${fmtMoney(item.total)}</strong>
          </div>
          <div class="expense-category-meta">
            <span>${item.count} ${item.count === 1 ? "entry" : "entries"}</span>
            <span>${item.percent}%</span>
          </div>
          <div class="expense-category-bar"><span style="width:${width}%;background:${color}"></span></div>
        </li>`;
    }).join("");
  }

  const payments = el("expense-payments");
  payments.innerHTML = analytics.payment_methods.length
    ? analytics.payment_methods.map((item) =>
        `<span class="payment-chip"><strong>${esc(EXPENSE_PAYMENT_LABELS[item.payment_method] || item.payment_method)}</strong><b>${fmtMoney(item.total)}</b></span>`
      ).join("")
    : `<span class="payment-chip muted-chip">No payments</span>`;

  setText(
    "expense-category-subtitle",
    `Spending across ${analytics.days} days.`,
  );

  document.querySelectorAll("#expense-periods button").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.days) === state.expenseDays);
  });

  setContext(`${analytics.days}-day expense period`);
}

function renderExpenseTrend(monthly) {
  const container = el("expense-trend-chart");
  if (!container) return;

  if (!monthly || !monthly.length) {
    container.innerHTML = `<div class="empty-inline">No monthly expense data.</div>`;
    return;
  }

  const width = Math.max(320, Math.round(container.clientWidth || 760));
  const height = 270;
  const padding = { top: 18, right: 14, bottom: 38, left: 58 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(1, ...monthly.map((item) => Number(item.total) || 0));
  const stepX = monthly.length > 1 ? chartWidth / (monthly.length - 1) : 0;
  const points = monthly.map((item, index) => ({
    x: padding.left + index * stepX,
    y: padding.top + chartHeight - ((Number(item.total) || 0) / maxValue) * chartHeight,
    total: Number(item.total) || 0,
    label: item.label,
  }));
  const linePath = points.map((point, index) =>
    `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`
  ).join(" ");
  const areaPath = `${linePath} L${points.at(-1).x.toFixed(1)},${(padding.top + chartHeight).toFixed(1)} L${points[0].x.toFixed(1)},${(padding.top + chartHeight).toFixed(1)} Z`;

  let grid = "";
  for (let index = 0; index <= 4; index += 1) {
    const y = padding.top + (chartHeight / 4) * index;
    const value = maxValue - (maxValue / 4) * index;
    grid += `<line x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}" />`;
    grid += `<text class="chart-axis-label" x="${padding.left - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(fmtCompactMoney(value))}</text>`;
  }

  const dots = points.map((point) =>
    `<g>
      <circle class="expense-chart-dot-hit" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="9"><title>${esc(point.label)}: ${esc(fmtMoney(point.total))}</title></circle>
      <circle class="expense-chart-dot" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4" />
    </g>`
  ).join("");
  const labels = points.map((point, index) =>
    `<text class="chart-axis-label" x="${point.x.toFixed(1)}" y="${height - 12}" text-anchor="${index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}">${esc(point.label.replace(" 20", " ").replace(" 20", " "))}</text>`
  ).join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Monthly expense trend">
      ${grid}
      <path class="expense-chart-area" d="${areaPath}" />
      <path class="expense-chart-line" d="${linePath}" />
      ${dots}
      ${labels}
    </svg>`;
}

function syncExpenseInputs() {
  const current = state.expenses;
  el("expense-search").value = current.q;
  el("filter-expense-category").value = current.category;
  el("filter-expense-payment").value = current.paymentMethod;
  el("filter-expense-date-from").value = current.dateFrom;
  el("filter-expense-date-to").value = current.dateTo;
  el("filter-expense-sort").value = current.sort;
  el("filter-expense-limit").value = String(current.limit);
}

function clearExpenseFilters() {
  const limit = state.expenses.limit;
  state.expenses = { ...DEFAULT_EXPENSES(), limit };
  el("expense-search").value = "";
  syncExpenseInputs();
  loadExpenses().catch(handleError);
}

function syncProfileInputs() {
  if (!state.admin) return;
  el("profile-full-name").value = state.admin.full_name || "";
  el("profile-email").value = state.admin.email || "";
  el("profile-current-password").value = "";
  el("profile-new-password").value = "";
  el("profile-confirm-password").value = "";
  el("profile-confirm-password").required = false;
}

async function saveAdminProfile(event) {
  event.preventDefault();
  const newPassword = el("profile-new-password").value;
  const confirmPassword = el("profile-confirm-password").value;
  if (newPassword && newPassword !== confirmPassword) {
    toast("New password and confirmation do not match.", true);
    el("profile-confirm-password").focus();
    return;
  }

  const button = el("profile-save");
  button.disabled = true;
  button.textContent = "Saving…";

  const payload = {
    full_name: el("profile-full-name").value.trim(),
    email: el("profile-email").value.trim(),
    current_password: el("profile-current-password").value,
  };
  if (newPassword) {
    payload.new_password = newPassword;
    payload.confirm_password = confirmPassword;
  }

  try {
    const result = await api("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    state.admin = result.admin;
    state.token = result.session.access_token;
    sessionStorage.setItem(TOKEN_KEY, state.token);
    renderProfile();
    syncProfileInputs();
    toast("Account details updated.");
  } catch (error) {
    handleError(error);
  } finally {
    button.disabled = false;
    button.textContent = "Save changes";
  }
}

function renderExpenses() {
  const current = state.expenses;
  const body = el("expenses-body");
  const tableWrap = el("expenses-table-wrap");
  const empty = el("expenses-empty");

  if (!current.items.length) {
    body.innerHTML = "";
    tableWrap.hidden = true;
    empty.hidden = false;
  } else {
    tableWrap.hidden = false;
    empty.hidden = true;
    body.innerHTML = current.items.map((item) => {
      const category = EXPENSE_CATEGORY_LABELS[item.category] || item.category;
      const payment = EXPENSE_PAYMENT_LABELS[item.payment_method] || item.payment_method;
      const categoryColor = EXPENSE_CATEGORY_COLORS[item.category] || EXPENSE_CATEGORY_COLORS.other;
      const vendor = item.vendor ? esc(item.vendor) : "No vendor";
      const reference = item.reference ? `<span class="expense-reference">Ref: ${esc(item.reference)}</span>` : "";
      return `
        <tr data-expense-id="${item.id}" tabindex="0" aria-label="Open expense ${esc(item.title)}">
          <td class="expense-date-cell">
            <strong>${esc(formatShortDay(item.expense_date))}</strong>
            <span>${esc(formatExpenseYear(item.expense_date))}</span>
          </td>
          <td>
            <div class="expense-title-cell">
              <strong>${esc(item.title)}</strong>
              <span>${vendor}</span>
              ${reference}
            </div>
          </td>
          <td><span class="expense-category-chip"><i style="background:${categoryColor}"></i>${esc(category)}</span></td>
          <td><span class="expense-payment-chip">${esc(payment)}</span></td>
          <td class="amount-cell">${esc(fmtMoney(item.amount))}</td>
          <td class="expense-row-action"><button type="button" class="text-button" data-edit-expense="${item.id}">Edit</button></td>
        </tr>`;
    }).join("");
  }

  setText("expense-total-pill", `${fmt(current.total)} ${current.total === 1 ? "record" : "records"}`);
  setText(
    "expenses-page-info",
    current.total
      ? `Showing ${fmt(current.offset + 1)}-${fmt(Math.min(current.offset + current.items.length, current.total))} of ${fmt(current.total)}`
      : "0 records",
  );
  el("expenses-prev").disabled = current.offset === 0;
  el("expenses-next").disabled = current.offset + current.limit >= current.total;
  setContext(filterExpenseSummary());
}

function formatExpenseYear(value) {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-/);
  return match ? match[1] : "";
}

function filterExpenseSummary() {
  const current = state.expenses;
  const filtered = Boolean(current.q || current.category || current.paymentMethod || current.dateFrom || current.dateTo);
  return filtered ? "Filtered expense view" : "All expenses";
}

function openExpenseModal(expense = null) {
  state.editingExpenseId = expense ? expense.id : null;
  el("expense-modal-title").textContent = expense ? "Edit expense" : "Add expense";
  el("expense-save").textContent = expense ? "Save changes" : "Save expense";
  el("expense-delete").hidden = !expense;
  el("expense-form-error").hidden = true;
  el("expense-form-error").textContent = "";

  el("expense-title").value = expense?.title || "";
  el("expense-amount").value = expense ? String(expense.amount) : "";
  el("expense-date").value = expense?.expense_date || clinicTodayString();
  el("expense-category").value = expense?.category || "";
  el("expense-payment").value = expense?.payment_method || "";
  el("expense-vendor").value = expense?.vendor || "";
  el("expense-reference").value = expense?.reference || "";
  el("expense-notes").value = expense?.notes || "";
  el("expense-date").max = clinicTodayString();

  el("expense-modal").hidden = false;
  el("expense-modal-backdrop").hidden = false;
  document.body.classList.add("modal-open");
  window.setTimeout(() => el("expense-title").focus(), 0);
}

function closeExpenseModal() {
  el("expense-modal").hidden = true;
  el("expense-modal-backdrop").hidden = true;
  document.body.classList.remove("modal-open");
  state.editingExpenseId = null;
}

async function saveExpense(event) {
  event.preventDefault();
  const errorNode = el("expense-form-error");
  const saveButton = el("expense-save");
  errorNode.hidden = true;

  const payload = {
    title: el("expense-title").value.trim(),
    amount: Number(el("expense-amount").value),
    expense_date: el("expense-date").value,
    category: el("expense-category").value,
    payment_method: el("expense-payment").value,
    vendor: el("expense-vendor").value.trim() || null,
    reference: el("expense-reference").value.trim() || null,
    notes: el("expense-notes").value.trim() || null,
  };

  saveButton.disabled = true;
  saveButton.textContent = state.editingExpenseId ? "Saving…" : "Adding…";
  try {
    if (state.editingExpenseId) {
      await api(`/admin/expenses/${state.editingExpenseId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast("Expense updated.");
    } else {
      await api("/admin/expenses", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      toast("Expense added.");
    }
    closeExpenseModal();
    await refreshAfterMutation();
  } catch (error) {
    errorNode.textContent = error.message;
    errorNode.hidden = false;
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = state.editingExpenseId ? "Save changes" : "Save expense";
  }
}

async function deleteExpense() {
  if (!state.editingExpenseId) return;
  if (!window.confirm("Delete this expense? This cannot be undone.")) return;
  try {
    await api(`/admin/expenses/${state.editingExpenseId}`, { method: "DELETE" });
    closeExpenseModal();
    toast("Expense deleted.");
    await refreshAfterMutation();
  } catch (error) {
    el("expense-form-error").textContent = error.message;
    el("expense-form-error").hidden = false;
  }
}

async function exportExpenses() {
  try {
    const response = await fetch(
      `${API_BASE}/admin/expenses/export.csv?${buildExpenseParams({ includePaging: false }).toString()}`,
      { headers: authHeaders() },
    );
    if (!response.ok) throw new Error("Could not export expenses.");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `expenses-${clinicTodayString()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    toast(error.message, true);
  }
}

function renderRequests() {
  const current = state.requests;
  const body = el("requests-body");
  const tableWrap = el("requests-table-wrap");
  const empty = el("requests-empty");

  if (!current.items.length) {
    body.innerHTML = "";
    tableWrap.hidden = true;
    empty.hidden = false;
  } else {
    tableWrap.hidden = false;
    empty.hidden = true;

    body.innerHTML = current.items
      .map((item) => {
        const service = item.service_title || item.service_slug;
        return `
          <tr data-id="${item.id}" tabindex="0" aria-label="Open request ${item.id}">
            <td>
              <div class="patient-cell">
                <span class="avatar small">${esc(initials(item.name))}</span>
                <div>
                  <strong>${esc(item.name)}</strong>
                  <span class="sub">#${item.id} · ${esc(item.email)}</span>
                </div>
              </div>
            </td>
            <td>
              <div class="contact-line">
                <a href="tel:${esc(phoneDigits(item.phone))}">${esc(item.phone)}</a>
                <span>WA ${esc(item.whatsapp)}</span>
              </div>
            </td>
            <td>
              <span class="service-chip" title="${esc(service)}">${esc(service)}</span>
            </td>
            <td class="time-cell">${item.preferred_date ? esc(formatDay(item.preferred_date)) : "—"}</td>
            <td><span class="badge ${esc(item.status)}">${esc(STATUS_LABELS[item.status] || item.status)}</span></td>
            <td class="time-cell" title="${esc(formatDateTime(item.created_at))}">${esc(relativeTime(item.created_at))}</td>
            <td><span class="row-action">View →</span></td>
          </tr>`;
      })
      .join("");
  }

  const from = current.total === 0 ? 0 : current.offset + 1;
  const to = Math.min(current.offset + current.limit, current.total);
  el("requests-page-info").textContent = `Showing ${from}–${to} of ${fmt(
    current.total,
  )} requests`;
  el("requests-prev").disabled = current.offset === 0;
  el("requests-next").disabled = current.offset + current.limit >= current.total;

  setContext(filterSummary());
}

function filterSummary() {
  const current = state.requests;
  const filtered = Boolean(
    current.q || current.status || current.dateFrom || current.dateTo,
  );
  return filtered ? "Filtered view" : "All requests";
}

function renderStatusTabs() {
  document.querySelectorAll(".status-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.status === state.requests.status);
  });
}

function syncRequestInputs() {
  el("request-search").value = state.requests.q;
  el("filter-date-from").value = state.requests.dateFrom;
  el("filter-date-to").value = state.requests.dateTo;
  el("filter-sort").value = state.requests.sort;
  el("filter-limit").value = String(state.requests.limit);
  renderStatusTabs();
}

function setContext(text) {
  el("view-context").textContent = text;
}

/* ------------------------------------------------------------------ */
/* Reports rendering                                                  */
/* ------------------------------------------------------------------ */

function renderReports() {
  const analytics = state.reportAnalytics;
  if (!analytics) return;

  el("report-range-label").textContent = `${formatDay(
    analytics.period_start,
  )} – ${formatDay(analytics.period_end)} · ${analytics.days} days`;

  const totals = analytics.totals;
  setText("kpi-report-total", fmt(totals.total));
  setText("kpi-report-total-sub", `${fmt(totals.today)} received today`);
  setText("kpi-report-pending", fmt(totals.pending));
  setText(
    "kpi-report-pending-sub",
    `${fmt(totals.new)} new · ${fmt(
      Math.max(0, totals.pending - totals.new),
    )} contacted`,
  );
  setText("kpi-report-conversion", `${totals.conversion_rate}%`);
  setText(
    "kpi-report-conversion-sub",
    "Scheduled or completed",
  );

  const changeValue = el("kpi-report-change");
  changeValue.textContent = `${totals.change_percent >= 0 ? "+" : ""}${Number(
    totals.change_percent,
  ).toFixed(1)}%`;
  changeValue.className = `kpi-value ${
    totals.change_percent > 0
      ? "trend-up"
      : totals.change_percent < 0
        ? "trend-down"
        : ""
  }`;

  const changeSub = el("kpi-report-change-sub");
  changeSub.textContent = `${fmt(totals.previous_total)} in previous period`;
  changeSub.className = `kpi-sub trend ${
    totals.change_percent > 0
      ? "up"
      : totals.change_percent < 0
        ? "down"
        : "flat"
  }`;

  setText(
    "kpi-report-avg",
    analytics.days ? (totals.total / analytics.days).toFixed(1) : "0.0",
  );

  const peak = analytics.daily.reduce(
    (best, day) => (Number(day.total) > Number(best.total) ? day : best),
    { date: null, total: 0 },
  );
  setText("kpi-report-peak", peak.total > 0 ? fmt(peak.total) : "—");
  setText(
    "kpi-report-peak-sub",
    peak.total > 0 ? formatDay(peak.date) : "No requests in period",
  );

  el("report-trend-subtitle").textContent = `Daily request volume over the last ${analytics.days} days.`;

  renderLineChart("report-line-chart", analytics.daily, "rp");
  renderDonut("report-donut", analytics.statuses, totals.total);
  renderServiceList("report-services", analytics.services);

  document.querySelectorAll("#report-periods button").forEach((button) => {
    button.classList.toggle(
      "active",
      Number(button.dataset.days) === state.reportDays,
    );
  });

  setContext(`${analytics.days}-day period`);
}

/* ------------------------------------------------------------------ */
/* Charts                                                             */
/* ------------------------------------------------------------------ */

function renderLineChart(containerId, daily, prefix) {
  const container = el(containerId);
  if (!container) return;

  if (!daily || !daily.length) {
    container.innerHTML = `<div class="empty-inline">No data for this period.</div>`;
    return;
  }

  const measuredWidth = Math.round(container.clientWidth || 0);
  const compact = measuredWidth > 0 && measuredWidth < 520;
  const width = Math.max(300, measuredWidth || 760);
  const height = compact ? 230 : width > 900 ? 300 : 270;
  const padding = compact
    ? { top: 18, right: 12, bottom: 32, left: 34 }
    : { top: 18, right: 18, bottom: 34, left: 40 };
  const labelSize = compact ? 10.5 : width > 900 ? 13 : 11.5;
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(4, ...daily.map((day) => Number(day.total) || 0));
  const stepX = daily.length > 1 ? chartWidth / (daily.length - 1) : 0;

  const points = daily.map((day, index) => ({
    x: padding.left + index * stepX,
    y:
      padding.top +
      chartHeight -
      ((Number(day.total) || 0) / maxValue) * chartHeight,
    total: Number(day.total) || 0,
    newCount: Number(day.new) || 0,
    date: day.date,
  }));

  const linePath = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`,
    )
    .join(" ");

  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${(
    padding.top + chartHeight
  ).toFixed(1)} L${points[0].x.toFixed(1)},${(
    padding.top + chartHeight
  ).toFixed(1)} Z`;

  let grid = "";
  for (let index = 0; index <= 4; index += 1) {
    const y = padding.top + (chartHeight / 4) * index;
    const value = Math.round(maxValue - (maxValue / 4) * index);
    grid += `<line x1="${padding.left}" y1="${y.toFixed(1)}" x2="${
      width - padding.right
    }" y2="${y.toFixed(1)}" />`;
    grid += `<text class="chart-axis-label" x="${
      padding.left - (compact ? 7 : 9)
    }" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${value}</text>`;
  }

  const lastIndex = points.length - 1;
  const labelStep = Math.max(
    1,
    Math.ceil(lastIndex / (compact ? 4 : 7)),
  );
  const labelIndices = new Set();
  for (let index = 0; index <= lastIndex; index += labelStep) {
    if (index !== lastIndex && lastIndex - index < labelStep * 0.6) continue;
    labelIndices.add(index);
  }
  labelIndices.add(lastIndex);

  let xLabels = "";
  points.forEach((point, index) => {
    if (!labelIndices.has(index)) return;
    const anchor =
      index === 0 ? "start" : index === lastIndex ? "end" : "middle";
    xLabels += `<text class="chart-axis-label" x="${point.x.toFixed(
      1,
    )}" y="${height - (compact ? 10 : 12)}" text-anchor="${anchor}">${esc(
      formatShortDay(point.date),
    )}</text>`;
  });

  const dots = points
    .map(
      (point) => `
        <g class="chart-point">
          <circle class="chart-dot" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(
            1,
          )}" r="${compact ? 3.2 : 3.4}" />
          <title>${esc(formatDay(point.date))}: ${point.total} request${
            point.total === 1 ? "" : "s"
          } (${point.newCount} new)</title>
        </g>`,
    )
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" style="--chart-label: ${labelSize}px" role="img" aria-label="Daily consultation requests">
      <defs>
        <linearGradient id="${prefix}-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2f5fa8" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#2f5fa8" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g class="chart-grid">${grid}</g>
      <path class="chart-area" d="${areaPath}" fill="url(#${prefix}-area)" />
      <path class="chart-line" d="${linePath}" />
      ${dots}
      ${xLabels}
    </svg>`;
}

function renderDonut(containerId, statuses, total) {
  const container = el(containerId);
  if (!container) return;

  const counts = new Map(
    (statuses || []).map((item) => [item.status, Number(item.count) || 0]),
  );
  const safeTotal = Number(total) || 0;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  let segments = "";

  STATUSES.forEach((status) => {
    const count = counts.get(status) || 0;
    if (!count || !safeTotal) return;
    const length = (count / safeTotal) * circumference;
    segments += `<circle class="donut-segment" cx="80" cy="80" r="${radius}" stroke="${STATUS_COLORS[status]}" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)"><title>${STATUS_LABELS[status]}: ${count}</title></circle>`;
    offset += length;
  });

  const legend = STATUSES.map((status) => {
    const count = counts.get(status) || 0;
    const percent = safeTotal ? Math.round((count / safeTotal) * 100) : 0;
    return `
      <li>
        <span class="legend-dot" style="background:${STATUS_COLORS[status]}"></span>
        <span class="legend-label">${STATUS_LABELS[status]}</span>
        <span class="legend-count">${fmt(count)}</span>
        <span class="legend-pct">${percent}%</span>
      </li>`;
  }).join("");

  container.innerHTML = `
    <div class="donut-layout">
      <svg viewBox="0 0 160 160" role="img" aria-label="Request status distribution">
        <circle class="donut-track" cx="80" cy="80" r="${radius}" />
        ${segments}
        <text class="donut-value" x="80" y="78" text-anchor="middle">${fmt(
          safeTotal,
        )}</text>
        <text class="donut-label" x="80" y="96" text-anchor="middle">Requests</text>
      </svg>
      <ul class="legend">${legend}</ul>
    </div>`;
}

function renderServiceList(containerId, services) {
  const container = el(containerId);
  if (!container) return;

  if (!services || !services.length) {
    container.innerHTML = `<li class="empty-inline">No requests in this period yet.</li>`;
    return;
  }

  const max = Math.max(...services.map((item) => Number(item.count) || 0), 1);

  container.innerHTML = services
    .map((item) => {
      const count = Number(item.count) || 0;
      const percent = Math.round((count / max) * 100);
      return `
        <li>
          <div class="service-head">
            <span title="${esc(item.label)}">${esc(item.label)}</span>
            <strong>${fmt(count)}</strong>
          </div>
          <div class="service-bar"><span style="width:${percent}%"></span></div>
        </li>`;
    })
    .join("");
}

/* ------------------------------------------------------------------ */
/* Detail slide-over                                                  */
/* ------------------------------------------------------------------ */

function setStatusBadge(node, status) {
  if (!node) return;
  node.className = `badge ${status}`;
  node.textContent = STATUS_LABELS[status] || status;
}

function renderStatusOptions() {
  const container = el("detail-status-options");
  container.innerHTML = STATUSES.map(
    (status) => `
      <button
        type="button"
        class="status-option ${state.pendingStatus === status ? "active" : ""}"
        data-status="${status}"
      >${STATUS_LABELS[status]}</button>`,
  ).join("");

  setStatusBadge(el("detail-status-badge"), state.pendingStatus);
}

function updateDetailSaveState() {
  const item = state.selected;
  const button = el("save-button");
  if (!item) {
    button.disabled = true;
    button.textContent = "Saved";
    return;
  }

  const note = el("detail-internal-note").value.trim();
  const savedNote = (item.internal_note || "").trim();
  const dirty = state.pendingStatus !== item.status || note !== savedNote;

  button.disabled = !dirty;
  button.textContent = dirty ? "Save changes" : "Saved";
}

function renderReceiptSection() {
  const item = state.selected;
  const button = el("confirm-button");
  if (!item || !button) return;

  const wa = state.whatsappStatus || {};
  const receipt = state.receipt;
  const confirmed = ["scheduled", "completed"].includes(item.status);
  const title = el("receipt-title");
  const summary = el("receipt-summary");
  const note = el("receipt-note");
  const hint = el("receipt-hint");
  const connect = el("receipt-connect");
  const label = el("confirm-label");

  button.disabled = state.confirming || item.status === "cancelled";
  label.textContent = state.confirming
    ? "Sending receipt…"
    : confirmed
      ? "Resend WhatsApp receipt"
      : "Confirm booking & send receipt";
  button.title =
    item.status === "cancelled"
      ? "Cancelled requests cannot be confirmed."
      : "";

  note.hidden = true;
  note.className = "receipt-note";
  note.textContent = "";

  if (receipt?.status === "sent") {
    title.textContent = "Receipt sent";
    summary.textContent = `Sent to ${formattedWhatsApp(
      receipt.recipient,
    )} on ${formatDateTime(receipt.sent_at || receipt.created_at)}.`;
    note.hidden = false;
    note.textContent = receipt.message_id
      ? `WhatsApp message ID: ${receipt.message_id}`
      : "WhatsApp accepted the receipt.";
  } else if (receipt?.status === "failed") {
    title.textContent = "Receipt not sent";
    summary.textContent = `Last attempt to ${formattedWhatsApp(
      receipt.recipient,
    )} failed.`;
    note.hidden = false;
    note.classList.add("failed");
    note.textContent =
      receipt.error || "The WhatsApp receipt could not be sent.";
  } else {
    title.textContent = "WhatsApp receipt";
    summary.textContent = `Sends the booking confirmation to ${item.whatsapp}.`;
  }

  let hintText = "";
  if (item.status === "cancelled") {
    hintText =
      "This request is cancelled. Change the status before sending a receipt.";
  } else if (wa.status === "checking") {
    hintText = "Checking the WhatsApp connection…";
  } else if (!wa.enabled) {
    hintText = "WhatsApp receipts are disabled on the server.";
  } else if (!wa.configured) {
    hintText =
      "Add WHATSAPP_WORKER_TOKEN to backend/.env and restart the API.";
  } else if (!wa.reachable) {
    hintText =
      wa.message ||
      "The WhatsApp worker is offline. Start it from backend/whatsapp-worker with npm start.";
  } else if (!wa.connected) {
    hintText =
      "WhatsApp is not connected. Pair the clinic phone with the QR code first.";
  } else if (confirmed) {
    hintText =
      "This booking is already confirmed. Sending again delivers a fresh receipt.";
  } else {
    hintText =
      "Confirms this booking, marks it Scheduled, and sends the receipt on WhatsApp.";
  }

  hint.hidden = !hintText;
  hint.textContent = hintText;
  connect.hidden = !(
    wa.enabled &&
    wa.configured &&
    wa.reachable &&
    !wa.connected
  );
}

async function confirmBooking() {
  const item = state.selected;
  if (!item || state.confirming) return;

  if (item.status === "cancelled") {
    toast("Cancelled requests cannot be confirmed.", true);
    return;
  }

  const confirmed = ["scheduled", "completed"].includes(item.status);
  const prompt = confirmed
    ? `Resend the WhatsApp receipt to ${item.name} at ${formattedWhatsApp(
        item.whatsapp,
      )}?`
    : `Confirm booking #${item.id} for ${
        item.name
      } and send the WhatsApp receipt to ${formattedWhatsApp(
        item.whatsapp,
      )}?`;

  if (!window.confirm(prompt)) return;

  const noteDraft = el("detail-internal-note").value;
  state.confirming = true;
  renderReceiptSection();

  try {
    const data = await api(`/admin/appointments/${item.id}/confirm`, {
      method: "POST",
    });

    state.selected = data.appointment;
    state.receipt = data.receipt;
    state.pendingStatus = data.appointment.status;
    populateDetail();
    el("detail-internal-note").value = noteDraft;
    updateDetailSaveState();
    renderReceiptSection();
    toast(data.message || "Booking confirmed. Receipt sent on WhatsApp.");
    await refreshAfterMutation();
  } catch (error) {
    try {
      state.receipt = await api(`/admin/appointments/${item.id}/receipt`);
    } catch {
      // Keep the previous receipt state.
    }
    loadWhatsAppStatus({ silent: true }).catch(() => {});
    toast(error.message, true);
  } finally {
    state.confirming = false;
    renderReceiptSection();
  }
}

function populateDetail() {
  const item = state.selected;
  if (!item) return;

  const service = item.service_title || item.service_slug;

  setText("detail-ref", `REQUEST #${item.id}`);
  setText("detail-name", item.name);
  setText("detail-avatar", initials(item.name));
  setStatusBadge(el("detail-status-badge"), state.pendingStatus || item.status);
  setText("detail-submitted", `Submitted ${formatDateTime(item.created_at)}`);

  const phone = el("detail-phone");
  phone.textContent = item.phone;
  phone.href = `tel:${phoneDigits(item.phone)}`;

  const whatsapp = el("detail-whatsapp");
  whatsapp.textContent = item.whatsapp;
  whatsapp.href = `https://wa.me/${whatsappDigits(item.whatsapp)}`;

  const email = el("detail-email");
  email.textContent = item.email;
  email.href = `mailto:${item.email}`;

  setText(
    "detail-date",
    item.preferred_date ? formatDay(item.preferred_date) : "Not provided",
  );
  setText("detail-service", service);
  setText("detail-message", item.message || "No note provided.");
  el("detail-internal-note").value = item.internal_note || "";
  setText(
    "detail-meta",
    `Last updated ${formatDateTime(item.updated_at)} · Source: ${item.source}`,
  );

  renderStatusOptions();
  updateDetailSaveState();
  renderReceiptSection();
}

async function openDetail(id) {
  const [item, receipt] = await Promise.all([
    api(`/admin/appointments/${id}`),
    api(`/admin/appointments/${id}/receipt`),
  ]);
  state.selected = item;
  state.pendingStatus = item.status;
  state.receipt = receipt;
  state.confirming = false;
  populateDetail();

  el("panel-backdrop").hidden = false;
  el("detail-panel").classList.add("open");
  el("detail-panel").setAttribute("aria-hidden", "false");
  document.body.classList.add("panel-open");
  el("detail-close").focus();
  loadWhatsAppStatus({ silent: true }).catch(() => {});
}

function closeDetail() {
  el("detail-panel").classList.remove("open");
  el("detail-panel").setAttribute("aria-hidden", "true");
  el("panel-backdrop").hidden = true;
  document.body.classList.remove("panel-open");
  state.selected = null;
  state.pendingStatus = null;
  state.receipt = null;
  state.confirming = false;
}

async function saveDetail() {
  const item = state.selected;
  if (!item) return;

  const button = el("save-button");
  button.disabled = true;
  button.textContent = "Saving…";

  try {
    const updated = await api(`/admin/appointments/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: state.pendingStatus,
        internal_note: el("detail-internal-note").value,
      }),
    });

    state.selected = updated;
    state.pendingStatus = updated.status;
    populateDetail();
    toast("Request updated.");
    await refreshAfterMutation();
  } catch (error) {
    toast(error.message, true);
  } finally {
    updateDetailSaveState();
  }
}

async function deleteDetail() {
  const item = state.selected;
  if (!item) return;

  if (!window.confirm(`Delete request #${item.id}? This cannot be undone.`)) {
    return;
  }

  const button = el("delete-button");
  button.disabled = true;

  try {
    await api(`/admin/appointments/${item.id}`, { method: "DELETE" });

    if (
      state.requests.items.length === 1 &&
      state.requests.offset >= state.requests.limit
    ) {
      state.requests.offset = Math.max(
        0,
        state.requests.offset - state.requests.limit,
      );
    }

    toast("Request deleted.");
    closeDetail();
    await refreshAfterMutation();
  } catch (error) {
    toast(error.message, true);
  } finally {
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Export                                                             */
/* ------------------------------------------------------------------ */

async function exportCsv(range = null) {
  const params = range
    ? new URLSearchParams({
        date_from: range.start,
        date_to: range.end,
      })
    : buildRequestParams({ includePaging: false });

  setBusy(1);
  try {
    const response = await fetch(
      `${API_BASE}/admin/appointments/export.csv?${params.toString()}`,
      { headers: authHeaders() },
    );

    if (response.status === 401) {
      signOut(false);
      throw new Error("Your session expired. Please sign in again.");
    }
    if (!response.ok) {
      throw new Error("Unable to export the CSV file.");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `appointments-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast("CSV export downloaded.");
  } catch (error) {
    toast(error.message, true);
  } finally {
    setBusy(-1);
  }
}

function exportReport() {
  const analytics = state.reportAnalytics;
  if (!analytics) {
    toast("Report data is still loading.", true);
    return;
  }
  exportCsv({ start: analytics.period_start, end: analytics.period_end });
}

/* ------------------------------------------------------------------ */
/* Navigation                                                         */
/* ------------------------------------------------------------------ */

function switchView(view, { skipLoad = false } = {}) {
  if (!VIEW_META[view]) return;

  state.view = view;
  setText("page-title", VIEW_META[view].title);
  setText("page-eyebrow", VIEW_META[view].eyebrow);

  document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });

  document.querySelectorAll(".view").forEach((section) => {
    section.hidden = section.id !== `view-${view}`;
  });

  closeSidebar();

  if (view === "overview") {
    setContext("All time");
    if (!skipLoad) {
      loadStats().catch(handleError);
      loadOverviewData().catch(handleError);
    }
  } else if (view === "requests") {
    setContext(filterSummary());
    if (!skipLoad) {
      loadStats().catch(handleError);
      loadRequests().catch(handleError);
    }
  } else if (view === "reports") {
    setContext(`${state.reportDays}-day period`);
    if (!skipLoad) {
      loadStats().catch(handleError);
      loadReports().catch(handleError);
    }
  } else if (view === "expenses") {
    setContext("All expenses");
    if (!skipLoad) {
      loadStats().catch(handleError);
      loadExpensesView().catch(handleError);
    }
  } else if (view === "profile") {
    setContext("Account settings");
    if (!skipLoad) loadAdminProfile().catch(handleError);
  }
}

function openSidebar() {
  document.body.classList.add("sidebar-open");
  el("sidebar").classList.add("open");
}

function closeSidebar() {
  document.body.classList.remove("sidebar-open");
  el("sidebar").classList.remove("open");
}

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

let globalSearchTimer;
let requestSearchTimer;
let chartResizeTimer;

function renderVisibleChart() {
  if (state.view === "overview" && state.overviewAnalytics) {
    renderLineChart("overview-line-chart", state.overviewAnalytics.daily, "ov");
  } else if (state.view === "reports" && state.reportAnalytics) {
    renderLineChart("report-line-chart", state.reportAnalytics.daily, "rp");
  } else if (state.view === "expenses" && state.expenseAnalytics) {
    renderExpenseTrend(state.expenseAnalytics.monthly);
  }
}

function applyGlobalSearch() {
  window.clearTimeout(globalSearchTimer);
  const value = el("global-search").value.trim();

  if (!value && state.view === "overview") return;

  state.requests.q = value;
  state.requests.status = "";
  state.requests.offset = 0;
  el("request-search").value = value;
  renderStatusTabs();

  if (state.view === "requests") {
    loadRequests().catch(handleError);
  } else {
    switchView("requests");
  }
}

function clearFilters() {
  const limit = state.requests.limit;
  state.requests = { ...DEFAULT_REQUESTS(), limit };
  el("global-search").value = "";
  syncRequestInputs();
  loadRequests().catch(handleError);
}

function bindRowOpen(containerId) {
  const container = el(containerId);

  container.addEventListener("click", (event) => {
    if (event.target.closest("a")) return;
    const row = event.target.closest("tr[data-id]");
    if (!row) return;
    openDetail(Number(row.dataset.id)).catch(handleError);
  });

  container.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("tr[data-id]");
    if (!row) return;
    event.preventDefault();
    openDetail(Number(row.dataset.id)).catch(handleError);
  });
}

function bindEvents() {
  el("login-form").addEventListener("submit", handleLogin);
  el("profile-form").addEventListener("submit", saveAdminProfile);
  el("profile-reset").addEventListener("click", syncProfileInputs);
  el("profile-new-password").addEventListener("input", () => {
    el("profile-confirm-password").required =
      Boolean(el("profile-new-password").value);
  });

  el("toggle-password").addEventListener("click", () => {
    const input = el("login-password");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    el("toggle-password").textContent = showing ? "Show" : "Hide";
    el("toggle-password").setAttribute(
      "aria-label",
      showing ? "Show password" : "Hide password",
    );
  });

  el("logout-button").addEventListener("click", () => signOut(true));
  el("sidebar-toggle").addEventListener("click", openSidebar);
  el("sidebar-backdrop").addEventListener("click", closeSidebar);

  document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  document.querySelectorAll("[data-view-link]").forEach((button) => {
    button.addEventListener("click", () => {
      const view = button.dataset.viewLink;
      if (view) switchView(view);
    });
  });

  el("refresh-button").addEventListener("click", () => {
    const icon = el("refresh-button");
    icon.classList.add("spinning");
    refreshCurrent()
      .catch(handleError)
      .finally(() => icon.classList.remove("spinning"));
  });

  el("notifications-button").addEventListener("click", () => {
    state.requests = {
      ...state.requests,
      status: "new",
      q: "",
      dateFrom: "",
      dateTo: "",
      offset: 0,
    };
    el("global-search").value = "";
    syncRequestInputs();
    switchView("requests");
  });

  el("global-search").addEventListener("input", () => {
    window.clearTimeout(globalSearchTimer);
    globalSearchTimer = window.setTimeout(applyGlobalSearch, 350);
  });

  el("global-search").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyGlobalSearch();
    }
  });

  el("status-tabs").addEventListener("click", (event) => {
    const tab = event.target.closest(".status-tab");
    if (!tab) return;
    state.requests.status = tab.dataset.status;
    state.requests.offset = 0;
    renderStatusTabs();
    loadRequests().catch(handleError);
  });

  el("request-search").addEventListener("input", () => {
    window.clearTimeout(requestSearchTimer);
    requestSearchTimer = window.setTimeout(() => {
      state.requests.q = el("request-search").value.trim();
      state.requests.offset = 0;
      el("global-search").value = state.requests.q;
      renderStatusTabs();
      loadRequests().catch(handleError);
    }, 300);
  });

  el("filter-date-from").addEventListener("change", (event) => {
    state.requests.dateFrom = event.target.value;
    state.requests.offset = 0;
    loadRequests().catch(handleError);
  });

  el("filter-date-to").addEventListener("change", (event) => {
    state.requests.dateTo = event.target.value;
    state.requests.offset = 0;
    loadRequests().catch(handleError);
  });

  el("filter-sort").addEventListener("change", (event) => {
    state.requests.sort = event.target.value;
    state.requests.offset = 0;
    loadRequests().catch(handleError);
  });

  el("filter-limit").addEventListener("change", (event) => {
    state.requests.limit = Number(event.target.value) || 20;
    state.requests.offset = 0;
    loadRequests().catch(handleError);
  });

  el("clear-filters").addEventListener("click", clearFilters);
  el("empty-clear-filters").addEventListener("click", clearFilters);

  el("requests-prev").addEventListener("click", () => {
    state.requests.offset = Math.max(
      0,
      state.requests.offset - state.requests.limit,
    );
    loadRequests().catch(handleError);
  });

  el("requests-next").addEventListener("click", () => {
    state.requests.offset += state.requests.limit;
    loadRequests().catch(handleError);
  });

  el("export-button").addEventListener("click", () => exportCsv());
  el("sidebar-export").addEventListener("click", () => exportCsv());
  el("report-export").addEventListener("click", exportReport);

  el("whatsapp-connect").addEventListener("click", () => {
    openWhatsAppModal().catch(handleError);
  });
  el("receipt-connect").addEventListener("click", () => {
    openWhatsAppModal().catch(handleError);
  });
  el("confirm-button").addEventListener("click", () => {
    confirmBooking().catch(handleError);
  });
  el("wa-modal-close").addEventListener("click", closeWhatsAppModal);
  el("wa-modal-backdrop").addEventListener("click", closeWhatsAppModal);
  el("wa-modal-done").addEventListener("click", closeWhatsAppModal);
  el("wa-pair-start").addEventListener("click", () => {
    handleWhatsAppPairClick().catch(handleError);
  });

  el("report-periods").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-days]");
    if (!button) return;
    const days = Number(button.dataset.days);
    if (!days || days === state.reportDays) return;
    state.reportDays = days;
    document.querySelectorAll("#report-periods button").forEach((item) => {
      item.classList.toggle("active", Number(item.dataset.days) === days);
    });
    loadReports().catch(handleError);
  });

  el("expense-periods").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-days]");
    if (!button) return;
    const days = Number(button.dataset.days);
    if (!days || days === state.expenseDays) return;
    state.expenseDays = days;
    loadExpenseAnalytics().catch(handleError);
  });

  let expenseSearchTimer;
  el("expense-search").addEventListener("input", () => {
    window.clearTimeout(expenseSearchTimer);
    expenseSearchTimer = window.setTimeout(() => {
      state.expenses.q = el("expense-search").value.trim();
      state.expenses.offset = 0;
      loadExpenses().catch(handleError);
    }, 300);
  });
  el("filter-expense-category").addEventListener("change", (event) => {
    state.expenses.category = event.target.value;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("filter-expense-payment").addEventListener("change", (event) => {
    state.expenses.paymentMethod = event.target.value;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("filter-expense-date-from").addEventListener("change", (event) => {
    state.expenses.dateFrom = event.target.value;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("filter-expense-date-to").addEventListener("change", (event) => {
    state.expenses.dateTo = event.target.value;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("filter-expense-sort").addEventListener("change", (event) => {
    state.expenses.sort = event.target.value;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("filter-expense-limit").addEventListener("change", (event) => {
    state.expenses.limit = Number(event.target.value) || 20;
    state.expenses.offset = 0;
    loadExpenses().catch(handleError);
  });
  el("expense-clear-filters").addEventListener("click", clearExpenseFilters);
  el("expenses-prev").addEventListener("click", () => {
    state.expenses.offset = Math.max(0, state.expenses.offset - state.expenses.limit);
    loadExpenses().catch(handleError);
  });
  el("expenses-next").addEventListener("click", () => {
    state.expenses.offset += state.expenses.limit;
    loadExpenses().catch(handleError);
  });
  el("expense-add").addEventListener("click", () => openExpenseModal());
  el("expense-empty-add").addEventListener("click", () => openExpenseModal());
  el("expense-export").addEventListener("click", exportExpenses);
  el("expense-form").addEventListener("submit", saveExpense);
  el("expense-modal-close").addEventListener("click", closeExpenseModal);
  el("expense-modal-backdrop").addEventListener("click", closeExpenseModal);
  el("expense-cancel").addEventListener("click", closeExpenseModal);
  el("expense-delete").addEventListener("click", deleteExpense);

  el("expenses-body").addEventListener("click", (event) => {
    const edit = event.target.closest("[data-edit-expense]");
    const row = event.target.closest("tr[data-expense-id]");
    if (!row) return;
    const expenseId = Number(edit?.dataset.editExpense || row.dataset.expenseId);
    const expense = state.expenses.items.find((item) => item.id === expenseId);
    if (expense) openExpenseModal(expense);
  });
  el("expenses-body").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("tr[data-expense-id]");
    if (!row) return;
    event.preventDefault();
    const expense = state.expenses.items.find((item) => item.id === Number(row.dataset.expenseId));
    if (expense) openExpenseModal(expense);
  });

  el("detail-close").addEventListener("click", closeDetail);
  el("panel-backdrop").addEventListener("click", closeDetail);

  el("detail-status-options").addEventListener("click", (event) => {
    const button = event.target.closest(".status-option");
    if (!button) return;
    state.pendingStatus = button.dataset.status;
    renderStatusOptions();
    updateDetailSaveState();
  });

  el("detail-internal-note").addEventListener("input", updateDetailSaveState);
  el("save-button").addEventListener("click", saveDetail);
  el("delete-button").addEventListener("click", () => {
    deleteDetail().catch(handleError);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!el("expense-modal").hidden) {
      closeExpenseModal();
    } else if (!el("wa-modal").hidden) {
      closeWhatsAppModal();
    } else if (el("detail-panel").classList.contains("open")) {
      closeDetail();
    } else {
      closeSidebar();
    }
  });

  window.addEventListener("resize", () => {
    window.clearTimeout(chartResizeTimer);
    chartResizeTimer = window.setTimeout(renderVisibleChart, 160);
  });

  bindRowOpen("recent-body");
  bindRowOpen("requests-body");
}

function init() {
  bindEvents();

  if (!state.token) {
    showLogin();
    return;
  }

  showBoot();
  enterApp().catch((error) => {
    signOut(false);
    toast(error?.message || "Could not load the workspace.", true);
  });
}

init();
