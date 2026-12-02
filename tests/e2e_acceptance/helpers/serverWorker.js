"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "../../..");

function sendIpc(payload) {
  if (typeof process.send === "function") {
    process.send(payload);
  }
}

async function syncMemoryModels(sequelize) {
  const modelsDir = path.join(ROOT_DIR, "src", "models");
  if (fs.existsSync(modelsDir)) {
    for (const entry of fs.readdirSync(modelsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
      try {
        require(path.join(modelsDir, entry.name));
      } catch (_) {
        // Skip models incompatible with isolated SQLite mode.
      }
    }
  }
  await sequelize.sync();
}

function waitForListening(server, timeoutMs = 10000) {
  if (!server) {
    return Promise.reject(new Error("Dashboard webServer is null"));
  }
  if (server.listening) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(
        new Error(`Timed out waiting ${timeoutMs}ms for webServer to listen`),
      );
    }, timeoutMs);

    const onListening = () => {
      cleanup();
      resolve();
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      server.off("listening", onListening);
      server.off("error", onError);
    };

    server.once("listening", onListening);
    server.once("error", onError);
  });
}

async function main() {
  const db = require(path.join(ROOT_DIR, "src/config/database"));
  await syncMemoryModels(db.sequelize);

  const env = require(path.join(ROOT_DIR, "src/config/env"));
  const createDashboard = require(path.join(ROOT_DIR, "dashboard/server"));

  const mockClient = {
    uptime: 12345,
    ws: { ping: 24 },
    isReady: () => true,
    guilds: { cache: new Map() },
    users: { cache: new Map(), fetch: async () => null },
    channels: { cache: new Map(), fetch: async () => null },
    user: {
      id: "1483665745727721543",
      tag: "Naura Hoshino#0000",
      username: "Naura Hoshino",
      displayAvatarURL: () => "/assets/core/avatar.png",
    },
    poru: { nodes: new Map(), players: new Map() },
  };

  const dash = createDashboard(mockClient);
  if (!dash || !dash.webServer) {
    sendIpc({
      ready: false,
      error: "createDashboard() did not return an active webServer",
    });
    process.exit(1);
    return;
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => process.exit(0), 4000);
    forceTimer.unref();
    try {
      if (typeof dash.close === "function") {
        await dash.close();
      } else {
        if (dash.io && typeof dash.io.close === "function") {
          await new Promise((resolve) => dash.io.close(() => resolve()));
        }
        if (dash.webServer && dash.webServer.listening) {
          await new Promise((resolve) => dash.webServer.close(() => resolve()));
        }
        if (dash.webhookServer && dash.webhookServer.listening) {
          await new Promise((resolve) =>
            dash.webhookServer.close(() => resolve()),
          );
        }
      }
      await db.sequelize.close().catch(() => {});
    } catch (_) {
      // Best-effort teardown in worker process.
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  };

  process.on("message", (msg) => {
    if (msg === "shutdown" || (msg && msg.type === "shutdown")) {
      void shutdown();
    }
  });
  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());

  await waitForListening(dash.webServer, 10000);

  const addr = dash.webServer.address();
  const webhookAddr =
    dash.webhookServer && typeof dash.webhookServer.address === "function"
      ? dash.webhookServer.address()
      : null;

  sendIpc({
    ready: true,
    port: addr && typeof addr === "object" ? addr.port : null,
    webhookPort:
      webhookAddr && typeof webhookAddr === "object" ? webhookAddr.port : null,
    envDashboardPort: env.DASHBOARD_PORT,
    envWebhookPort: env.WEBHOOK_PORT,
    trustProxy: dash.webApp ? dash.webApp.get("trust proxy") : null,
    hasCloseMethod: typeof dash.close === "function",
  });
}

main().catch((err) => {
  sendIpc({
    ready: false,
    error: err && err.message ? err.message : String(err),
  });
  process.exit(1);
});
