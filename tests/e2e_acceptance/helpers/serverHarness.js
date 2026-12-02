"use strict";

const { fork } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const {
  createTestEnvironment,
} = require("../../../scripts/run-isolated-tests");

const ROOT_DIR = path.resolve(__dirname, "../../..");
const WORKER_PATH = path.join(__dirname, "serverWorker.js");

function buildWorkerEnv(envOverrides = {}) {
  const base = createTestEnvironment();
  const merged = {
    ...base,
    USE_SQLITE: "true",
    DASHBOARD_HOST: "127.0.0.1",
    DASHBOARD_PORT: "0",
    WEBHOOK_PORT: "0",
    SESSION_SECRET: "e2e-acceptance-ephemeral-secret",
    ...envOverrides,
  };
  for (const [k, v] of Object.entries(merged)) {
    if (v === undefined) delete merged[k];
  }
  return merged;
}

function startIsolatedDashboard(envOverrides = {}, options = {}) {
  const timeoutMs = options.timeoutMs || 120000;
  const env = buildWorkerEnv(envOverrides);

  return new Promise((resolve, reject) => {
    const child = fork(WORKER_PATH, [], {
      cwd: ROOT_DIR,
      env,
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    if (child.stdout) {
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString("utf8");
        if (stdout.length > 8192) stdout = stdout.slice(-8192);
      });
    }
    if (child.stderr) {
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString("utf8");
        if (stderr.length > 8192) stderr = stderr.slice(-8192);
      });
    }

    const killChild = () => {
      try {
        child.kill("SIGKILL");
      } catch (_) {}
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killChild();
      reject(
        new Error(
          `Isolated dashboard worker timed out after ${timeoutMs}ms.\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`,
        ),
      );
    }, timeoutMs);

    const stop = () =>
      new Promise((resolveStop) => {
        if (child.exitCode !== null || child.killed) {
          resolveStop();
          return;
        }
        const killTimer = setTimeout(() => {
          killChild();
          resolveStop();
        }, 5000);
        child.once("exit", () => {
          clearTimeout(killTimer);
          resolveStop();
        });
        try {
          if (child.connected) {
            child.send("shutdown");
          } else {
            child.kill("SIGTERM");
          }
        } catch (_) {
          killChild();
          clearTimeout(killTimer);
          resolveStop();
        }
      });

    child.on("message", (msg) => {
      if (settled) return;
      if (msg && msg.ready) {
        settled = true;
        clearTimeout(timer);
        resolve({
          port: msg.port,
          baseUrl: `http://127.0.0.1:${msg.port}`,
          webhookPort: msg.webhookPort,
          envDashboardPort: msg.envDashboardPort,
          envWebhookPort: msg.envWebhookPort,
          trustProxy: msg.trustProxy,
          hasCloseMethod: msg.hasCloseMethod,
          getLogs: () => ({ stdout, stderr }),
          stop,
        });
      } else if (msg && msg.error) {
        settled = true;
        clearTimeout(timer);
        killChild();
        reject(new Error(`Dashboard worker failed: ${msg.error}\n${stderr}`));
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      killChild();
      reject(err);
    });

    child.on("exit", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new Error(
          `Dashboard worker exited prematurely (code=${code}, signal=${signal}).\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`,
        ),
      );
    });
  });
}

function requestHttp(port, reqPath, options = {}) {
  const method = options.method || "GET";
  const headers = options.headers || {};
  const timeoutMs = options.timeoutMs || 10000;

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: reqPath,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buffer = Buffer.concat(chunks);
          resolve({
            status: res.statusCode,
            headers: res.headers,
            buffer,
            text: buffer.toString("utf8"),
          });
        });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`HTTP request timed out: ${method} ${reqPath}`));
    });
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

function rawHttpRequestNoHost(port, reqPath, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const chunks = [];
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`Raw HTTP request timed out: ${reqPath}`));
    }, 8000);

    socket.on("connect", () => {
      const lines = [`GET ${reqPath} HTTP/1.1`];
      for (const [k, v] of Object.entries(extraHeaders)) {
        lines.push(`${k}: ${v}`);
      }
      lines.push("Connection: close", "", "");
      socket.write(lines.join("\r\n"));
    });

    socket.on("data", (chunk) => chunks.push(chunk));
    socket.on("end", () => {
      clearTimeout(timer);
      const raw = Buffer.concat(chunks).toString("utf8");
      const [head = "", ...rest] = raw.split("\r\n\r\n");
      const statusLine = head.split("\r\n")[0] || "";
      const match = statusLine.match(/^HTTP\/\d\.\d\s+(\d+)/);
      resolve({
        status: match ? parseInt(match[1], 10) : 0,
        statusLine,
        rawHeaders: head,
        body: rest.join("\r\n\r\n"),
      });
    });
    socket.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

module.exports = {
  buildWorkerEnv,
  startIsolatedDashboard,
  requestHttp,
  rawHttpRequestNoHost,
};
