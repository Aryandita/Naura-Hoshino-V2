/**
 * Status Page - Live System Status
 * Real-time service health, session latency snapshots, and shard telemetry via /api/health.
 */

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

class StatusPage {
  constructor() {
    this.socket = null;
    this.uptimeChart = null;
    this.autoRefresh = true;
    this.pollTimer = null;
    this.services = {};
    this.sessionSamples = [];
    this.historyVisible = false;
    this.init();
  }

  init() {
    this.connectSocket();
    this.initCharts();
    this.setupEventListeners();
    this.loadInitialData();
    this.startPeriodicUpdates();
  }

  connectSocket() {
    if (typeof window.io !== "function") return;
    try {
      this.socket = window.io({
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: 5,
      });

      this.socket.on("stats_update", (stats) => {
        if (!stats || typeof stats !== "object") return;
        const gateway = this.services.gateway;
        if (gateway && Number.isFinite(Number(stats.ping))) {
          gateway.latency = Math.round(Number(stats.ping));
        }
      });
    } catch {
      this.socket = null;
    }
  }

  initCharts() {
    if (typeof window.Chart === "undefined") return;
    const canvas = document.getElementById("uptimeChart");
    if (!canvas) return;
    const isDark =
      document.documentElement.getAttribute("data-theme") === "dark";
    const tickColor = isDark ? "#c0b3cc" : "#6b6172";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(28,22,32,0.08)";

    this.uptimeChart = new window.Chart(canvas, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          {
            label: "Respons API (ms)",
            data: [],
            borderColor: "#e8368f",
            backgroundColor: "rgba(232, 54, 143, 0.14)",
            fill: true,
            tension: 0.3,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            ticks: { color: tickColor, maxRotation: 0 },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: { color: tickColor },
          },
        },
      },
    });
  }

  updateChartFromSamples() {
    if (!this.uptimeChart) return;
    this.uptimeChart.data.labels = this.sessionSamples.map((s) => s.timeLabel);
    this.uptimeChart.data.datasets[0].data = this.sessionSamples.map(
      (s) => s.rttMs,
    );
    this.uptimeChart.update("none");
  }

  deriveServicesFromHealth(health, rttMs) {
    const bot = health?.bot || {};
    const svc = health?.services || {};
    const db = svc.database || {};
    const mongo = svc.mongodb || {};
    const redis = svc.redis || {};
    const lavalink = svc.lavalink || {};

    const botStatus =
      bot.online === true
        ? "online"
        : bot.online === false
          ? "offline"
          : "maintenance";

    const dbOk =
      db.healthy !== false && db.connected !== false && db.error == null;
    const dbStatus = dbOk ? "online" : "degraded";
    const redisStatus = redis.connected
      ? "online"
      : redis.inMemoryFallback
        ? "maintenance"
        : "offline";
    const audioStatus =
      lavalink.connected > 0
        ? "online"
        : lavalink.nodes === 0
          ? "maintenance"
          : "degraded";

    return {
      gateway: {
        name: "Discord Gateway",
        status: botStatus,
        description:
          botStatus === "online"
            ? `${Number(bot.guilds || 0).toLocaleString("id-ID")} server terhubung`
            : "Dashboard berjalan mandiri tanpa gateway bot aktif",
        latency: Number.isFinite(bot.ping) ? Math.round(bot.ping) : rttMs,
        details: {
          Mode: botStatus === "online" ? "Gateway Aktif" : "Mode Siaga",
          Shard: `${bot.shards?.current ?? 0} / ${bot.shards?.total ?? 1}`,
          Server: String(bot.guilds ?? 0),
          Uptime: this.formatUptime(bot.uptimeSeconds || 0),
        },
      },
      database: {
        name: "Database Utama",
        status: dbStatus,
        description: db.dialect
          ? `Engine ${String(db.dialect).toUpperCase()}`
          : dbOk
            ? "Koneksi database operasional"
            : "Menunggu koneksi database",
        latency: rttMs,
        details: {
          Dialect: db.dialect || "SQLite/PostgreSQL",
          Status: dbStatus,
          Archive: mongo.state || "disabled",
        },
      },
      redis: {
        name: "Naura Fast Cache",
        status: redisStatus,
        description: redis.connected
          ? "Cache terdistribusi aktif"
          : "Fallback cache memori in-process aktif",
        latency: rttMs,
        details: {
          Mode: redis.mode || "in_memory_fallback",
          Configured: redis.configured ? "Ya" : "Tidak",
          Connected: redis.connected ? "Ya" : "Fallback lokal",
        },
      },
      audio: {
        name: "Naura Audio Cluster",
        status: audioStatus,
        description:
          lavalink.nodes > 0
            ? `${lavalink.connected || 0} dari ${lavalink.nodes} node aktif`
            : "Standby (belum ada node audio terhubung)",
        latency: null,
        details: {
          Nodes: String(lavalink.nodes ?? 0),
          Connected: String(lavalink.connected ?? 0),
          Status: lavalink.status || "standby",
        },
      },
      hosting: {
        name: "Dashboard Web & API",
        status: health?.status === "ok" ? "online" : "degraded",
        description: `RAM ${Math.round(bot.memoryUsageMB || 0)} MB · CPU ${Math.round(bot.cpuPercent || 0)}%`,
        latency: rttMs,
        details: {
          "Memory RSS": `${Math.round(bot.memoryUsageMB || 0)} MB`,
          "Heap Used": `${Math.round(bot.heapUsedMB || 0)} MB`,
          "CPU Usage": `${Math.round(bot.cpuPercent || 0)}%`,
          "Event Loop Lag": `${Number(bot.eventLoopLag || 0).toFixed(1)} ms`,
        },
      },
    };
  }

  updateServices(servicesMap) {
    this.services = servicesMap || {};
    const grid = document.getElementById("servicesGrid");
    if (!grid) return;

    const iconMap = {
      gateway: "fa-solid fa-signal",
      database: "fa-solid fa-database",
      redis: "fa-solid fa-bolt",
      audio: "fa-solid fa-music",
      hosting: "fa-solid fa-server",
    };

    const entries = Object.entries(this.services);
    if (!entries.length) {
      grid.innerHTML =
        '<div class="empty-state" style="grid-column:1/-1; padding:var(--space-6);">Belum ada data layanan.</div>';
      return;
    }

    grid.innerHTML = entries
      .map(([key, service]) => {
        const safeKey = escapeHtml(key);
        const safeName = escapeHtml(service.name || key);
        const safeDesc = escapeHtml(service.description || "-");
        const safeStatus = escapeHtml(this.formatStatus(service.status));
        const badgeClass = this.getStatusBadgeClass(service.status);
        const iconClass = iconMap[key] || "fa-solid fa-cube";
        const ticksHtml = this.renderSessionTicks(key);
        const latencyLabel = Number.isFinite(service.latency)
          ? `${Math.round(service.latency)} ms`
          : "-";

        return `
          <article class="card service-card" role="listitem" tabindex="0" style="cursor:pointer;" data-service="${safeKey}">
            <div style="width:44px; height:44px; border-radius:var(--radius-md); background:var(--color-pink-50); border:1px solid var(--color-pink-200); display:flex; align-items:center; justify-content:center; color:var(--color-primary-strong); font-size:1.15rem; flex-shrink:0;">
              <i class="${iconClass}" aria-hidden="true"></i>
            </div>
            <div style="flex:1; min-width:0;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:var(--space-2); margin-bottom:var(--space-1); flex-wrap:wrap;">
                <h4 style="font-family:var(--font-heading); font-size:var(--text-sm); font-weight:700; color:var(--color-ink); margin:0;">${safeName}</h4>
                <span class="badge ${badgeClass}" style="font-size:var(--text-xs);">${safeStatus}</span>
              </div>
              <div style="font-size:var(--text-xs); color:var(--color-ink-soft);">${safeDesc}</div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:var(--space-1); min-width:80px;">
              <div class="uptime-bar" role="img" aria-label="Sampel sesi">${ticksHtml}</div>
              <div style="font-size:var(--text-xs); color:var(--color-ink-faint); font-family:var(--font-mono);">${escapeHtml(latencyLabel)}</div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll(".service-card").forEach((card) => {
      const open = () => this.showServiceDetail(card.dataset.service);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          open();
        }
      });
    });

    this.updateGlobalStatus(this.services);
    this.updateDependencies(this.services);
  }

  renderSessionTicks(serviceKey) {
    if (!this.sessionSamples.length) {
      return '<div class="uptime-tick" style="flex:1; opacity:0.3;" title="Menunggu sampel"></div>';
    }
    return this.sessionSamples
      .slice(-12)
      .map((sample) => {
        const st = sample.statuses[serviceKey] || "maintenance";
        const cls = st === "online" ? "operational" : st;
        return `<div class="uptime-tick ${escapeHtml(cls)}" style="flex:1;" title="${escapeHtml(sample.timeLabel)}: ${escapeHtml(this.formatStatus(st))}"></div>`;
      })
      .join("");
  }

  formatStatus(status) {
    const labels = {
      online: "Operasional",
      degraded: "Degradasi",
      offline: "Offline",
      maintenance: "Siaga",
    };
    return labels[status] || "Tidak Diketahui";
  }

  getStatusBadgeClass(status) {
    const classes = {
      online: "badge-success",
      degraded: "badge-warning",
      offline: "badge-error",
      maintenance: "badge-neutral",
    };
    return classes[status] || "badge-neutral";
  }

  updateGlobalStatus(services) {
    const pill = document.getElementById("globalStatusPill");
    if (!pill) return;
    const values = Object.values(services || {});
    const hasOffline = values.some((s) => s.status === "offline");
    const hasDegraded = values.some((s) => s.status === "degraded");
    const hasStandby = values.some((s) => s.status === "maintenance");

    let dotClass = "online";
    let label = "Semua Layanan Operasional";
    let color = "var(--color-success)";

    if (hasOffline) {
      dotClass = "";
      label = "Sebagian Layanan Offline";
      color = "var(--color-danger)";
    } else if (hasDegraded) {
      dotClass = "";
      label = "Performa Terdegradasi";
      color = "var(--color-warning)";
    } else if (hasStandby) {
      dotClass = "online";
      label = "Dashboard Operasional (Mode Siaga)";
      color = "var(--color-success)";
    }

    pill.innerHTML = `<span class="status-dot ${dotClass}" style="background:${color};"></span><span style="color:${color};">${escapeHtml(label)}</span>`;
  }

  updateIncidents(services) {
    const container = document.getElementById("incidentsList");
    if (!container) return;

    const issues = Object.values(services || {}).filter(
      (s) => s.status === "offline" || s.status === "degraded",
    );

    if (!issues.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding:var(--space-6); border:none; background:transparent;">
          <div class="empty-state-icon" style="color:var(--color-success);">
            <i class="fa-solid fa-check-circle" style="font-size:1.5rem;" aria-hidden="true"></i>
          </div>
          <h3 class="empty-state-title">Tidak Ada Insiden Aktif</h3>
          <p class="empty-state-body">Pemeriksaan terakhir pukul ${escapeHtml(new Date().toLocaleTimeString("id-ID"))} berjalan normal.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = issues
      .map(
        (svc) => `
        <div style="padding:var(--space-4); border-bottom:1px solid var(--color-border); display:flex; gap:var(--space-3); align-items:flex-start; justify-content:space-between;">
          <div>
            <div style="font-weight:700; font-size:var(--text-sm); color:var(--color-ink);">${escapeHtml(svc.name)}</div>
            <div style="font-size:var(--text-xs); color:var(--color-ink-soft); margin-top:2px;">${escapeHtml(svc.description)}</div>
          </div>
          <span class="badge ${this.getStatusBadgeClass(svc.status)}">${escapeHtml(this.formatStatus(svc.status))}</span>
        </div>
      `,
      )
      .join("");
  }

  updateDependencies(services) {
    const grid = document.getElementById("depsGrid");
    if (!grid) return;

    const depKeys = ["database", "redis", "audio"];
    grid.innerHTML = depKeys
      .map((key) => {
        const svc = services[key];
        if (!svc) return "";
        return `
          <article class="card service-card" role="listitem">
            <div style="flex:1; min-width:0;">
              <div style="font-weight:700; font-size:var(--text-sm); color:var(--color-ink);">${escapeHtml(svc.name)}</div>
              <div style="font-size:var(--text-xs); color:var(--color-ink-soft); margin-top:2px;">${escapeHtml(svc.description)}</div>
            </div>
            <span class="badge ${this.getStatusBadgeClass(svc.status)}">${escapeHtml(this.formatStatus(svc.status))}</span>
          </article>
        `;
      })
      .join("");
  }

  updateShards(health) {
    const tbody = document.getElementById("shardTableBody");
    const countEl = document.getElementById("shardCount");
    if (!tbody) return;

    const bot = health?.bot || {};
    const totalShards = Math.max(1, Number(bot.shards?.total || 1));
    const currentShard = Number(bot.shards?.current || 0);
    const status =
      bot.online === true
        ? "online"
        : bot.online === false
          ? "offline"
          : "maintenance";

    if (countEl) countEl.textContent = `${totalShards} Shard`;

    tbody.innerHTML = `
      <tr>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">#${escapeHtml(String(currentShard))}</td>
        <td><span class="badge ${this.getStatusBadgeClass(status)}" style="font-size:var(--text-xs);">${escapeHtml(this.formatStatus(status))}</span></td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${Number.isFinite(bot.ping) ? `${Math.round(bot.ping)} ms` : "-"}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${Number(bot.guilds || 0).toLocaleString("id-ID")}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">-</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${Number(health?.services?.lavalink?.connected || 0)}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${Math.round(bot.memoryUsageMB || 0)} MB</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${Math.round(bot.cpuPercent || 0)}%</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${escapeHtml(this.formatUptime(bot.uptimeSeconds || 0))}</td>
      </tr>
    `;
  }

  renderSessionHistory() {
    const panel = document.getElementById("snapshotHistoryPanel");
    if (!panel) return;
    panel.hidden = !this.historyVisible;
    if (!this.historyVisible) return;

    if (!this.sessionSamples.length) {
      panel.innerHTML =
        '<p style="margin:0; font-size:var(--text-xs); color:var(--color-ink-soft);">Belum ada sampel polling di sesi ini.</p>';
      return;
    }

    panel.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:6px; padding:var(--space-3); border-top:1px solid var(--color-border);">
        ${this.sessionSamples
          .slice()
          .reverse()
          .map(
            (s) => `
          <div style="display:flex; justify-content:space-between; font-size:var(--text-xs); font-family:var(--font-mono); color:var(--color-ink-soft);">
            <span>${escapeHtml(s.timeLabel)} · ${escapeHtml(s.gatewayLabel)}</span>
            <span>${escapeHtml(String(s.rttMs))} ms RTT</span>
          </div>
        `,
          )
          .join("")}
      </div>
    `;
  }

  formatUptime(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (days > 0) return `${days}h ${hours}j`;
    if (hours > 0) return `${hours}j ${mins}m`;
    return `${mins}m`;
  }

  async loadInitialData() {
    const start = performance.now();
    try {
      const response = await fetch("/api/health", {
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const health = await response.json();
      const rttMs = Math.max(1, Math.round(performance.now() - start));
      const services = this.deriveServicesFromHealth(health, rttMs);

      const statusSnapshot = {};
      for (const [k, v] of Object.entries(services)) {
        statusSnapshot[k] = v.status;
      }
      this.sessionSamples.push({
        timeLabel: new Date().toLocaleTimeString("id-ID"),
        rttMs,
        gatewayLabel: this.formatStatus(services.gateway.status),
        statuses: statusSnapshot,
      });
      if (this.sessionSamples.length > 24) {
        this.sessionSamples.shift();
      }

      this.updateServices(services);
      this.updateIncidents(services);
      this.updateShards(health);
      this.updateChartFromSamples();
      this.renderSessionHistory();
    } catch (err) {
      const pill = document.getElementById("globalStatusPill");
      if (pill) {
        pill.innerHTML =
          '<span class="status-dot" style="background:var(--color-danger);"></span><span style="color:var(--color-danger);">Gagal Memuat Status</span>';
      }
      const container = document.getElementById("incidentsList");
      if (container) {
        container.innerHTML = `
          <div class="empty-state" style="padding:var(--space-6); border:none; background:transparent;">
            <h3 class="empty-state-title">Koneksi Telemetri Gagal</h3>
            <p class="empty-state-body">${escapeHtml(err?.message || "Endpoint /api/health tidak merespons.")}</p>
          </div>
        `;
      }
    }
  }

  setupEventListeners() {
    const refreshBtn = document.getElementById("btnRefreshStatus");
    const autoBtn = document.getElementById("btnAutoRefreshToggle");
    const historyBtn = document.getElementById("btnToggleSnapshotHistory");

    refreshBtn?.addEventListener("click", () => this.loadInitialData());
    autoBtn?.addEventListener("click", () => {
      this.autoRefresh = !this.autoRefresh;
      autoBtn.setAttribute("aria-pressed", String(this.autoRefresh));
      autoBtn.innerHTML = this.autoRefresh
        ? '<i class="fa-solid fa-sync" aria-hidden="true"></i> Auto'
        : '<i class="fa-solid fa-pause" aria-hidden="true"></i> Paused';
    });
    historyBtn?.addEventListener("click", () => {
      this.historyVisible = !this.historyVisible;
      historyBtn.setAttribute("aria-expanded", String(this.historyVisible));
      this.renderSessionHistory();
    });
  }

  startPeriodicUpdates() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (this.autoRefresh) this.loadInitialData();
    }, 30000);
  }

  showServiceDetail(serviceKey) {
    const svc = this.services?.[serviceKey];
    if (!svc) return;

    const rowsHtml = Object.entries(svc.details || {})
      .map(
        ([label, val]) => `
        <div style="display:flex; justify-content:space-between; gap:var(--space-3); padding:var(--space-2) 0; border-bottom:1px solid var(--color-border);">
          <span style="color:var(--color-ink-soft); font-size:var(--text-sm);">${escapeHtml(label)}</span>
          <strong style="color:var(--color-ink); font-family:var(--font-mono); font-size:var(--text-sm);">${escapeHtml(String(val))}</strong>
        </div>
      `,
      )
      .join("");

    const bodyHtml = `
      <div style="display:flex; flex-direction:column; gap:var(--space-3);">
        <p style="margin:0; font-size:var(--text-sm); color:var(--color-ink-soft);">${escapeHtml(svc.description)}</p>
        <div>${rowsHtml}</div>
      </div>
    `;

    if (window.NauraOS && typeof window.NauraOS.showModal === "function") {
      window.NauraOS.showModal({
        title: svc.name || serviceKey,
        content: bodyHtml,
        size: "sm",
      });
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    window.statusPage = new StatusPage();
  });
} else {
  window.statusPage = new StatusPage();
}
