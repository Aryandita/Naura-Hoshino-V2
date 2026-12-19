import { iconSvg } from "../icons/lucide.js";
import { bindHomeSearch } from "../homeSearch.js";
import {
  initNauraMotion,
  animateStatNumber,
  animateListItems,
} from "../motionEngine.js";

const FORMAT_ID = new Intl.NumberFormat("id-ID");
const SVG_NS = "http://www.w3.org/2000/svg";
const STORAGE_THEME_KEY = "naura_console_theme_v1";
const MAX_TELEMETRY_SAMPLES = 12;

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeAvatarUrl(value) {
  if (typeof value !== "string") return "";
  if (/^\/(?!\/)[a-zA-Z0-9_./% -]+$/.test(value)) {
    try {
      const decoded = decodeURIComponent(value);
      if (!decoded.includes("..") && !decoded.includes("\\")) return value;
    } catch {
      return "";
    }
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "cdn.discordapp.com" &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function formatNumber(n) {
  return FORMAT_ID.format(Math.max(0, Math.round(Number(n) || 0)));
}

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatUptime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j`;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins}m`;
}

function clampPct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  return el;
}

export class IndexPage {
  constructor() {
    this.socket = null;
    this.state = {
      theme: "light",
      drawerOpen: false,
      notifOpen: false,
      chartMode: "realtime",
      activeIndex: null,
      authenticated: false,
      user: null,
      snapshot: null,
      health: null,
      socketConnected: false,
      syncing: false,
      samples: [],
    };
  }

  init() {
    this.initTheme();
    this.hydrateStaticIcons();
    this.bindThemeEvents();
    this.bindDrawerEvents();
    bindHomeSearch();
    this.bindNotificationEvents();
    this.bindChartModeButtons();
    this.bindSyncButton();
    this.guardImages();

    this.connectSocket();
    this.loadInitialData(false);
    initNauraMotion({ page: "home" });
  }

  initTheme() {
    let manualTheme = null;
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === "dark" || saved === "light") manualTheme = saved;
    } catch {
      manualTheme = null;
    }

    if (manualTheme) {
      this.applyTheme(manualTheme, false);
    } else {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      this.applyTheme(prefersDark ? "dark" : "light", false);
    }

    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", (ev) => {
          try {
            if (!localStorage.getItem(STORAGE_THEME_KEY)) {
              this.applyTheme(ev.matches ? "dark" : "light", false);
            }
          } catch {
            // Ignore storage restriction
          }
        });
      }
    }
  }

  applyTheme(theme, persist = true) {
    const next = theme === "dark" ? "dark" : "light";
    this.state.theme = next;
    if (document.documentElement) {
      document.documentElement.setAttribute("data-theme", next);
    }

    const metaTheme = document.getElementById("metaThemeColor");
    if (metaTheme) {
      metaTheme.setAttribute(
        "content",
        next === "dark" ? "#110d14" : "#f7f4f8",
      );
    }

    const toggleBtn = document.getElementById("themeDarkLightToggle");
    const icon = document.getElementById("consoleThemeIcon");
    const text = document.getElementById("consoleThemeText");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", String(next === "dark"));
      toggleBtn.setAttribute(
        "aria-label",
        next === "dark" ? "Aktifkan mode terang" : "Aktifkan mode malam",
      );
    }
    if (icon) icon.innerHTML = iconSvg(next === "dark" ? "sun" : "moon", 15);
    if (text) text.textContent = next === "dark" ? "Mode Terang" : "Mode Malam";

    if (persist) {
      try {
        localStorage.setItem(STORAGE_THEME_KEY, next);
        localStorage.setItem(
          "naura_theme",
          next === "dark" ? "midnight" : "light-horizon",
        );
      } catch {
        // Ignore restricted storage
      }
    }
  }

  bindThemeEvents() {
    const btn = document.getElementById("themeDarkLightToggle");
    if (!btn) return;
    btn.addEventListener("click", () => {
      this.applyTheme(this.state.theme === "dark" ? "light" : "dark", true);
    });
  }

  hydrateStaticIcons() {
    document.querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      const size = Number(el.getAttribute("data-size") || "16");
      el.innerHTML = iconSvg(name, size);
    });
  }

  guardImages() {
    const sidebarAvatar = document.getElementById("sidebarAvatar");
    if (sidebarAvatar) {
      sidebarAvatar.addEventListener("error", () => {
        if (sidebarAvatar.dataset.fallbackApplied) return;
        sidebarAvatar.dataset.fallbackApplied = "1";
        sidebarAvatar.src = "/assets/core/avatar.png";
      });
    }
  }

  setDrawerOpen(next) {
    const wasOpen = this.state.drawerOpen;
    this.state.drawerOpen = Boolean(next);
    const sidebar = document.getElementById("consoleSidebar");
    const scrim = document.getElementById("consoleScrim");
    const btn = document.getElementById("hamburgerBtn");
    const val = String(this.state.drawerOpen);
    if (sidebar) sidebar.setAttribute("data-open", val);
    if (scrim) scrim.setAttribute("data-open", val);
    if (btn) btn.setAttribute("aria-expanded", val);
    const mainColumn = btn?.closest(".bot-console__main-col");
    if (mainColumn) mainColumn.inert = this.state.drawerOpen;
    if (this.state.drawerOpen) {
      document.getElementById("consoleCloseBtn")?.focus();
    } else if (wasOpen && btn?.offsetWidth) {
      btn.focus();
    }
  }

  bindDrawerEvents() {
    const btn = document.getElementById("hamburgerBtn");
    const scrim = document.getElementById("consoleScrim");
    if (btn)
      btn.addEventListener("click", () =>
        this.setDrawerOpen(!this.state.drawerOpen),
      );
    if (scrim) scrim.addEventListener("click", () => this.setDrawerOpen(false));
    document
      .getElementById("consoleCloseBtn")
      ?.addEventListener("click", () => {
        this.setDrawerOpen(false);
      });
    window
      .matchMedia("(max-width: 1023px)")
      .addEventListener("change", (event) => {
        if (!event.matches && this.state.drawerOpen) this.setDrawerOpen(false);
      });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (this.state.drawerOpen) this.setDrawerOpen(false);
        if (this.state.notifOpen) this.setNotifOpen(false);
      }
    });
  }

  setNotifOpen(next) {
    this.state.notifOpen = Boolean(next);
    const btn = document.getElementById("consoleNotifBtn");
    const pop = document.getElementById("consoleNotifPopover");
    if (btn) btn.setAttribute("aria-expanded", String(this.state.notifOpen));
    if (pop) pop.setAttribute("data-open", String(this.state.notifOpen));
  }

  bindNotificationEvents() {
    const btn = document.getElementById("consoleNotifBtn");
    const markBtn = document.getElementById("consoleNotifMarkBtn");
    const pop = document.getElementById("consoleNotifPopover");
    if (btn) {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setNotifOpen(!this.state.notifOpen);
      });
    }
    if (markBtn) {
      markBtn.addEventListener("click", () => {
        const dot = document.getElementById("consoleNotifDot");
        if (dot) dot.style.display = "none";
        this.setNotifOpen(false);
      });
    }
    document.addEventListener("click", (ev) => {
      if (!this.state.notifOpen || !pop || !btn) return;
      if (!pop.contains(ev.target) && !btn.contains(ev.target)) {
        this.setNotifOpen(false);
      }
    });
  }

  bindChartModeButtons() {
    const group = document.getElementById("homeChartModeGroup");
    if (!group) return;
    group.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-chart-mode]");
      if (!btn) return;
      const mode = btn.getAttribute("data-chart-mode");
      if (!mode) return;
      this.state.chartMode = mode;
      this.state.activeIndex = null;
      group.querySelectorAll("button[data-chart-mode]").forEach((el) => {
        el.setAttribute("aria-pressed", String(el === btn));
      });
      this.renderChart();
    });
  }

  bindSyncButton() {
    const btn = document.getElementById("homeSyncBtn");
    if (!btn) return;
    btn.addEventListener("click", () => this.loadInitialData(true));
  }

  connectSocket() {
    if (typeof window === "undefined" || typeof window.io !== "function")
      return;
    try {
      this.socket = window.io({
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1500,
      });

      this.socket.on("connect", () => {
        this.state.socketConnected = true;
        this.socket.emit("join_room", "home");
        this.renderStatusPills();
      });

      this.socket.on("disconnect", () => {
        this.state.socketConnected = false;
        this.renderStatusPills();
      });

      this.socket.on("stats_update", (stats) => {
        if (!stats || typeof stats !== "object") return;
        const dbProfiles =
          this.state.snapshot?.domains?.economy?.profilesCount || 0;
        const rawUsers =
          stats.users === null || stats.users === undefined
            ? dbProfiles || null
            : Math.max(Number(stats.users) || 0, dbProfiles);
        this.updateTelemetry({
          ping: stats.ping,
          uptime:
            stats.uptimeSeconds ??
            stats.uptime ??
            this.state.snapshot?.meta?.uptimeSeconds,
          users: rawUsers,
          guilds: stats.guilds,
          cpuPercent: stats.cpuPercent,
          ramUsageMB: stats.ramUsageMB,
        });
      });

      this.socket.on("music_state", (music) => {
        if (music) this.updateMusicPlayer(music);
      });
    } catch {
      this.state.socketConnected = false;
    }
  }

  async loadInitialData(forceRefresh = false) {
    if (this.state.syncing) return;
    this.state.syncing = true;

    const syncIcon = document.getElementById("homeSyncIcon");
    const syncLabel = document.getElementById("homeSyncLabel");
    if (syncIcon) syncIcon.classList.add("is-spinning");
    if (syncLabel) syncLabel.textContent = "Menyinkronkan...";

    try {
      const snapUrl = forceRefresh
        ? "/api/console/snapshot?refresh=1"
        : "/api/console/snapshot";
      const [authRes, healthRes, snapRes] = await Promise.all([
        fetch("/auth/status", {
          credentials: "same-origin",
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/health", {
          credentials: "same-origin",
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
        fetch(snapUrl, { credentials: "same-origin", cache: "no-store" }).then(
          (r) => (r.ok ? r.json() : null),
        ),
      ]);

      if (authRes) {
        this.state.authenticated = Boolean(authRes.authenticated);
        this.state.user = authRes.user || null;
        this.renderAuthState();
      }

      if (healthRes) {
        this.state.health = healthRes;
      }

      if (snapRes && snapRes.success && snapRes.data) {
        this.state.snapshot = snapRes.data;
        this.applySnapshot(snapRes.data);
      }

      if (this.state.authenticated) {
        this.loadAuthenticatedSurvivalFallback();
      }
    } catch {
      // Tetap tampilkan status kosong yang jujur
    } finally {
      this.state.syncing = false;
      if (syncIcon) syncIcon.classList.remove("is-spinning");
      if (syncLabel) syncLabel.textContent = "Segarkan";
      if (!this.state.snapshot) {
        const updatedLabel = document.getElementById("homeUpdatedLabel");
        if (updatedLabel)
          updatedLabel.textContent = "Status layanan belum tersedia.";
      }
      this.renderStatusPills();
    }
  }

  async loadAuthenticatedSurvivalFallback() {
    if (this.state.snapshot?.userContext?.survival) return;
    try {
      const res = await fetch("/api/realtime/survival", {
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const json = await res.json();
      const s = json && json.currentUser && json.currentUser.stats;
      if (s) {
        this.updateVitals({
          hp: s.hp,
          hydration: s.thirst,
          satiation: s.hunger,
          energy: s.stamina,
        });
      }
    } catch {
      // Abaikan jika endpoint PostgreSQL sedang offline
    }
  }

  renderAuthState() {
    const auth = this.state.authenticated;
    const user = this.state.user;

    const welcomeEl = document.getElementById("welcomeUser");
    const authBtn = document.getElementById("headerAuthBtn");
    const authIcon = document.getElementById("headerAuthIcon");
    const authLabel = document.getElementById("headerAuthLabel");
    const sidebarUser = document.getElementById("sidebarUser");
    const sidebarName = document.getElementById("sidebarUserName");
    const sidebarRole = document.getElementById("sidebarUserRole");
    const sidebarAvatar = document.getElementById("sidebarAvatar");

    if (auth && user) {
      const displayName = user.globalName || user.username || "Operator";
      if (welcomeEl) welcomeEl.textContent = displayName;
      if (sidebarName) sidebarName.textContent = displayName;
      if (sidebarRole) sidebarRole.textContent = "Akun Discord terhubung";
      if (sidebarUser) sidebarUser.setAttribute("href", "/profile");

      if (authBtn) {
        authBtn.setAttribute("href", "#");
        authBtn.onclick = () => {
          if (window.NauraAuth) {
            void window.NauraAuth.logout();
            return;
          }
          fetch("/auth/logout", {
            method: "POST",
            credentials: "include",
          })
            .catch(() => {})
            .finally(() => {
              window.location.href = "/";
            });
        };
        authBtn.setAttribute("data-authenticated", "true");
        authBtn.setAttribute("title", "Keluar sesi Discord");
      }
      if (authIcon) authIcon.innerHTML = iconSvg("log-out", 15);
      if (authLabel) authLabel.textContent = "Keluar";

      if (sidebarAvatar) {
        sidebarAvatar.alt = `Avatar ${displayName}`;
        if (user.id && user.avatar) {
          const candidate = `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`;
          const cleanUrl = safeAvatarUrl(candidate);
          if (cleanUrl) sidebarAvatar.src = cleanUrl;
        }
      }
    } else {
      if (welcomeEl) welcomeEl.textContent = "Pengunjung";
      if (sidebarName) sidebarName.textContent = "Tamu";
      if (sidebarRole) sidebarRole.textContent = "Klik untuk login Discord";
      if (sidebarUser) sidebarUser.setAttribute("href", "/login?redirect=/");
      if (sidebarAvatar) sidebarAvatar.alt = "";
      if (authBtn) {
        authBtn.setAttribute("href", "/auth/discord");
        authBtn.setAttribute("data-authenticated", "false");
        authBtn.setAttribute("title", "Login dengan Discord");
      }
      if (authIcon) authIcon.innerHTML = iconSvg("log-in", 15);
      if (authLabel) authLabel.textContent = "Login";
    }
  }

  applySnapshot(snap) {
    const bot = snap.bot || {};
    const meta = snap.meta || {};
    const conn = snap.connections || {};
    const eco = snap.domains?.economy || {};
    const healthBot = this.state.health?.bot || {};

    const ping = meta.pingMs ?? healthBot.ping ?? null;
    const uptime = meta.uptimeSeconds ?? healthBot.uptimeSeconds ?? null;
    const users = bot.totalUsers || eco.profilesCount || bot.cachedUsers || 0;
    const guilds = bot.guilds ?? healthBot.guilds ?? null;

    this.updateTelemetry({
      ping,
      uptime,
      users,
      guilds,
      cpuPercent: bot.cpuPercent ?? healthBot.cpuPercent,
      ramUsageMB: bot.memoryMB ?? healthBot.memoryUsageMB,
    });

    const dbEl = document.getElementById("archDbStatus");
    const dbNote = document.getElementById("statDbSourceNote");
    const sourceLabels = {
      postgres: "PostgreSQL",
      sqlite: "SQLite Fallback",
      "supabase-rest": "Naura Cloud DB",
      offline: "Offline",
    };
    const dbText =
      sourceLabels[meta.primaryDataSource] ||
      meta.primaryDataSource ||
      "Belum tersedia";
    if (dbEl) dbEl.textContent = dbText;
    if (dbNote) {
      dbNote.textContent = conn.supabase?.reachable
        ? `Primary ${conn.postgres?.online ? "aktif" : "off"} · Cloud HTTP ${conn.supabase.httpStatus || 200}`
        : conn.postgres?.online
          ? `Primary aktif · ${conn.postgres?.dialect || "postgres"}`
          : conn.postgres?.error || "Menunggu koneksi";
    }

    const usersNote = document.getElementById("statUsersNote");
    if (usersNote) {
      const profilesCount =
        eco.profilesCount != null ? formatNumber(eco.profilesCount) : null;
      usersNote.textContent = profilesCount
        ? `${profilesCount} profil DB · `
        : "";
    }

    const shardNote = document.getElementById("statShardsNote");
    if (shardNote && bot.shards != null)
      shardNote.textContent = formatNumber(bot.shards) + " shard";

    const pluginsNote = document.getElementById("statPluginsNote");
    if (pluginsNote && snap.plugins) {
      pluginsNote.textContent = `${snap.plugins.totalCategories} kategori · ${snap.plugins.totalCommands} perintah`;
    }

    const updatedLabel = document.getElementById("homeUpdatedLabel");
    if (updatedLabel) {
      updatedLabel.textContent = `Sumber: ${dbText} · Diperbarui baru saja`;
    }

    const shardTitle = document.getElementById("sidebarShardTitle");
    const shardDesc = document.getElementById("sidebarShardDesc");
    if (shardTitle)
      shardTitle.textContent = `${bot.shards || 1} Shard · ${dbText}`;
    if (shardDesc) {
      shardDesc.textContent = `RAM ${formatNumber(bot.memoryMB || 0)} MB · AI ${conn.aiProviders?.activeCount || 0}/${conn.aiProviders?.totalCount || 6} siap`;
    }

    if (snap.userContext?.profile) {
      const walletEl = document.getElementById("walletAmount");
      if (walletEl)
        walletEl.textContent = formatNumber(
          snap.userContext.profile.pratamaDollars,
        );
    }

    if (snap.userContext?.survival) {
      this.updateVitals(snap.userContext.survival);
    }

    this.renderStatusPills();
    this.renderDbStrip(snap);
    this.renderNotifications(snap);
    this.updateLeaderboard(eco.topHolders || [], eco.source);
    this.updateMusicFromSnapshot(snap.domains?.music || {});
    this.renderChart();
  }

  renderStatusPills() {
    const el = document.getElementById("homeRealtimeText");
    if (!el) return;
    const ping =
      this.state.snapshot?.meta?.pingMs ?? this.state.health?.bot?.ping;
    const online = Boolean(
      this.state.socketConnected || this.state.snapshot || this.state.health,
    );
    document
      .getElementById("homeRealtimePill")
      ?.setAttribute("data-status", online ? "online" : "offline");
    if (!online) {
      el.textContent = this.state.syncing ? "Memuat..." : "Offline";
      return;
    }
    const prefix = this.state.socketConnected ? "Live" : "Online";
    el.textContent =
      ping !== null && ping !== undefined ? `${prefix} · ${ping} ms` : prefix;
  }

  updateTelemetry(data = {}) {
    const pingEl = document.getElementById("statPing");
    const uptimeEl = document.getElementById("statUptime");
    const usersEl = document.getElementById("statUsers");
    const serversEl = document.getElementById("statServers");
    const cpuEl = document.getElementById("statCpu");

    if (pingEl) pingEl.textContent = data.ping ?? "-";
    if (uptimeEl) {
      uptimeEl.textContent =
        data.uptime === null || data.uptime === undefined
          ? "-"
          : formatUptime(data.uptime);
    }
    if (usersEl) {
      if (data.users === null || data.users === undefined) {
        usersEl.textContent = "-";
      } else {
        animateStatNumber(usersEl, data.users, formatNumber);
      }
    }
    if (serversEl) {
      if (data.guilds === null || data.guilds === undefined) {
        serversEl.textContent = "-";
      } else {
        animateStatNumber(serversEl, data.guilds, formatNumber);
      }
    }
    if (cpuEl && data.cpuPercent !== null && data.cpuPercent !== undefined) {
      cpuEl.textContent = String(Math.round(Number(data.cpuPercent) || 0));
    }

    if (
      data.ping !== undefined &&
      data.ping !== null &&
      Array.isArray(this.state.samples)
    ) {
      const nowLabel = new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      this.state.samples.push({
        label: nowLabel,
        ping: Math.max(0, Number(data.ping) || 0),
        ram: Math.max(0, Number(data.ramUsageMB) || 0),
      });
      if (this.state.samples.length > MAX_TELEMETRY_SAMPLES) {
        this.state.samples.shift();
      }
      if (this.state.chartMode !== "plugins") {
        this.renderChart();
      }
    }
  }

  updateVitals(data = {}) {
    const updateVital = (barId, valId, value) => {
      if (
        value === null ||
        value === undefined ||
        !Number.isFinite(Number(value))
      ) {
        return;
      }
      const pct = window.NauraVitalPercent?.clampVitalPercent
        ? window.NauraVitalPercent.clampVitalPercent(value)
        : clampPct(value);
      const bar = document.getElementById(barId);
      const txt = document.getElementById(valId);
      if (bar) bar.style.width = `${pct}%`;
      if (txt) txt.textContent = `${pct}%`;
    };
    updateVital("vitalHp", "vitalHpVal", data.hp);
    updateVital("vitalHydration", "vitalHydrationVal", data.hydration);
    updateVital("vitalSatiation", "vitalSatiationVal", data.satiation);
    updateVital("vitalEnergy", "vitalEnergyVal", data.energy);
  }

  updateLeaderboard(rows = [], source = "supabase-rest") {
    const box = document.getElementById("homeTopLeaderboard");
    if (!box) return;
    if (!Array.isArray(rows) || rows.length === 0) {
      box.innerHTML = `
        <div class="console-empty-state">
          <span>${iconSvg("database", 17)}</span>
          <div>
            <strong>Belum ada papan peringkat ekonomi (${escapeHtml(source || "offline")})</strong><br/>
            Data akan terisi otomatis saat profil pemain tersedia di database.
          </div>
        </div>`;
      return;
    }

    box.innerHTML = rows
      .slice(0, 5)
      .map(
        (u, idx) => `
      <div class="home-leaderboard-row">
        <span class="home-leaderboard-rank">${idx + 1}</span>
        <div style="flex:1; min-width:0">
          <div style="font-weight:700; font-size:13px; color:var(--color-ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis">
            ${escapeHtml(u.label || u.username || "Pengguna")}
          </div>
          <div style="font-size:11px; color:var(--color-ink-faint)">
            Level ${escapeHtml(u.level || 1)} · Bank ${formatNumber(u.bank || 0)} PD
          </div>
        </div>
        <strong style="font-family:var(--font-mono, monospace); font-size:12px; color:var(--color-primary-strong)">
          ${formatNumber(u.pratamaDollars ?? u.nc ?? 0)} PD
        </strong>
      </div>`,
      )
      .join("");

    animateListItems(box, ".home-leaderboard-row");
  }

  updateMusicFromSnapshot(mus = {}) {
    const active =
      Array.isArray(mus.players) && mus.players[0] ? mus.players[0] : null;
    const queue = document.getElementById("overviewPlayerQueue");
    const channel = document.getElementById("overviewPlayerChannel");
    if (queue) {
      queue.textContent = `${formatNumber(mus.playlistsCount || 0)} playlist DB · ${mus.activePlayersCount || 0} player`;
    }
    if (active && active.track) {
      this.updateMusicPlayer({
        guildLabel: active.guildId,
        title: active.track.title,
        author: active.track.author,
        currentTime: Math.floor((active.track.positionMs || 0) / 1000),
        totalTime: Math.floor((active.track.durationMs || 0) / 1000),
        playing: active.isPlaying,
      });
    } else if (channel) {
      channel.textContent = `${mus.connectedNodes || 0}/${mus.totalNodes || 0} Node`;
    }
  }

  updateMusicPlayer(data = {}) {
    const card = document.getElementById("overviewPlayerCard");
    const eyebrow = document.getElementById("overviewPlayerEyebrow");
    const channel = document.getElementById("overviewPlayerChannel");
    const title = document.getElementById("nowPlayingTitle");
    const artist = document.getElementById("nowPlayingArtist");
    const bar = document.getElementById("nowPlayingProgress");
    const cur = document.getElementById("nowPlayingCurrentTime");
    const tot = document.getElementById("nowPlayingTotalTime");

    const playing = Boolean(data.playing || data.isPlaying);
    const trackTitle = data.title || data.currentTrack?.title;
    const trackAuthor = data.author || data.currentTrack?.requester;
    const totalSec =
      data.totalTime !== undefined
        ? Number(data.totalTime)
        : Math.floor((data.currentTrack?.duration || 0) / 1000);
    const curSec =
      data.currentTime !== undefined
        ? Number(data.currentTime)
        : Math.floor((data.currentTrack?.position || 0) / 1000);
    const pct =
      totalSec > 0 ? Math.min(100, Math.round((curSec / totalSec) * 100)) : 0;

    if (card)
      card.setAttribute("data-playing", String(playing && Boolean(trackTitle)));
    if (eyebrow)
      eyebrow.textContent =
        playing && trackTitle ? "Sedang diputar" : "Naura Audio";
    if (channel && data.guildLabel) channel.textContent = data.guildLabel;
    if (title) title.textContent = trackTitle || "Tidak ada pemutaran aktif";
    if (artist) {
      artist.textContent =
        trackAuthor || "Gunakan /music play di Discord atau buka Music Hub";
    }
    if (bar) bar.style.width = `${pct}%`;
    if (cur) cur.textContent = formatClock(curSec);
    if (tot) tot.textContent = formatClock(totalSec);
  }

  renderDbStrip(snap) {
    const strip = document.getElementById("homeDbStrip");
    if (!strip) return;
    const c = snap.connections || {};
    const isSqlite = snap.meta?.primaryDataSource === "sqlite-fallback";
    const cards = [
      {
        name: isSqlite ? "SQLite Local DB" : "PostgreSQL",
        icon: "database",
        ok: isSqlite ? false : Boolean(c.postgres?.online),
        badge: isSqlite
          ? "Fallback"
          : c.postgres?.online
            ? "Aktif"
            : "Terputus",
        meta: isSqlite
          ? "SQLite Fallback"
          : c.postgres?.online
            ? "Sequelize Pool"
            : c.postgres?.error || "Fallback",
      },
      {
        name: "Naura Cloud DB",
        icon: "server",
        ok: Boolean(c.supabase?.reachable),
        badge: c.supabase?.reachable
          ? `HTTP ${c.supabase.httpStatus || 200}`
          : c.supabase?.configured === false
            ? "Standby"
            : "Offline",
        meta: c.supabase?.projectRef || "Cloud REST client",
      },
      {
        name: "Naura Document Store",
        icon: "layers",
        ok: Boolean(c.mongodb?.connected),
        badge: c.mongodb?.connected
          ? "Terhubung"
          : c.mongodb?.state || "disconnected",
        meta: `${c.mongodb?.modelCount || 0} model dokumen`,
      },
      {
        name: "Naura Fast Cache",
        icon: "cpu",
        ok: Boolean(c.redis?.connected),
        badge: c.redis?.connected ? "Aktif" : "Memori Lokal",
        meta: c.redis?.mode || "in_memory_fallback",
      },
      {
        name: "Naura Audio Engine",
        icon: "radio",
        ok: Number(c.lavalink?.connectedNodes || 0) > 0,
        badge: `${c.lavalink?.connectedNodes || 0}/${c.lavalink?.totalNodes || 0} Node`,
        meta: `${c.lavalink?.activePlayers || 0} sesi suara`,
      },
    ];

    strip.innerHTML = cards
      .map(
        (card) => `
      <article class="console-db-card">
        <span class="console-db-card__icon">${iconSvg(card.icon, 16)}</span>
        <div class="console-db-card__body">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <span class="console-db-card__name">${escapeHtml(card.name)}</span>
            <span class="console-badge console-badge--${card.ok ? "ok" : "warn"}">${escapeHtml(card.badge)}</span>
          </div>
          <div class="console-db-card__meta">${escapeHtml(card.meta)}</div>
        </div>
      </article>`,
      )
      .join("");
  }

  renderNotifications(snap) {
    const list = document.getElementById("consoleNotifList");
    if (!list) return;
    const c = snap.connections || {};
    const items = [
      {
        title: `WebSocket Real-Time: ${this.state.socketConnected ? "Terhubung" : "Mode Polling/REST"}`,
        detail: "Memperbarui statistik gateway setiap 3 detik saat aktif",
      },
      {
        title: `PostgreSQL: ${c.postgres?.online ? "Online" : "Terputus"}`,
        detail: c.postgres?.error || "Koneksi relasional utama",
      },
      {
        title: `Naura Cloud DB: ${c.supabase?.reachable ? "Aktif" : "Tidak aktif"}`,
        detail: "Status koneksi data",
      },
      {
        title: `Living AI: ${c.aiProviders?.activeCount || 0}/${c.aiProviders?.totalCount || 6} provider siap`,
        detail: `${snap.plugins?.totalCommands || 0} perintah plugin terindeks`,
      },
    ];
    list.innerHTML = items
      .map(
        (it) => `
      <div style="padding:var(--space-2) 0;border-top:1px solid var(--color-border)">
        <div style="font-size:13px;font-weight:700;color:var(--color-ink)">${escapeHtml(it.title)}</div>
        <div style="font-size:11px;color:var(--color-ink-soft);margin-top:2px">${escapeHtml(it.detail)}</div>
      </div>`,
      )
      .join("");
  }

  getChartSeries() {
    if (this.state.chartMode === "plugins") {
      const cats = this.state.snapshot?.plugins?.categories || [];
      const top = [
        "economy",
        "survival",
        "music",
        "ai",
        "arcade",
        "admin",
        "utility",
      ];
      const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
      return {
        caption: "Distribusi unit plugin per domain utama",
        unit: "unit",
        rows: top.map((id) => {
          const cat = byId[id] || {
            label: id,
            commandsCount: 0,
            subcommandsCount: 0,
          };
          return {
            label:
              id === "admin"
                ? "Admin"
                : id === "ai"
                  ? "AI"
                  : id[0].toUpperCase() + id.slice(1),
            value: (cat.commandsCount || 0) + (cat.subcommandsCount || 0),
            note: `${cat.commandsCount || 0} cmd · ${cat.subcommandsCount || 0} sub`,
          };
        }),
      };
    }

    const samples = this.state.samples;
    const isRam = this.state.chartMode === "ram";
    const fallbackRam = this.state.snapshot?.bot?.memoryMB || 0;
    const fallbackPing = this.state.snapshot?.meta?.pingMs || 0;
    const rows =
      samples.length > 0
        ? samples.map((s) => ({
            label: s.label,
            value: isRam ? s.ram : s.ping,
            note: isRam ? `${s.ram} MB RSS` : `${s.ping} ms WS`,
          }))
        : [
            {
              label: "Saat ini",
              value: isRam ? fallbackRam : fallbackPing,
              note: isRam ? `${fallbackRam} MB RSS` : `${fallbackPing} ms`,
            },
          ];

    return {
      caption: isRam
        ? "Konsumsi memori RSS proses dashboard (MB)"
        : "Latensi WebSocket Gateway secara langsung (ms)",
      unit: isRam ? "MB" : "ms",
      rows,
    };
  }

  renderChart() {
    const svg = document.getElementById("homeChartSvg");
    const valEl = document.getElementById("homeChartSummaryValue");
    const labelEl = document.getElementById("homeChartSummaryLabel");
    const bodyEl = document.getElementById("homeChartTableBody");
    const capEl = document.getElementById("homeChartTableCaption");
    if (!svg) return;

    const { caption, unit, rows } = this.getChartSeries();
    if (!rows || rows.length === 0) return;

    const activeIdx =
      this.state.activeIndex !== null && this.state.activeIndex < rows.length
        ? this.state.activeIndex
        : rows.length - 1;
    const active = rows[activeIdx];

    if (valEl) valEl.textContent = `${formatNumber(active.value)} ${unit}`;
    if (labelEl) labelEl.textContent = `${active.label} · ${active.note}`;
    if (capEl) capEl.textContent = caption;
    if (bodyEl) {
      bodyEl.innerHTML = rows
        .map(
          (r) =>
            `<tr><th scope="row">${escapeHtml(r.label)}</th><td>${formatNumber(r.value)}</td><td>${escapeHtml(r.note)}</td></tr>`,
        )
        .join("");
    }

    const W = 576;
    const H = 220;
    const padL = 44;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxVal = Math.max(
      4,
      Math.ceil(Math.max(...rows.map((r) => r.value)) * 1.2),
    );

    const pts = rows.map((row, idx) => ({
      x:
        padL +
        (rows.length > 1 ? (idx / (rows.length - 1)) * innerW : innerW / 2),
      y: padT + (1 - row.value / maxVal) * innerH,
      row,
      idx,
    }));

    const linePath = pts.reduce((acc, p, idx, arr) => {
      if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = arr[idx - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      return `${acc} C ${cx} ${prev.y.toFixed(1)} ${cx} ${p.y.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }, "");

    svg.replaceChildren();
    const defs = createSvgElement("defs");
    const areaGrad = createSvgElement("linearGradient", {
      id: "home-chart-area",
      x1: "0",
      y1: "0",
      x2: "0",
      y2: "1",
    });
    areaGrad.append(
      createSvgElement("stop", {
        offset: "0%",
        "stop-color": "var(--color-primary)",
        "stop-opacity": "0.28",
      }),
      createSvgElement("stop", {
        offset: "100%",
        "stop-color": "var(--color-primary)",
        "stop-opacity": "0",
      }),
    );
    const strokeGrad = createSvgElement("linearGradient", {
      id: "home-chart-line",
      x1: "0%",
      y1: "0%",
      x2: "100%",
      y2: "0%",
    });
    strokeGrad.append(
      createSvgElement("stop", {
        offset: "0%",
        "stop-color": "var(--color-primary)",
      }),
      createSvgElement("stop", {
        offset: "100%",
        "stop-color": "var(--color-violet)",
      }),
    );
    defs.append(areaGrad, strokeGrad);
    svg.appendChild(defs);

    const gridGroup = createSvgElement("g", {
      stroke: "var(--color-border)",
      "stroke-width": "1",
    });
    for (const frac of [0, 0.5, 1]) {
      const y = padT + (1 - frac) * innerH;
      gridGroup.appendChild(
        createSvgElement("line", {
          x1: padL,
          y1: y.toFixed(1),
          x2: W - padR,
          y2: y.toFixed(1),
        }),
      );
      const t = createSvgElement("text", {
        x: padL - 8,
        y: (y + 4).toFixed(1),
        "text-anchor": "end",
        class: "overview-axis-label",
        fill: "var(--color-ink-faint)",
        stroke: "none",
      });
      t.textContent = String(Math.round(maxVal * frac));
      gridGroup.appendChild(t);
    }
    svg.appendChild(gridGroup);

    const baseY = H - padB;
    if (pts.length > 1) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
      svg.appendChild(
        createSvgElement("path", {
          d: areaPath,
          fill: "url(#home-chart-area)",
        }),
      );
      svg.appendChild(
        createSvgElement("path", {
          d: linePath,
          fill: "none",
          stroke: "url(#home-chart-line)",
          "stroke-width": "2.6",
          "stroke-linecap": "round",
        }),
      );
    }

    const labelStep = pts.length > 5 ? Math.ceil(pts.length / 4) : 1;
    for (const pt of pts) {
      const isSel = pt.idx === activeIdx;
      const showLabel =
        this.state.chartMode === "plugins" ||
        pts.length <= 5 ||
        pt.idx === 0 ||
        pt.idx === pts.length - 1 ||
        (pt.idx % labelStep === 0 && pts.length - 1 - pt.idx >= 2);
      if (showLabel) {
        const lbl = createSvgElement("text", {
          x: pt.x.toFixed(1),
          y: H - 10,
          "text-anchor": "middle",
          class: "overview-axis-label",
          fill: isSel
            ? "var(--color-primary-strong)"
            : "var(--color-ink-faint)",
          "font-weight": isSel ? "700" : "500",
        });
        lbl.textContent = pt.row.label;
        svg.appendChild(lbl);
      }

      svg.appendChild(
        createSvgElement("circle", {
          cx: pt.x.toFixed(1),
          cy: pt.y.toFixed(1),
          r: isSel ? "5" : "3.5",
          fill: isSel ? "var(--color-primary)" : "var(--color-surface)",
          stroke: isSel ? "var(--color-surface)" : "var(--color-primary)",
          "stroke-width": "2.2",
        }),
      );

      const hit = createSvgElement("rect", {
        x: Math.max(padL - 8, pt.x - 24).toFixed(1),
        y: padT,
        width: "48",
        height: innerH + padB,
        fill: "transparent",
        style: "cursor:pointer",
      });
      hit.addEventListener("mouseenter", () => {
        this.state.activeIndex = pt.idx;
        this.renderChart();
      });
      svg.appendChild(hit);
    }
  }
}

if (typeof document !== "undefined") {
  const boot = () => {
    window.indexPage = new IndexPage();
    window.indexPage.init();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      boot();
    });
  } else {
    boot();
  }
}
