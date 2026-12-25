import { timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "baileys";
import QRCode from "qrcode";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, "..", ".env");

try {
  process.loadEnvFile(ENV_PATH);
} catch (error) {
  if (error?.code !== "ENOENT") {
    throw error;
  }
}

const HOST = process.env.WHATSAPP_WORKER_HOST || "127.0.0.1";
const PORT = Number(process.env.WHATSAPP_WORKER_PORT || 8765);
const TOKEN = (process.env.WHATSAPP_WORKER_TOKEN || "").trim();
const AUTH_DIR = path.resolve(
  __dirname,
  process.env.WHATSAPP_AUTH_DIR || "../wa_auth",
);
const CREDS_PATH = path.join(AUTH_DIR, "creds.json");
const MAX_BODY_BYTES = 128 * 1024;

const logger = {
  level: "silent",
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
  child() {
    return logger;
  },
};

class WorkerError extends Error {
  constructor(statusCode, message, code = "worker_error") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

let sock = null;
let connectionState = "needs_pairing";
let hasCreds = false;
let pairingRequested = false;
let latestQrDataUrl = null;
let qrUpdatedAt = null;
let qrSequence = 0;
let me = null;
let lastError = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let opening = false;
let stopped = false;
let authNeedsReset = false;
let waVersion = null;

function log(message, details = "") {
  const suffix = details ? ` ${details}` : "";
  console.log(`[whatsapp-worker] ${message}${suffix}`);
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function phoneFromId(id) {
  const user = String(id || "")
    .split("@", 1)[0]
    .split(":", 1)[0];
  return /^\d{8,15}$/.test(user) ? `+${user}` : null;
}

function friendlyCloseReason(statusCode) {
  if (statusCode === DisconnectReason.loggedOut) {
    return "The clinic WhatsApp session was logged out. Generate a new QR code to reconnect.";
  }
  if (statusCode === DisconnectReason.connectionReplaced) {
    return "WhatsApp was opened with the same linked session on another device. Generate a new QR code if needed.";
  }
  if (statusCode === DisconnectReason.forbidden) {
    return "WhatsApp rejected this linked device. Pair it again.";
  }
  if (statusCode === DisconnectReason.multideviceMismatch) {
    return "This WhatsApp session needs to be paired again.";
  }
  return statusCode
    ? `WhatsApp connection closed (code ${statusCode}). Reconnecting…`
    : "WhatsApp connection closed. Reconnecting…";
}

function isTerminalDisconnect(statusCode) {
  return [
    DisconnectReason.loggedOut,
    DisconnectReason.connectionReplaced,
    DisconnectReason.forbidden,
    DisconnectReason.multideviceMismatch,
  ].includes(statusCode);
}

function statusPayload() {
  return {
    ok: true,
    status: connectionState,
    connected: connectionState === "connected" && Boolean(sock?.user),
    has_creds: hasCreds,
    phone: me?.phone || null,
    name: me?.name || null,
    qr_data_url: connectionState === "qr" ? latestQrDataUrl : null,
    qr_updated_at: qrUpdatedAt,
    message: lastError,
    updated_at: new Date().toISOString(),
  };
}

async function generateQrDataUrl(qr) {
  qrSequence += 1;
  const sequence = qrSequence;
  latestQrDataUrl = null;
  qrUpdatedAt = new Date().toISOString();

  try {
    const dataUrl = await QRCode.toDataURL(qr, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 320,
      color: { dark: "#0f2347", light: "#ffffff" },
    });
    if (sequence === qrSequence) {
      latestQrDataUrl = dataUrl;
    }
  } catch (error) {
    lastError = "Could not render the WhatsApp QR code.";
    log("QR rendering failed", String(error?.message || error));
  }
}

function scheduleReconnect() {
  if (stopped || reconnectTimer) return;

  const delay = Math.min(2_000 * 2 ** reconnectAttempts, 15_000);
  reconnectAttempts += 1;
  connectionState = "reconnecting";
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void openSocket();
  }, delay);
}

async function handleConnectionUpdate(currentSock, update) {
  if (currentSock !== sock) return;

  if (update.qr) {
    connectionState = "qr";
    pairingRequested = true;
    lastError = null;
    log("QR code generated; scan it from WhatsApp Linked devices");
    await generateQrDataUrl(update.qr);
    return;
  }

  if (update.connection === "connecting") {
    if (connectionState !== "qr") {
      connectionState = "connecting";
    }
    return;
  }

  if (update.connection === "open") {
    connectionState = "connected";
    pairingRequested = false;
    authNeedsReset = false;
    reconnectAttempts = 0;
    latestQrDataUrl = null;
    qrUpdatedAt = null;
    lastError = null;
    hasCreds = true;
    me = {
      phone: phoneFromId(currentSock.user?.id),
      name:
        currentSock.user?.name ||
        currentSock.user?.verifiedName ||
        currentSock.user?.notify ||
        null,
    };
    log("connected", me.phone ? `as ${me.phone}` : "");
    return;
  }

  if (update.connection === "close") {
    const statusCode =
      update.lastDisconnect?.error?.output?.statusCode ??
      update.lastDisconnect?.error?.data?.statusCode ??
      null;

    sock = null;
    latestQrDataUrl = null;
    qrUpdatedAt = null;

    if (isTerminalDisconnect(statusCode)) {
      connectionState = statusCode === DisconnectReason.loggedOut
        ? "logged_out"
        : "error";
      pairingRequested = false;
      authNeedsReset = true;
      me = null;
      lastError = friendlyCloseReason(statusCode);
      log("connection ended", lastError);
      return;
    }

    connectionState = "disconnected";
    lastError = friendlyCloseReason(statusCode);
    log("disconnected", statusCode ? `code=${statusCode}` : "");

    if (pairingRequested || hasCreds) {
      scheduleReconnect();
    } else {
      connectionState = "needs_pairing";
    }
  }
}

async function openSocket() {
  if (stopped || opening || sock) return;
  opening = true;
  connectionState = "connecting";
  lastError = null;

  try {
    hasCreds = await fileExists(CREDS_PATH);
    await fs.mkdir(AUTH_DIR, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const nextSocket = makeWASocket({
      auth: state,
      logger,
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      defaultQueryTimeoutMs: 30_000,
      connectTimeoutMs: 20_000,
      keepAliveIntervalMs: 25_000,
      ...(waVersion ? { version: waVersion } : {}),
    });

    sock = nextSocket;

    nextSocket.ev.on("creds.update", async () => {
      try {
        await saveCreds();
        hasCreds = true;
      } catch (error) {
        lastError = "Could not save the WhatsApp session credentials.";
        log("credential save failed", String(error?.message || error));
      }
    });

    nextSocket.ev.on("connection.update", (update) => {
      void handleConnectionUpdate(nextSocket, update);
    });
  } catch (error) {
    sock = null;
    connectionState = "error";
    lastError = "Could not start the WhatsApp connection.";
    log("socket start failed", String(error?.message || error));
    if (pairingRequested || hasCreds) {
      scheduleReconnect();
    }
  } finally {
    opening = false;
  }
}

async function startPairing() {
  pairingRequested = true;

  if (connectionState === "logged_out" || authNeedsReset) {
    await fs.rm(AUTH_DIR, { recursive: true, force: true });
    authNeedsReset = false;
    hasCreds = false;
    latestQrDataUrl = null;
    qrUpdatedAt = null;
    me = null;
    lastError = null;
    connectionState = "needs_pairing";
  }

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (!sock && connectionState !== "connecting") {
    await openSocket();
  }

  return statusPayload();
}

async function sendWhatsAppText(to, text) {
  if (!sock || connectionState !== "connected" || !sock.user) {
    throw new WorkerError(
      503,
      "WhatsApp is not connected. Open the WhatsApp panel in the dashboard and scan the QR code first.",
      "not_connected",
    );
  }

  const jid = `${to}@s.whatsapp.net`;

  try {
    const matches = await sock.onWhatsApp(jid);
    if (Array.isArray(matches) && matches.length > 0) {
      const exists = matches.some((item) => item.exists);
      if (!exists) {
        throw new WorkerError(
          422,
          "This phone number is not registered on WhatsApp.",
          "not_on_whatsapp",
        );
      }
    }
  } catch (error) {
    if (error instanceof WorkerError) throw error;
    log("WhatsApp number lookup failed; attempting the send anyway");
  }

  try {
    const result = await sock.sendMessage(jid, { text });
    const messageId = result?.key?.id || null;
    if (!messageId) {
      throw new WorkerError(
        502,
        "WhatsApp accepted the request but did not return a message ID.",
        "missing_message_id",
      );
    }

    log("receipt sent", `message_id=${messageId}`);
    return {
      ok: true,
      message_id: messageId,
      to: jid,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof WorkerError) throw error;
    const statusCode = error?.output?.statusCode;
    if (statusCode === DisconnectReason.loggedOut) {
      lastError = friendlyCloseReason(statusCode);
      throw new WorkerError(
        503,
        "The clinic WhatsApp session is logged out. Pair it again.",
        "logged_out",
      );
    }
    log("receipt send failed", String(error?.message || error));
    throw new WorkerError(
      502,
      "WhatsApp could not send the receipt. Check the worker connection and try again.",
      "send_failed",
    );
  }
}

function authorized(request) {
  const provided = request.headers["x-worker-token"];
  if (typeof provided !== "string" || !TOKEN) return false;

  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(TOKEN);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  response.end(body);
}

async function readJson(request) {
  return await new Promise((resolve, reject) => {
    let body = "";
    let size = 0;

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new WorkerError(413, "Request body is too large.", "body_too_large"));
        request.destroy();
        return;
      }
      body += chunk;
    });

    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new WorkerError(400, "Invalid JSON body.", "invalid_json"));
      }
    });

    request.on("error", reject);
  });
}

const server = http.createServer(async (request, response) => {
  if (!authorized(request)) {
    sendJson(response, 401, {
      ok: false,
      error: { code: "unauthorized", message: "Invalid worker token." },
    });
    return;
  }

  const requestUrl = new URL(
    request.url || "/",
    `http://${request.headers.host || "127.0.0.1"}`,
  );

  try {
    if (request.method === "GET" && requestUrl.pathname === "/status") {
      sendJson(response, 200, statusPayload());
      return;
    }

    if (request.method === "POST" && requestUrl.pathname === "/pair/start") {
      sendJson(response, 200, await startPairing());
      return;
    }

    if (request.method === "POST" && requestUrl.pathname === "/send") {
      const payload = await readJson(request);
      const to = String(payload.to || "").trim();
      const text = String(payload.text || "");

      if (!/^\d{8,15}$/.test(to)) {
        throw new WorkerError(
          422,
          "The recipient must be an international number containing only digits.",
          "invalid_recipient",
        );
      }
      if (!text.trim()) {
        throw new WorkerError(422, "The receipt text is empty.", "empty_text");
      }
      if (text.length > 4096) {
        throw new WorkerError(422, "The receipt text is too long.", "text_too_long");
      }

      sendJson(response, 200, await sendWhatsAppText(to, text));
      return;
    }

    sendJson(response, 404, {
      ok: false,
      error: { code: "not_found", message: "Unknown worker endpoint." },
    });
  } catch (error) {
    const statusCode =
      error instanceof WorkerError ? error.statusCode : 500;
    const code = error instanceof WorkerError ? error.code : "worker_error";
    if (!(error instanceof WorkerError)) {
      log("request failed", String(error?.message || error));
    }
    sendJson(response, statusCode, {
      ok: false,
      error: {
        code,
        message:
          error instanceof WorkerError
            ? error.message
            : "The WhatsApp worker encountered an unexpected error.",
      },
    });
  }
});

async function shutdown(signal) {
  if (stopped) return;
  stopped = true;
  log(`${signal} received; shutting down`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    await sock?.end?.(undefined);
  } catch {
    // Best-effort shutdown only.
  }
  sock = null;

  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2_000).unref();
}

async function main() {
  if (!TOKEN) {
    console.error(
      "[whatsapp-worker] WHATSAPP_WORKER_TOKEN is missing. Add it to backend/.env.",
    );
    process.exit(1);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  hasCreds = await fileExists(CREDS_PATH);
  await fs.mkdir(AUTH_DIR, { recursive: true });

  try {
    const response = await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("version check timed out")), 5_000),
      ),
    ]);
    waVersion = response?.version || null;
  } catch {
    log("could not check the latest WhatsApp Web version; using the Baileys default");
  }

  server.listen(PORT, HOST, () => {
    log(`listening on http://${HOST}:${PORT}`);
    log(`auth directory: ${AUTH_DIR}`);
    if (hasCreds) {
      log("saved credentials found; connecting");
      void openSocket();
    } else {
      log("no saved credentials; open the dashboard WhatsApp panel to pair");
      connectionState = "needs_pairing";
    }
  });
}

main().catch((error) => {
  console.error("[whatsapp-worker] failed to start:", error);
  process.exit(1);
});
