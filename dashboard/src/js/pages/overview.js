import { iconSvg } from "../icons/lucide.js";
import { initNauraMotion, animateViewSwap } from "../motionEngine.js";

const FORMAT_ID = new Intl.NumberFormat("id-ID");
const SVG_NS = "http://www.w3.org/2000/svg";
const STORAGE_MODULES_KEY = "naura_console_modules_v1";
const STORAGE_THEME_KEY = "naura_console_theme_v1";
const VALID_VIEWS = new Set([
  "overview",
  "economy",
  "survival",
  "music",
  "ai",
  "arcade",
  "moderation",
  "utility",
]);

const VIEW_HEADERS = {
  overview: {
    pill: "Konsol Mandiri",
    title: "Ringkasan Konsol Naura",
    subtitle:
      "Pemantauan langsung modul plugin repository dan database polyglot.",
  },
  economy: {
    pill: "plugin/economy",
    title: "Ekonomi & Pasar",
    subtitle:
      "Saldo Pratama Dollars, perbendaharaan server, aset kripto, dan lelang.",
  },
  survival: {
    pill: "plugin/survival",
    title: "Survival Wilds & RPG",
    subtitle:
      "Petualang Sukamaju, World Boss, Klan guild, dan katalog item permainan.",
  },
  music: {
    pill: "plugin/music",
    title: "Musik & Engine Audio",
    subtitle:
      "Status node Naura Audio, sesi pemutar aktif, dan playlist pengguna di DB.",
  },
  ai: {
    pill: "plugin/ai",
    title: "Naura AI Ensemble",
    subtitle: "Kesiapan provider Naura AI, sintesis suara, dan memori arsip.",
  },
  arcade: {
    pill: "plugin/arcade & leveling",
    title: "Arcade & Rank Komunitas",
    subtitle:
      "Katalog minigame MP, papan duel MMR, serta statistik leveling XP.",
  },
  moderation: {
    pill: "plugin/admin & modmail",
    title: "Moderasi, Tiket & Giveaway",
    subtitle:
      "Konfigurasi guild, catatan warn/strike, tiket dukungan, ModMail, dan giveaway.",
  },
  utility: {
    pill: "plugin/* & polyglot DB",
    title: "Inventaris Plugin & Infrastruktur DB",
    subtitle:
      "Daftar lengkap direktori plugin, subcommand, dan diagnostik koneksi database.",
  },
};

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatNumber(n) {
  return FORMAT_ID.format(Math.max(0, Math.round(Number(n) || 0)));
}

function formatClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatMsClock(ms) {
  return formatClock(Math.floor((Number(ms) || 0) / 1000));
}

function formatUptime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j`;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins}m`;
}

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) {
      el.setAttribute(key, String(value));
    }
  }
  return el;
}

function badgeHtml(text, tone = "neutral") {
  return `<span class="console-badge console-badge--${tone}">${escapeHtml(text)}</span>`;
}

class NauraStandaloneConsole {
  constructor() {
    this.state = {
      view: "overview",
      theme: "light",
      drawerOpen: false,
      notifOpen: false,
      unreadNotifs: true,
      chartMode: "commands",
      activeIndex: null,
      searchQuery: "",
      authenticated: false,
      user: null,
      snapshot: null,
      health: null,
      moduleToggles: {},
      syncing: false,
      loadError: null,
    };
  }

  init() {
    this.initTheme();
    this.hydrateStaticIcons();
    this.loadSavedModules();
    this.bindThemeToggle();
    this.bindNavigationEvents();
    this.bindDrawerEvents();
    this.bindSearchEvents();
    this.bindNotificationEvents();
    this.bindRangeButtons();
    this.bindSyncButton();
    this.bindModuleListEvents();
    this.bindAvatarPopoverShortcut();

    this.applyViewFromHash();
    this.syncBackend(false);
    initNauraMotion({ page: "overview" });
  }

  initTheme() {
    let saved = "light";
    try {
      const stored = localStorage.getItem(STORAGE_THEME_KEY);
      if (stored === "dark" || stored === "light") {
        saved = stored;
      } else if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        saved = "dark";
      }
    } catch {
      saved = "light";
    }
    this.applyTheme(saved, false);
  }

  applyTheme(theme, persist = true) {
    const next = theme === "dark" ? "dark" : "light";
    this.state.theme = next;
    document.documentElement.setAttribute("data-theme", next);

    const metaTheme = document.getElementById("metaThemeColor");
    if (metaTheme) {
      metaTheme.setAttribute(
        "content",
        next === "dark" ? "#110d14" : "#f7f4f8",
      );
    }

    const btn = document.getElementById("consoleThemeBtn");
    const icon = document.getElementById("consoleThemeIcon");
    const text = document.getElementById("consoleThemeText");
    if (btn) {
      btn.setAttribute("aria-pressed", String(next === "dark"));
      btn.setAttribute(
        "aria-label",
        next === "dark" ? "Aktifkan mode terang" : "Aktifkan mode malam",
      );
    }
    if (icon) {
      icon.innerHTML = iconSvg(next === "dark" ? "sun" : "moon", 15);
    }
    if (text) {
      text.textContent = next === "dark" ? "Mode Terang" : "Mode Malam";
    }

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

  bindThemeToggle() {
    const btn = document.getElementById("consoleThemeBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const next = this.state.theme === "dark" ? "light" : "dark";
      this.applyTheme(next, true);
    });
  }

  hydrateStaticIcons() {
    document.querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      const size = Number(el.getAttribute("data-size") || "16");
      el.innerHTML = iconSvg(name, size);
    });
  }

  loadSavedModules() {
    try {
      const raw = localStorage.getItem(STORAGE_MODULES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        this.state.moduleToggles = parsed;
      }
    } catch {
      this.state.moduleToggles = {};
    }
  }

  saveSavedModules() {
    try {
      localStorage.setItem(
        STORAGE_MODULES_KEY,
        JSON.stringify(this.state.moduleToggles),
      );
    } catch {
      // Ignore storage error
    }
  }

  parseHashView() {
    const clean = String(window.location.hash || "#overview")
      .replace(/^#\/?/, "")
      .trim()
      .toLowerCase();
    return VALID_VIEWS.has(clean) ? clean : "overview";
  }

  applyViewFromHash() {
    this.switchView(this.parseHashView(), false);
  }

  switchView(viewId, updateHash = true) {
    const nextView = VALID_VIEWS.has(viewId) ? viewId : "overview";
    this.state.view = nextView;
    this.state.activeIndex = null;

    if (updateHash && window.location.hash !== `#${nextView}`) {
      window.location.hash = `#${nextView}`;
    }

    document
      .querySelectorAll(".bot-console__nav-link[data-nav-view]")
      .forEach((link) => {
        const target = link.getAttribute("data-nav-view");
        if (target === nextView) {
          link.setAttribute("aria-current", "page");
        } else {
          link.removeAttribute("aria-current");
        }
      });

    const headerMeta = VIEW_HEADERS[nextView] || VIEW_HEADERS.overview;
    const pillEl = document.getElementById("overviewGuildPill");
    const titleEl = document.getElementById("overviewHeroTitle");
    const subEl = document.getElementById("overviewSubtitle");
    if (pillEl) pillEl.textContent = headerMeta.pill;
    if (titleEl) titleEl.textContent = headerMeta.title;
    if (subEl && nextView !== "overview") {
      subEl.textContent = headerMeta.subtitle;
    }

    const overviewEl = document.getElementById("viewOverview");
    const domainEl = document.getElementById("viewDomainHost");
    if (nextView === "overview") {
      if (overviewEl) overviewEl.hidden = false;
      if (domainEl) domainEl.hidden = true;
      this.renderOverview();
      animateViewSwap(overviewEl);
    } else {
      if (overviewEl) overviewEl.hidden = true;
      if (domainEl) domainEl.hidden = false;
      this.renderDomainView(nextView);
      animateViewSwap(domainEl);
    }

    if (window.innerWidth < 1024) {
      this.setDrawerOpen(false);
    }
  }

  bindNavigationEvents() {
    document.addEventListener("click", (ev) => {
      const navTrigger = ev.target.closest("[data-nav-view]");
      if (!navTrigger) return;
      const viewTarget = navTrigger.getAttribute("data-nav-view");
      if (!VALID_VIEWS.has(viewTarget)) return;
      ev.preventDefault();
      this.switchView(viewTarget, true);
    });

    window.addEventListener("hashchange", () => {
      this.applyViewFromHash();
    });
  }

  setDrawerOpen(next) {
    const wasOpen = this.state.drawerOpen;
    this.state.drawerOpen = Boolean(next);
    const sidebar = document.getElementById("consoleSidebar");
    const scrim = document.getElementById("consoleScrim");
    const menuBtn = document.getElementById("consoleMenuBtn");
    const val = String(this.state.drawerOpen);
    if (sidebar) sidebar.setAttribute("data-open", val);
    if (scrim) scrim.setAttribute("data-open", val);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", val);
    const mainColumn = menuBtn?.closest(".bot-console__main-col");
    if (mainColumn) mainColumn.inert = this.state.drawerOpen;
    if (this.state.drawerOpen) {
      document.getElementById("consoleCloseBtn")?.focus();
    } else if (wasOpen && menuBtn?.offsetWidth) {
      menuBtn.focus();
    }
  }

  bindDrawerEvents() {
    const menuBtn = document.getElementById("consoleMenuBtn");
    const scrim = document.getElementById("consoleScrim");
    if (menuBtn) {
      menuBtn.addEventListener("click", () =>
        this.setDrawerOpen(!this.state.drawerOpen),
      );
    }
    if (scrim) {
      scrim.addEventListener("click", () => this.setDrawerOpen(false));
    }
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

  bindSearchEvents() {
    const searchInput = document.getElementById("consoleSearchInput");
    if (!searchInput) return;

    searchInput.addEventListener("input", () => {
      this.state.searchQuery = searchInput.value.trim().toLowerCase();
      if (this.state.view === "overview") {
        this.applyOverviewFilters();
      } else {
        this.renderDomainView(this.state.view);
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (
        ev.key === "/" &&
        !ev.ctrlKey &&
        !ev.metaKey &&
        !ev.altKey &&
        document.activeElement &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement.tagName,
        )
      ) {
        ev.preventDefault();
        searchInput.focus();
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
        this.state.unreadNotifs = false;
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

  bindAvatarPopoverShortcut() {
    const avatarBtn = document.getElementById("consoleAvatarBtn");
    if (!avatarBtn) return;
    avatarBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.setNotifOpen(!this.state.notifOpen);
    });
  }

  bindRangeButtons() {
    const group = document.getElementById("overviewRangeGroup");
    if (!group) return;
    group.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-range]");
      if (!btn) return;
      const mode = btn.getAttribute("data-range");
      if (!mode) return;
      this.state.chartMode = mode;
      this.state.activeIndex = null;
      group.querySelectorAll("button[data-range]").forEach((el) => {
        el.setAttribute("aria-pressed", String(el === btn));
      });
      this.renderChart();
    });
  }

  bindSyncButton() {
    const syncBtn = document.getElementById("overviewSyncBtn");
    if (!syncBtn) return;
    syncBtn.addEventListener("click", () => this.syncBackend(true));
  }

  bindModuleListEvents() {
    const list = document.getElementById("overviewModulesList");
    if (!list) return;
    list.addEventListener("change", (ev) => {
      const input = ev.target.closest("input[data-module-id]");
      if (!input) return;
      const modId = input.getAttribute("data-module-id");
      const enabled = Boolean(input.checked);
      this.state.moduleToggles[modId] = enabled;
      this.saveSavedModules();
      this.renderModules();
    });
  }

  async syncBackend(forceRefresh = false) {
    if (this.state.syncing) return;
    this.state.syncing = true;
    this.state.loadError = null;

    const icon = document.getElementById("overviewSyncIcon");
    const label = document.getElementById("overviewSyncLabel");
    if (icon) icon.classList.add("is-spinning");
    if (label) label.textContent = "Menyinkronkan...";

    try {
      const snapshotUrl = forceRefresh
        ? "/api/console/owner-snapshot?refresh=1"
        : "/api/console/owner-snapshot";
      const [authRes, healthRes, snapRes] = await Promise.all([
        fetch("/auth/status", { credentials: "same-origin" }).then((r) =>
          r.ok ? r.json() : null,
        ),
        fetch("/api/health", { credentials: "same-origin" }).then((r) =>
          r.ok ? r.json() : null,
        ),
        fetch(snapshotUrl, { credentials: "same-origin" }).then((r) =>
          r.ok ? r.json() : null,
        ),
      ]);

      if (authRes) {
        this.state.authenticated = Boolean(authRes.authenticated);
        this.state.user = authRes.user || null;
      }
      if (healthRes) {
        this.state.health = healthRes;
      }
      if (snapRes && snapRes.success && snapRes.data) {
        this.state.snapshot = snapRes.data;
      } else {
        this.state.loadError = "Endpoint snapshot mengembalikan status gagal.";
      }
    } catch {
      this.state.loadError = "Gagal menghubungi server API konsol.";
    } finally {
      this.state.syncing = false;
      if (icon) icon.classList.remove("is-spinning");
      if (label) label.textContent = "Segarkan DB";
      this.renderChrome();
      if (this.state.view === "overview") {
        this.renderOverview();
      } else {
        this.renderDomainView(this.state.view);
      }
    }
  }

  renderChrome() {
    const snap = this.state.snapshot;
    const authUser = this.state.user;

    const avatarText = document.getElementById("consoleAvatarText");
    if (avatarText && authUser && authUser.username) {
      avatarText.textContent = String(authUser.username)
        .slice(0, 2)
        .toUpperCase();
    }

    const onlineText = document.getElementById("consoleOnlineText");
    const online = Boolean(snap || this.state.health);
    document
      .getElementById("consoleOnlinePill")
      ?.setAttribute("data-status", online ? "online" : "offline");
    if (onlineText && !snap)
      onlineText.textContent = online ? "Online" : "Offline";
    const shardTitle = document.getElementById("sidebarShardTitle");
    const shardDesc = document.getElementById("sidebarShardDesc");
    const updatedLabel = document.getElementById("overviewUpdatedLabel");
    const subtitleEl = document.getElementById("overviewSubtitle");

    if (snap) {
      const sourceLabelMap = {
        postgres: "PostgreSQL Aktif",
        sqlite: "SQLite Fallback",
        "supabase-rest": "Naura Cloud DB Aktif",
        offline: "DB Offline",
      };
      const sourceText =
        sourceLabelMap[snap.meta.primaryDataSource] ||
        snap.meta.primaryDataSource;

      if (onlineText) {
        onlineText.textContent =
          snap.meta.pingMs !== null
            ? `Online · ${snap.meta.pingMs} ms`
            : "Online";
      }
      if (shardTitle) {
        shardTitle.textContent = `${sourceText}`;
      }
      if (shardDesc) {
        const pgState = snap.connections.postgres.online
          ? "PG siap"
          : "PG terputus";
        const supaState = snap.connections.supabase.reachable
          ? "REST 200"
          : "REST off";
        shardDesc.textContent = `${snap.bot.shards} shard · Uptime ${formatUptime(snap.meta.uptimeSeconds)} · ${pgState}, ${supaState}`;
      }
      if (updatedLabel) {
        updatedLabel.textContent = `Sumber utama: ${sourceText}`;
      }
      if (subtitleEl && this.state.view === "overview") {
        subtitleEl.textContent = `Mengelola ${snap.plugins.totalCategories} kategori plugin (${snap.plugins.totalCommands} perintah, ${snap.plugins.totalSubcommands} subcommand) di ${snap.bot.guilds} server.`;
      }

      this.renderSidebarBadges(snap);
      this.renderNotificationPopover(snap);
    }
  }

  renderSidebarBadges(snap) {
    const domains = snap.domains || {};
    const eco = domains.economy || {};
    const srv = domains.survival || {};
    const mus = domains.music || {};
    const ai = domains.ai || {};
    const arc = domains.arcade || {};
    const mod = domains.moderation || {};

    const setBadge = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(text);
    };

    setBadge("navBadgeEconomy", formatNumber(eco.profilesCount || 0));
    setBadge("navBadgeSurvival", formatNumber(srv.adventurersCount || 0));
    setBadge("navBadgeMusic", formatNumber(mus.playlistsCount || 0));
    setBadge(
      "navBadgeAi",
      `${ai.activeProvidersCount || 0}/${ai.totalProvidersCount || 6}`,
    );
    setBadge("navBadgeArcade", `${arc.gamesCatalogCount || 0} game`);
    setBadge(
      "navBadgeModeration",
      formatNumber((mod.warnsCount || 0) + (mod.ticketsCount || 0)),
    );
    setBadge("navBadgeUtility", `${snap.plugins.totalCategories}`);
  }

  renderNotificationPopover(snap) {
    const list = document.getElementById("consoleNotifList");
    if (!list) return;
    const conn = snap.connections;
    const items = [
      {
        title: conn.postgres.online
          ? "PostgreSQL Sequelize terhubung"
          : "PostgreSQL Sequelize terputus",
        detail: conn.postgres.error || `State: ${conn.postgres.state}`,
      },
      {
        title: conn.supabase.reachable
          ? `Naura Cloud DB (${conn.supabase.projectRef || "aktif"}) HTTP ${conn.supabase.httpStatus || 200}`
          : "Naura Cloud DB tidak terjangkau",
        detail: snap.meta.serviceRoleConfigured
          ? "Service role aktif"
          : "Menggunakan kunci anon publik (tabel RLS kosong/0 terbaca)",
      },
      {
        title: `Naura Document Store: ${conn.mongodb.state}`,
        detail: `${conn.mongodb.modelCount} skema dokumen terdaftar`,
      },
      {
        title: `Living AI Ensemble: ${Number(conn.aiProviders.activeCount) || 0}/${Number(conn.aiProviders.totalCount) || 0} provider siap`,
        detail:
          conn.aiProviders.providers
            .filter((p) => p.configured)
            .map((p) => p.name)
            .join(", ") || "Belum ada API key AI terkonfigurasi",
      },
    ];

    list.innerHTML = items
      .map(
        (it) => `
        <div style="padding: var(--space-2) 0; border-top: 1px solid var(--color-border)">
          <div style="font-size: 13px; font-weight: 700; color: var(--color-ink)">${escapeHtml(it.title)}</div>
          <div style="font-size: 11px; color: var(--color-ink-soft); margin-top: 2px">${escapeHtml(it.detail)}</div>
        </div>`,
      )
      .join("");
  }

  renderOverview() {
    const snap = this.state.snapshot;
    if (!snap) {
      const strip = document.getElementById("overviewDbStrip");
      if (strip) {
        strip.innerHTML = this.state.loadError
          ? `<div class="console-empty-state" style="grid-column: 1 / -1"><span>${iconSvg("alert-circle", 18)}</span><div><strong>${escapeHtml(this.state.loadError)}</strong><br/>Klik tombol Segarkan DB untuk mencoba ulang.</div></div>`
          : `<div class="console-empty-state" style="grid-column: 1 / -1"><span>${iconSvg("refresh-cw", 18)}</span><div>Memuat status Naura Cloud DB, Naura Document Store, Cache, dan plugin repository...</div></div>`;
      }
      return;
    }

    this.renderOverviewStats(snap);
    this.renderDbStrip(snap);
    this.renderChart();
    this.renderModules();
    this.renderActivities(snap);
    this.renderMusicCard(snap);
    this.applyOverviewFilters();
  }

  renderOverviewStats(snap) {
    const eco = snap.domains.economy || {};
    const srv = snap.domains.survival || {};
    const arc = snap.domains.arcade || {};
    const ai = snap.domains.ai || {};
    const mod = snap.domains.moderation || {};

    const totalProfiles =
      (eco.profilesCount || 0) +
      (srv.adventurersCount || 0) +
      (arc.levelingUsersCount || 0);

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setEl("statProfilesValue", formatNumber(totalProfiles));
    setEl(
      "statProfilesTrendText",
      `${eco.source || "offline"} · ${formatNumber(eco.profilesCount || 0)} ekonomi`,
    );

    setEl("statPluginsValue", formatNumber(snap.plugins.totalCommands || 0));
    setEl("statPluginsTrendText", `${snap.plugins.totalCategories} kategori`);
    setEl("statPluginsNote", `${snap.plugins.totalSubcommands} subcommand`);

    setEl(
      "statAiValue",
      `${ai.activeProvidersCount || 0} / ${ai.totalProvidersCount || 6}`,
    );
    setEl("statAiTrendText", "Provider terkonfigurasi");
    setEl("statAiNote", `${formatNumber(ai.chatHistoryCount || 0)} log chat`);

    const modEvents =
      (mod.warnsCount || 0) +
      (mod.strikesCount || 0) +
      (mod.ticketsCount || 0) +
      (mod.modmailCount || 0);
    setEl("statModValue", formatNumber(modEvents));
    setEl(
      "statModTrendText",
      `${formatNumber(mod.guildSettingsCount || 0)} guild · ${formatNumber(mod.giveawaysCount || 0)} giveaway`,
    );
  }

  renderDbStrip(snap) {
    const strip = document.getElementById("overviewDbStrip");
    if (!strip) return;
    const c = snap.connections;
    const cards = [
      {
        name: "PostgreSQL (Sequelize)",
        icon: "database",
        ok: c.postgres.online,
        status: c.postgres.online ? "Aktif" : "Terputus",
        meta: c.postgres.online
          ? `Dialect: ${c.postgres.dialect}`
          : c.postgres.error || "Mode fallback",
      },
      {
        name: "Naura Cloud DB",
        icon: "server",
        ok: c.supabase.reachable,
        status: c.supabase.reachable
          ? `HTTP ${c.supabase.httpStatus || 200}`
          : "Offline",
        meta: c.supabase.projectRef
          ? `Ref ${c.supabase.projectRef}`
          : "Tidak terkonfigurasi",
      },
      {
        name: "Naura Document Store",
        icon: "layers",
        ok: c.mongodb.connected,
        status: c.mongodb.connected ? "Terhubung" : c.mongodb.state,
        meta: `${c.mongodb.modelCount} model dokumen`,
      },
      {
        name: "Naura Fast Cache",
        icon: "cpu",
        ok: c.redis.connected,
        status: c.redis.connected ? "Cache Aktif" : "Memori Lokal",
        meta: c.redis.mode,
      },
      {
        name: "Naura Audio Engine",
        icon: "radio",
        ok: c.lavalink.connectedNodes > 0,
        status: `${Number(c.lavalink.connectedNodes) || 0}/${Number(c.lavalink.totalNodes) || 0} Node`,
        meta: `${Number(c.lavalink.activePlayers) || 0} pemutar aktif`,
      },
    ];

    strip.innerHTML = cards
      .map(
        (card) => `
      <article class="console-db-card">
        <span class="console-db-card__icon">${iconSvg(card.icon, 16)}</span>
        <div class="console-db-card__body">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px">
            <span class="console-db-card__name">${escapeHtml(card.name)}</span>
            ${badgeHtml(card.status, card.ok ? "ok" : "warn")}
          </div>
          <div class="console-db-card__meta">${escapeHtml(card.meta)}</div>
        </div>
      </article>`,
      )
      .join("");
  }

  getChartRows() {
    const snap = this.state.snapshot;
    if (!snap) return [];

    const cats = snap.plugins.categories || [];
    const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
    const d = snap.domains;

    const groups = [
      {
        key: "economy",
        label: "Ekonomi",
        commands:
          (byId.economy?.commandsCount || 0) +
          (byId.economy?.subcommandsCount || 0),
        subcommands: byId.economy?.subcommandsCount || 0,
        dbRows:
          (d.economy.profilesCount || 0) +
          (d.economy.cryptoAssets?.length || 0) +
          (d.economy.auctionsCount || 0),
      },
      {
        key: "survival",
        label: "Survival",
        commands:
          (byId.survival?.commandsCount || 0) +
          (byId.survival?.subcommandsCount || 0),
        subcommands: byId.survival?.subcommandsCount || 0,
        dbRows:
          (d.survival.adventurersCount || 0) +
          (d.survival.clansCount || 0) +
          (d.survival.worldBosses?.length || 0),
      },
      {
        key: "music",
        label: "Musik",
        commands:
          (byId.music?.commandsCount || 0) +
          (byId.music?.subcommandsCount || 0),
        subcommands: byId.music?.subcommandsCount || 0,
        dbRows:
          (d.music.playlistsCount || 0) + (d.music.activePlayersCount || 0),
      },
      {
        key: "ai",
        label: "AI",
        commands:
          (byId.ai?.commandsCount || 0) + (byId.ai?.subcommandsCount || 0),
        subcommands: byId.ai?.subcommandsCount || 0,
        dbRows: (d.ai.chatHistoryCount || 0) + (d.ai.memoryCount || 0),
      },
      {
        key: "arcade",
        label: "Arcade",
        commands:
          (byId.arcade?.commandsCount || 0) +
          (byId.arcade?.subcommandsCount || 0) +
          (byId.leveling?.commandsCount || 0),
        subcommands: byId.arcade?.subcommandsCount || 0,
        dbRows:
          (d.arcade.duelRecordsCount || 0) + (d.arcade.levelingUsersCount || 0),
      },
      {
        key: "moderation",
        label: "Admin",
        commands:
          (byId.admin?.commandsCount || 0) +
          (byId.admin?.subcommandsCount || 0) +
          (byId.modmail?.commandsCount || 0),
        subcommands: byId.admin?.subcommandsCount || 0,
        dbRows:
          (d.moderation.warnsCount || 0) +
          (d.moderation.ticketsCount || 0) +
          (d.moderation.guildSettingsCount || 0),
      },
      {
        key: "utility",
        label: "Utilitas",
        commands:
          (byId.utility?.commandsCount || 0) +
          (byId.core?.commandsCount || 0) +
          (byId.core?.subcommandsCount || 0) +
          (byId.card?.commandsCount || 0) +
          (byId.premium?.commandsCount || 0) +
          (byId.naura?.commandsCount || 0) +
          (byId.owner?.commandsCount || 0),
        subcommands: byId.core?.subcommandsCount || 0,
        dbRows:
          (d.utility.achievementsUsersCount || 0) +
          (d.utility.questsCount || 0) +
          (d.utility.remindersCount || 0),
      },
    ];

    return groups.map((g) => ({
      ...g,
      value:
        this.state.chartMode === "database"
          ? g.dbRows
          : this.state.chartMode === "subcommands"
            ? g.subcommands
            : g.commands,
    }));
  }

  renderChart() {
    const svg = document.getElementById("overviewChartSvg");
    const subtitleEl = document.getElementById("overviewChartSubtitle");
    const summaryValueEl = document.getElementById("overviewChartSummaryValue");
    const summaryLabelEl = document.getElementById("overviewChartSummaryLabel");
    const summaryTrendTextEl = document.getElementById(
      "overviewChartSummaryTrendText",
    );
    const tableBody = document.getElementById("overviewChartTableBody");
    const tableCaption = document.getElementById("overviewChartTableCaption");
    if (!svg) return;

    const rows = this.getChartRows();
    if (rows.length === 0) return;

    const modeCaption =
      this.state.chartMode === "database"
        ? "Jumlah rekaman database aktif per domain"
        : this.state.chartMode === "subcommands"
          ? "Distribusi subcommand per domain plugin"
          : "Total unit perintah dan subcommand per domain";

    const sumValues = rows.reduce((acc, r) => acc + r.value, 0);
    const activeIndex =
      this.state.activeIndex !== null && this.state.activeIndex < rows.length
        ? this.state.activeIndex
        : rows.reduce(
            (bestIdx, r, idx, arr) =>
              r.value > arr[bestIdx].value ? idx : bestIdx,
            0,
          );
    const activeRow = rows[activeIndex] || rows[0];

    if (subtitleEl) {
      subtitleEl.textContent = `${formatNumber(sumValues)} total · ${modeCaption}`;
    }
    if (summaryValueEl) {
      summaryValueEl.textContent = formatNumber(activeRow.value);
    }
    if (summaryLabelEl) {
      summaryLabelEl.textContent =
        this.state.chartMode === "database"
          ? `rekaman DB di ${activeRow.label}`
          : `unit di domain ${activeRow.label}`;
    }
    if (summaryTrendTextEl) {
      summaryTrendTextEl.textContent =
        this.state.chartMode === "database"
          ? `Sumber: ${this.state.snapshot?.meta?.primaryDataSource || "database"}`
          : `${activeRow.subcommands} subcommand`;
    }
    if (tableCaption) {
      tableCaption.textContent = modeCaption;
    }
    if (tableBody) {
      tableBody.innerHTML = rows
        .map(
          (r) => `
        <tr>
          <th scope="row">${escapeHtml(r.label)}</th>
          <td>${escapeHtml(formatNumber(r.value))}</td>
          <td>${escapeHtml(formatNumber(r.subcommands))}</td>
        </tr>`,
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
    const rawMax = Math.max(...rows.map((r) => r.value));
    const ceilVal = rawMax > 0 ? Math.ceil(rawMax * 1.15) : 10;
    const gridMax = Math.max(4, ceilVal);

    const pts = rows.map((row, idx) => {
      const x =
        padL +
        (rows.length > 1 ? (idx / (rows.length - 1)) * innerW : innerW / 2);
      const y = padT + (1 - row.value / gridMax) * innerH;
      return { x, y, row, index: idx };
    });

    const linePath = pts.reduce((acc, p, idx, arr) => {
      if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = arr[idx - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      return `${acc} C ${cx} ${prev.y.toFixed(1)} ${cx} ${p.y.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }, "");

    const last = pts[pts.length - 1];
    const first = pts[0];
    const baseY = H - padB;
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;

    svg.replaceChildren();
    const defs = createSvgElement("defs");
    const areaGrad = createSvgElement("linearGradient", {
      id: "console-chart-area",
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
      id: "console-chart-line",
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
    for (const frac of [0, 0.33, 0.67, 1]) {
      const y = padT + (1 - frac) * innerH;
      const tickVal = Math.round(gridMax * frac);
      gridGroup.appendChild(
        createSvgElement("line", {
          x1: padL,
          y1: y.toFixed(1),
          x2: W - padR,
          y2: y.toFixed(1),
        }),
      );
      const tickLabel = createSvgElement("text", {
        x: padL - 8,
        y: (y + 4).toFixed(1),
        "text-anchor": "end",
        class: "overview-axis-label",
        fill: "var(--color-ink-faint)",
        stroke: "none",
      });
      tickLabel.textContent = String(tickVal);
      gridGroup.appendChild(tickLabel);
    }
    svg.appendChild(gridGroup);

    svg.appendChild(
      createSvgElement("path", {
        d: areaPath,
        fill: "url(#console-chart-area)",
      }),
    );
    svg.appendChild(
      createSvgElement("path", {
        d: linePath,
        fill: "none",
        stroke: "url(#console-chart-line)",
        "stroke-width": "2.6",
        "stroke-linecap": "round",
      }),
    );

    const activePt = pts[activeIndex];
    if (activePt) {
      svg.appendChild(
        createSvgElement("line", {
          x1: activePt.x.toFixed(1),
          y1: padT,
          x2: activePt.x.toFixed(1),
          y2: baseY,
          stroke: "var(--color-pink-300)",
          "stroke-width": "1",
          "stroke-dasharray": "3 3",
        }),
      );
    }

    for (const pt of pts) {
      const isSelected = pt.index === activeIndex;
      const xLabel = createSvgElement("text", {
        x: pt.x.toFixed(1),
        y: H - 10,
        "text-anchor": "middle",
        class: "overview-axis-label",
        fill: isSelected
          ? "var(--color-primary-strong)"
          : "var(--color-ink-faint)",
        "font-weight": isSelected ? "700" : "500",
      });
      xLabel.textContent = pt.row.label;
      svg.appendChild(xLabel);

      if (isSelected) {
        svg.appendChild(
          createSvgElement("circle", {
            cx: pt.x.toFixed(1),
            cy: pt.y.toFixed(1),
            r: "8",
            fill: "var(--color-primary)",
            opacity: "0.18",
          }),
        );
      }

      svg.appendChild(
        createSvgElement("circle", {
          cx: pt.x.toFixed(1),
          cy: pt.y.toFixed(1),
          r: isSelected ? "4.6" : "3.4",
          fill: isSelected ? "var(--color-primary)" : "var(--color-surface)",
          stroke: isSelected ? "var(--color-surface)" : "var(--color-primary)",
          "stroke-width": "2.2",
        }),
      );

      const hit = createSvgElement("rect", {
        x: Math.max(padL - 8, pt.x - 24).toFixed(1),
        y: padT,
        width: "48",
        height: innerH + padB,
        fill: "transparent",
        style: "cursor: pointer",
        tabindex: "0",
        role: "button",
        "aria-label": `${pt.row.label}: ${formatNumber(pt.row.value)}`,
      });
      const selectPoint = () => {
        this.state.activeIndex = pt.index;
        this.renderChart();
      };
      hit.addEventListener("mouseenter", selectPoint);
      hit.addEventListener("click", selectPoint);
      hit.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          selectPoint();
        }
      });
      svg.appendChild(hit);
    }

    if (activePt) {
      const tipText = `${activePt.row.label}: ${formatNumber(activePt.row.value)}`;
      const boxW = Math.max(94, tipText.length * 7.2 + 20);
      const tipX = Math.min(
        Math.max(activePt.x - boxW / 2, padL),
        W - padR - boxW,
      );
      const tipY = Math.max(4, activePt.y - 36);
      const g = createSvgElement("g", { style: "pointer-events: none" });
      g.appendChild(
        createSvgElement("rect", {
          x: tipX.toFixed(1),
          y: tipY.toFixed(1),
          width: boxW.toFixed(1),
          height: "24",
          rx: "7",
          fill: "var(--color-ink)",
        }),
      );
      const t = createSvgElement("text", {
        x: (tipX + boxW / 2).toFixed(1),
        y: (tipY + 16).toFixed(1),
        "text-anchor": "middle",
        class: "overview-tooltip-text",
        fill: "var(--color-surface)",
        "font-weight": "700",
      });
      t.textContent = tipText;
      g.appendChild(t);
      svg.appendChild(g);
    }
  }

  getPluginModuleEntries() {
    const snap = this.state.snapshot;
    if (!snap || !snap.plugins || !Array.isArray(snap.plugins.categories))
      return [];
    const featuredIds = [
      "economy",
      "survival",
      "music",
      "ai",
      "arcade",
      "admin",
      "leveling",
      "utility",
    ];
    return featuredIds
      .map((id) => snap.plugins.categories.find((c) => c.id === id))
      .filter(Boolean)
      .map((cat) => {
        const savedVal = this.state.moduleToggles[cat.id];
        const enabled = typeof savedVal === "boolean" ? savedVal : true;
        return {
          id: cat.id,
          name: cat.label,
          note: `${cat.commandsCount} cmd · ${cat.subcommandsCount} sub · ${cat.description}`,
          enabled,
        };
      });
  }

  renderModules() {
    const list = document.getElementById("overviewModulesList");
    const countLabel = document.getElementById("overviewModulesCount");
    if (!list) return;

    const modules = this.getPluginModuleEntries();
    const activeCount = modules.filter((m) => m.enabled).length;
    if (countLabel) {
      countLabel.textContent = `${activeCount} dari ${modules.length} modul domain dipantau`;
    }

    list.innerHTML = modules
      .map((mod) => {
        const inputId = `moduleSwitch_${escapeHtml(mod.id)}`;
        const stateText = mod.enabled ? "Aktif" : "Jeda";
        return `
        <div
          class="module-switch__row"
          data-module-row
          data-filter-text="${escapeHtml(`${mod.name} ${mod.note}`.toLowerCase())}"
        >
          <input
            type="checkbox"
            id="${inputId}"
            class="module-switch__input sr-only"
            data-module-id="${escapeHtml(mod.id)}"
            ${mod.enabled ? "checked" : ""}
          />
          <label for="${inputId}" class="module-switch__label">
            <span class="module-switch__track" aria-hidden="true">
              <span class="module-switch__thumb"></span>
            </span>
            <span class="module-switch__text">
              <span class="module-switch__name">${escapeHtml(mod.name)}</span>
              <span class="module-switch__note">${escapeHtml(mod.note)}</span>
            </span>
          </label>
          <span class="module-switch__state" data-active="${mod.enabled ? "true" : "false"}">${stateText}</span>
        </div>`;
      })
      .join("");
  }

  renderActivities(snap) {
    const list = document.getElementById("overviewActivityList");
    if (!list) return;

    const auditLogs = snap.domains.utility?.recentAuditLogs || [];
    const items = [];

    for (const log of auditLogs.slice(0, 4)) {
      items.push({
        icon: "terminal",
        tone: log.status === "error" ? "pink" : "ok",
        title: `Perintah /${log.command}`,
        meta: `Audit Naura · oleh ${log.actor}`,
        time: log.createdAt
          ? new Date(log.createdAt).toLocaleTimeString("id-ID")
          : "baru saja",
      });
    }

    if (items.length === 0) {
      const c = snap.connections;
      items.push(
        {
          icon: c.supabase.reachable ? "check-circle-2" : "alert-circle",
          tone: c.supabase.reachable ? "ok" : "pink",
          title: c.supabase.reachable
            ? `Naura Cloud DB siap (HTTP ${c.supabase.httpStatus || 200})`
            : "Naura Cloud DB belum merespons",
          meta: `Project ref ${c.supabase.projectRef || "tidak tersedia"} · sumber fallback utama`,
          time: "real-time",
        },
        {
          icon: c.postgres.online ? "database" : "alert-circle",
          tone: c.postgres.online ? "ok" : "pink",
          title: c.postgres.online
            ? "PostgreSQL Sequelize terhubung"
            : "PostgreSQL Sequelize terputus di sesi lokal",
          meta: c.postgres.error || `State: ${c.postgres.state}`,
          time: "diagnostik",
        },
        {
          icon: "sparkles",
          tone: "violet",
          title: `${Number(c.aiProviders.activeCount) || 0} provider Living AI terkonfigurasi`,
          meta: `${snap.plugins.totalCommands} perintah & ${snap.plugins.totalSubcommands} subcommand diinventaris`,
          time: "repo plugin",
        },
        {
          icon: "swords",
          tone: "violet",
          title: `${formatNumber(snap.domains.survival.catalogItemsCount || 0)} item survival & ${formatNumber(snap.domains.arcade.gamesCatalogCount || 0)} game arcade tersedia`,
          meta: `Katalog engine lokal siap dipakai saat tabel DB aktif terisi`,
          time: "katalog",
        },
      );
    }

    list.innerHTML = items
      .map(
        (it) => `
      <li class="overview-activity__item" data-activity-row data-filter-text="${escapeHtml(`${it.title} ${it.meta}`.toLowerCase())}">
        <span class="overview-activity__icon overview-activity__icon--${escapeHtml(it.tone)}">
          ${iconSvg(it.icon, 16)}
        </span>
        <div class="overview-activity__content">
          <p class="overview-activity__title">${escapeHtml(it.title)}</p>
          <p class="overview-activity__meta">${escapeHtml(it.meta)}</p>
        </div>
        <span class="overview-activity__time">${escapeHtml(it.time)}</span>
      </li>`,
      )
      .join("");
  }

  renderMusicCard(snap) {
    const music = snap.domains.music || {};
    const playerCard = document.getElementById("overviewPlayerCard");
    const eyebrow = document.getElementById("overviewPlayerEyebrow");
    const channel = document.getElementById("overviewPlayerChannel");
    const title = document.getElementById("overviewPlayerTitle");
    const artist = document.getElementById("overviewPlayerArtist");
    const bar = document.getElementById("overviewPlayerProgressBar");
    const elapsed = document.getElementById("overviewPlayerElapsed");
    const duration = document.getElementById("overviewPlayerDuration");
    const queue = document.getElementById("overviewPlayerQueue");

    const activePlayer =
      Array.isArray(music.players) && music.players.length > 0
        ? music.players[0]
        : null;
    const isPlaying = Boolean(
      activePlayer && activePlayer.isPlaying && activePlayer.track,
    );

    if (playerCard) playerCard.setAttribute("data-playing", String(isPlaying));

    if (activePlayer && activePlayer.track) {
      const tr = activePlayer.track;
      const pct =
        tr.durationMs > 0
          ? Math.min(100, Math.round((tr.positionMs / tr.durationMs) * 100))
          : 0;
      if (eyebrow)
        eyebrow.textContent = isPlaying ? "Sedang diputar" : "Dijeda";
      if (channel) channel.textContent = activePlayer.guildId;
      if (title) title.textContent = tr.title;
      if (artist) artist.textContent = tr.author;
      if (bar) bar.style.width = `${pct}%`;
      if (elapsed) elapsed.textContent = formatMsClock(tr.positionMs);
      if (duration) duration.textContent = formatMsClock(tr.durationMs);
    } else {
      if (eyebrow) eyebrow.textContent = "Naura Audio";
      if (channel) {
        channel.textContent = `${music.connectedNodes || 0}/${music.totalNodes || 0} Node`;
      }
      if (title) title.textContent = "Tidak ada sesi suara aktif";
      if (artist) {
        artist.textContent = `Default search: ${music.defaultSearch || "ytsearch"} · Spotify ${music.spotifyConfigured ? "siap" : "off"}`;
      }
      if (bar) bar.style.width = "0%";
      if (elapsed) elapsed.textContent = "0:00";
      if (duration) duration.textContent = "0:00";
    }

    if (queue) {
      queue.textContent = `${formatNumber(music.playlistsCount || 0)} playlist DB · ${music.activePlayersCount || 0} player`;
    }
  }

  applyOverviewFilters() {
    const q = this.state.searchQuery;
    let visibleMods = 0;
    document.querySelectorAll("[data-module-row]").forEach((row) => {
      const txt = row.getAttribute("data-filter-text") || "";
      const match = !q || txt.includes(q);
      row.classList.toggle("is-filtered-out", !match);
      if (match) visibleMods += 1;
    });
    const modEmpty = document.getElementById("overviewModulesEmpty");
    if (modEmpty) modEmpty.hidden = visibleMods > 0;

    let visibleActs = 0;
    document.querySelectorAll("[data-activity-row]").forEach((row) => {
      const txt = row.getAttribute("data-filter-text") || "";
      const match = !q || txt.includes(q);
      row.classList.toggle("is-filtered-out", !match);
      if (match) visibleActs += 1;
    });
    const actEmpty = document.getElementById("overviewActivityEmpty");
    if (actEmpty) actEmpty.hidden = visibleActs > 0;
  }

  renderPluginChips(categoryIds) {
    const cats = (this.state.snapshot?.plugins?.categories || []).filter((c) =>
      categoryIds.includes(c.id),
    );
    if (cats.length === 0) return "";
    const isSingle = cats.length === 1;
    const subLimit = isSingle ? 32 : 12;
    return `
      <section class="overview-panel">
        <div class="overview-panel__head">
          <div>
            <h2 class="text-heading-sm overview-panel__title">Command &amp; Subcommand Plugin Terkait</h2>
            <p class="overview-panel__sub">Terindeks langsung dari direktori plugin/</p>
          </div>
        </div>
        <div class="console-plugin-grid${isSingle ? " console-plugin-grid--single" : ""}">
          ${cats
            .map(
              (c) => `
            <article class="console-plugin-card">
              <div class="console-plugin-card__head">
                <h3 class="console-plugin-card__title">${iconSvg(c.icon, 16)} plugin/${escapeHtml(c.id)}</h3>
                ${badgeHtml(`${c.commandsCount} cmd · ${c.subcommandsCount} sub`, "pink")}
              </div>
              <p class="console-plugin-card__desc">${escapeHtml(c.description)}</p>
              <div class="console-chip-list">
                ${c.commands.map((cmd) => `<span class="console-chip">/${escapeHtml(cmd)}</span>`).join("")}
                ${c.subcommands
                  .slice(0, subLimit)
                  .map(
                    (sub) =>
                      `<span class="console-chip">${escapeHtml(sub)}</span>`,
                  )
                  .join("")}
              </div>
            </article>`,
            )
            .join("")}
        </div>
      </section>`;
  }

  renderDbEmptyNotice(tableDesc, source) {
    return `
      <div class="console-empty-state">
        <span>${iconSvg("database", 18)}</span>
        <div>
          <strong>Belum ada baris terbaca dari ${escapeHtml(tableDesc)}</strong><br/>
          Sumber saat ini: <code>${escapeHtml(source || "offline")}</code>. Saat database berisi data atau terhubung penuh, daftar teratas dan metrik agregasi akan tampil otomatis di sini.
        </div>
      </div>`;
  }

  renderDomainView(viewId) {
    const host = document.getElementById("viewDomainHost");
    if (!host) return;
    const snap = this.state.snapshot;
    if (!snap) {
      host.innerHTML = `<div class="console-empty-state"><span>${iconSvg("refresh-cw", 18)}</span><div>Sedang memuat snapshot database...</div></div>`;
      return;
    }

    if (viewId === "economy") host.innerHTML = this.buildEconomyHtml(snap);
    else if (viewId === "survival")
      host.innerHTML = this.buildSurvivalHtml(snap);
    else if (viewId === "music") host.innerHTML = this.buildMusicHtml(snap);
    else if (viewId === "ai") host.innerHTML = this.buildAiHtml(snap);
    else if (viewId === "arcade") host.innerHTML = this.buildArcadeHtml(snap);
    else if (viewId === "moderation")
      host.innerHTML = this.buildModerationHtml(snap);
    else host.innerHTML = this.buildUtilityHtml(snap);
  }

  buildEconomyHtml(snap) {
    const eco = snap.domains.economy;
    const tr = eco.treasury || {};
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("users", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Profil Ekonomi</span>
            <strong class="stat-tile__value">${formatNumber(eco.profilesCount)}</strong>
            <span class="stat-tile__meta">${badgeHtml(eco.source, "pink")}</span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("coins", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Total Pratama Dollars</span>
            <strong class="stat-tile__value">${formatNumber(eco.totalPratamaDollars)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Kolom pratamaDollars</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("wallet", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Likuiditas Bank</span>
            <strong class="stat-tile__value">${formatNumber(eco.totalBank)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(eco.totalMedals)} medali</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("trending-up", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Lelang &amp; Lotere</span>
            <strong class="stat-tile__value">${formatNumber(tr.lotteryJackpot || 0)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(eco.auctionsCount)} data lelang</span></span>
          </div>
        </article>
      </section>

      <div class="console-grid-2">
        <section class="overview-panel">
          <div class="overview-panel__head">
            <div>
              <h2 class="text-heading-sm overview-panel__title">Papan Kekayaan (user_profiles)</h2>
              <p class="overview-panel__sub">Urutan Pratama Dollars tertinggi dari database</p>
            </div>
            ${badgeHtml(eco.source, "neutral")}
          </div>
          ${
            eco.topHolders.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Pengguna</th><th>Pratama</th><th>Bank</th><th>Level</th></tr></thead>
                  <tbody>
                    ${eco.topHolders
                      .map(
                        (u) =>
                          `<tr><td>${escapeHtml(u.label)}</td><td>${formatNumber(u.pratamaDollars)}</td><td>${formatNumber(u.bank)}</td><td>Lv.${escapeHtml(u.level)}</td></tr>`,
                      )
                      .join("")}
                  </tbody>
                </table></div>`
              : this.renderDbEmptyNotice("tabel user_profiles", eco.source)
          }
        </section>

        <section class="overview-panel">
          <div class="overview-panel__head">
            <div>
              <h2 class="text-heading-sm overview-panel__title">Pasar Kripto &amp; Perbendaharaan</h2>
              <p class="overview-panel__sub">crypto_market &amp; server_treasuries</p>
            </div>
          </div>
          <div class="console-chip-list">
            <span class="console-chip">Jackpot Lotere: ${formatNumber(tr.lotteryJackpot || 0)}</span>
            <span class="console-chip">Novice Aid Pool: ${formatNumber(tr.noviceAidPool || 0)}</span>
            <span class="console-chip">Merchant Pool: ${formatNumber(tr.wanderingMerchantPool || 0)}</span>
          </div>
          ${
            eco.cryptoAssets.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Aset</th><th>Harga Saat Ini</th><th>Sebelumnya</th></tr></thead>
                  <tbody>
                    ${eco.cryptoAssets
                      .map(
                        (c) =>
                          `<tr><td><strong>${escapeHtml(c.coinId)}</strong> · ${escapeHtml(c.name)}</td><td>${formatNumber(c.currentPrice)}</td><td>${formatNumber(c.previousPrice)}</td></tr>`,
                      )
                      .join("")}
                  </tbody>
                </table></div>`
              : this.renderDbEmptyNotice("tabel crypto_market", eco.source)
          }
        </section>
      </div>
      ${this.renderPluginChips(["economy"])}
    `;
  }

  buildSurvivalHtml(snap) {
    const srv = snap.domains.survival;
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("swords", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Petualang (UserSurvivals)</span>
            <strong class="stat-tile__value">${formatNumber(srv.adventurersCount)}</strong>
            <span class="stat-tile__meta">${badgeHtml(srv.source, "pink")}</span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("coins", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Sukamaju Koin (SC)</span>
            <strong class="stat-tile__value">${formatNumber(srv.totalSukamajuCoins)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(srv.totalDiamonds)} Adisha Diamonds</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("users", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Klan Guild (GuildClans)</span>
            <strong class="stat-tile__value">${formatNumber(srv.clansCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(srv.totalVouchers)} voucher</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("layers", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Katalog Item Wilds</span>
            <strong class="stat-tile__value">${formatNumber(srv.catalogItemsCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(srv.dbItemsCount)} di game_items DB</span></span>
          </div>
        </article>
      </section>

      <div class="console-grid-2">
        <section class="overview-panel">
          <div class="overview-panel__head">
            <div>
              <h2 class="text-heading-sm overview-panel__title">Pemantauan World Boss</h2>
              <p class="overview-panel__sub">Data tabel world_bosses</p>
            </div>
          </div>
          ${
            srv.worldBosses.length > 0
              ? srv.worldBosses
                  .map((b) => {
                    const pct =
                      b.maxHp > 0
                        ? Math.max(
                            0,
                            Math.min(
                              100,
                              Math.round((b.currentHp / b.maxHp) * 100),
                            ),
                          )
                        : 0;
                    return `<div style="display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--color-border);border-radius:var(--radius-md)">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                        <strong>${escapeHtml(b.name)} · Fase ${Number(b.phase) || 0}</strong>
                        ${badgeHtml(`${b.element} · ${b.status}`, b.status === "active" ? "ok" : "neutral")}
                      </div>
                      <div class="console-progress"><div class="console-progress__fill" style="width:${pct}%"></div></div>
                      <div style="font-size:12px;color:var(--color-ink-soft)">HP: ${formatNumber(b.currentHp)} / ${formatNumber(b.maxHp)} (${pct}%)</div>
                    </div>`;
                  })
                  .join("")
              : this.renderDbEmptyNotice("tabel world_bosses", srv.source)
          }
        </section>

        <section class="overview-panel">
          <div class="overview-panel__head">
            <div>
              <h2 class="text-heading-sm overview-panel__title">Klan &amp; Petualang Teratas</h2>
              <p class="overview-panel__sub">GuildClans &amp; UserSurvivals</p>
            </div>
          </div>
          ${
            srv.topAdventurers.length > 0 || srv.topClans.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Entitas</th><th>Level</th><th>Lokasi / Anggota</th><th>Koin / Vault</th></tr></thead>
                  <tbody>
                    ${srv.topClans
                      .map(
                        (c) =>
                          `<tr><td>Klan ${escapeHtml(c.name)}</td><td>Lv.${c.level}</td><td>${c.memberCount} anggota</td><td>${formatNumber(c.vault)}</td></tr>`,
                      )
                      .join("")}
                    ${srv.topAdventurers
                      .map(
                        (a) =>
                          `<tr><td>${escapeHtml(a.label)}</td><td>Lv.${a.level}</td><td>${escapeHtml(a.location)}</td><td>${formatNumber(a.coins)}</td></tr>`,
                      )
                      .join("")}
                  </tbody>
                </table></div>`
              : this.renderDbEmptyNotice(
                  "tabel UserSurvivals & GuildClans",
                  srv.source,
                )
          }
        </section>
      </div>
      ${this.renderPluginChips(["survival"])}
    `;
  }

  buildMusicHtml(snap) {
    const mus = snap.domains.music;
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("radio", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Node Naura Audio</span>
            <strong class="stat-tile__value">${Number(mus.connectedNodes) || 0} / ${Number(mus.totalNodes) || 0}</strong>
            <span class="stat-tile__meta">${badgeHtml(mus.connectedNodes > 0 ? "Terhubung" : "Standby", mus.connectedNodes > 0 ? "ok" : "warn")}</span>
          </div>
        </article>
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("music-2", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Pemutar Voice Aktif</span>
            <strong class="stat-tile__value">${formatNumber(mus.activePlayersCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Naura Audio Engine</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("scroll-text", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Playlist Tersimpan</span>
            <strong class="stat-tile__value">${formatNumber(mus.playlistsCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">user_playlists (${escapeHtml(mus.source)})</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("search", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Resolver Pencarian</span>
            <strong class="stat-tile__value">${escapeHtml(mus.defaultSearch || "ytsearch")}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Spotify: ${mus.spotifyConfigured ? "Aktif" : "Nonaktif"}</span></span>
          </div>
        </article>
      </section>

      <div class="console-grid-2">
        <section class="overview-panel">
          <div class="overview-panel__head"><h2 class="text-heading-sm overview-panel__title">Cluster Node Naura Audio</h2></div>
          ${
            mus.nodes && mus.nodes.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Node</th><th>Status</th><th>Pemutar Aktif</th></tr></thead>
                  <tbody>${mus.nodes.map((n) => `<tr><td>${escapeHtml(n.name)}</td><td>${badgeHtml(n.connected ? "Connected" : "Offline", n.connected ? "ok" : "warn")}</td><td>${n.players}</td></tr>`).join("")}</tbody>
                </table></div>`
              : this.renderDbEmptyNotice(
                  "instance Naura Audio pada mode standalone",
                  "audio",
                )
          }
        </section>

        <section class="overview-panel">
          <div class="overview-panel__head"><h2 class="text-heading-sm overview-panel__title">Playlist Terbaru (user_playlists)</h2></div>
          ${
            mus.recentPlaylists && mus.recentPlaylists.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Nama Playlist</th><th>Pemilik</th></tr></thead>
                  <tbody>${mus.recentPlaylists.map((p) => `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.owner)}</td></tr>`).join("")}</tbody>
                </table></div>`
              : this.renderDbEmptyNotice("tabel user_playlists", mus.source)
          }
        </section>
      </div>
      ${this.renderPluginChips(["music"])}
    `;
  }

  buildAiHtml(snap) {
    const ai = snap.domains.ai;
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("sparkles", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Provider Siap</span>
            <strong class="stat-tile__value">${ai.activeProvidersCount} / ${ai.totalProvidersCount}</strong>
            <span class="stat-tile__meta">${badgeHtml("src/ai/aiEnsembleRouter", "pink")}</span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("database", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Riwayat Chat</span>
            <strong class="stat-tile__value">${formatNumber(ai.chatHistoryCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${escapeHtml(snap.connections.mongodb.state || "-")}</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("cpu", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Memori AI</span>
            <strong class="stat-tile__value">${formatNumber(ai.memoryCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">AiMemory collection</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("folder-code", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Perintah AI</span>
            <strong class="stat-tile__value">${snap.plugins.categories.find((c) => c.id === "ai")?.commandsCount || 0}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">chat, sensei, story-mode, vision, voice</span></span>
          </div>
        </article>
      </section>

      <section class="overview-panel">
        <div class="overview-panel__head">
          <div>
            <h2 class="text-heading-sm overview-panel__title">Status Provider &amp; Model Cascade</h2>
            <p class="overview-panel__sub">Deteksi konfigurasi API environment tanpa membocorkan kredensial</p>
          </div>
        </div>
        <div class="console-plugin-grid">
          ${ai.providers
            .map(
              (p) => `
            <article class="console-plugin-card">
              <div class="console-plugin-card__head">
                <h3 class="console-plugin-card__title">${escapeHtml(p.name)}</h3>
                ${badgeHtml(p.configured ? "Terkonfigurasi" : "Standby", p.configured ? "ok" : "warn")}
              </div>
              <p class="console-plugin-card__desc">${escapeHtml(p.role)}</p>
              <div class="console-chip-list">
                <span class="console-chip">${escapeHtml(p.model)}</span>
              </div>
            </article>`,
            )
            .join("")}
        </div>
      </section>
      ${this.renderPluginChips(["ai"])}
    `;
  }

  buildArcadeHtml(snap) {
    const arc = snap.domains.arcade;
    const q = this.state.searchQuery;
    const games = (arc.gamesCatalog || []).filter(
      (g) => !q || `${g.id} ${g.label} ${g.desc}`.toLowerCase().includes(q),
    );
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("gamepad-2", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Katalog Minigame</span>
            <strong class="stat-tile__value">${formatNumber(arc.gamesCatalogCount)}</strong>
            <span class="stat-tile__meta">${badgeHtml("ArcadeEngine", "pink")}</span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("swords", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Rekor Duel (duel_records)</span>
            <strong class="stat-tile__value">${formatNumber(arc.duelRecordsCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${escapeHtml(arc.source)}</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("trophy", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Profil Leveling</span>
            <strong class="stat-tile__value">${formatNumber(arc.levelingUsersCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Tabel user_leveling</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("coins", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Sirkulasi Medali MP</span>
            <strong class="stat-tile__value">${formatNumber(snap.domains.economy.totalMedals)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Kolom medaliPermainan</span></span>
          </div>
        </article>
      </section>

      <div class="console-grid-2">
        <section class="overview-panel">
          <div class="overview-panel__head"><h2 class="text-heading-sm overview-panel__title">Peringkat Leveling (user_leveling)</h2></div>
          ${
            arc.topLeveling.length > 0
              ? `<div class="console-table-wrap"><table class="console-table">
                  <thead><tr><th>Pengguna</th><th>Level</th><th>XP</th><th>Pesan / Voice</th></tr></thead>
                  <tbody>${arc.topLeveling.map((l) => `<tr><td>${escapeHtml(l.label)}</td><td>Lv.${l.level}</td><td>${formatNumber(l.xp)}</td><td>${formatNumber(l.messages)} psn · ${formatNumber(l.voiceMinutes)} mnt</td></tr>`).join("")}</tbody>
                </table></div>`
              : this.renderDbEmptyNotice("tabel user_leveling", arc.source)
          }
        </section>

        <section class="overview-panel">
          <div class="overview-panel__head"><h2 class="text-heading-sm overview-panel__title">Katalog Permainan Arcade</h2></div>
          <div class="console-chip-list">
            ${games.map((g) => `<span class="console-chip" title="${escapeHtml(g.desc)}">${escapeHtml(g.label)}</span>`).join("")}
          </div>
        </section>
      </div>
      ${this.renderPluginChips(["arcade", "leveling"])}
    `;
  }

  buildModerationHtml(snap) {
    const mod = snap.domains.moderation;
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("server", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Konfigurasi Server</span>
            <strong class="stat-tile__value">${formatNumber(mod.guildSettingsCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Tabel guild_settings</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("shield-check", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Warn &amp; Strike</span>
            <strong class="stat-tile__value">${formatNumber((mod.warnsCount || 0) + (mod.strikesCount || 0))}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${mod.tempbansCount} tempban aktif</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("ticket", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Tiket &amp; ModMail</span>
            <strong class="stat-tile__value">${formatNumber((mod.ticketsCount || 0) + (mod.modmailCount || 0))}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${mod.openTicketsCount} tiket terbuka</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("trophy", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Giveaway Server</span>
            <strong class="stat-tile__value">${formatNumber(mod.giveawaysCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${mod.activeGiveawaysCount} sedang berlangsung</span></span>
          </div>
        </article>
      </section>

      <section class="overview-panel">
        <div class="overview-panel__head">
          <div>
            <h2 class="text-heading-sm overview-panel__title">Ringkasan Tata Kelola &amp; Laporan</h2>
            <p class="overview-panel__sub">Sumber Naura Cloud DB &amp; Document Store</p>
          </div>
          ${badgeHtml(mod.source, "neutral")}
        </div>
        ${
          mod.recentGiveaways && mod.recentGiveaways.length > 0
            ? `<div class="console-table-wrap"><table class="console-table">
                <thead><tr><th>Giveaway</th><th>Pemenang</th><th>Status</th></tr></thead>
                <tbody>${mod.recentGiveaways.map((g) => `<tr><td>${escapeHtml(g.prize)}</td><td>${g.winnersCount}</td><td>${badgeHtml(g.ended ? "Selesai" : "Berjalan", g.ended ? "neutral" : "ok")}</td></tr>`).join("")}</tbody>
              </table></div>`
            : this.renderDbEmptyNotice(
                "tabel moderasi, tiket, & giveaway",
                mod.source,
              )
        }
      </section>
      ${this.renderPluginChips(["admin", "modmail"])}
    `;
  }

  buildUtilityHtml(snap) {
    const utl = snap.domains.utility;
    const q = this.state.searchQuery;
    const cats = (snap.plugins.categories || []).filter(
      (c) =>
        !q ||
        `${c.id} ${c.label} ${c.commands.join(" ")} ${c.subcommands.join(" ")}`
          .toLowerCase()
          .includes(q),
    );
    return `
      <section class="overview-stats">
        <article class="stat-tile stat-tile--pink">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("layers", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Kategori Plugin</span>
            <strong class="stat-tile__value">${snap.plugins.totalCategories}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${snap.plugins.totalUnits} total modul</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--neutral">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("trophy", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Achievement &amp; Quest</span>
            <strong class="stat-tile__value">${formatNumber((utl.achievementsUsersCount || 0) + (utl.questsCount || 0))}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">${formatNumber(utl.remindersCount)} pengingat</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--violet">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("scroll-text", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Audit Perintah (Mongo)</span>
            <strong class="stat-tile__value">${formatNumber(utl.commandAuditCount)}</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">CommandAuditLog</span></span>
          </div>
        </article>
        <article class="stat-tile stat-tile--success">
          <div class="stat-tile__icon-row"><span class="stat-tile__icon">${iconSvg("cpu", 18)}</span></div>
          <div class="stat-tile__body">
            <span class="stat-tile__label">Memori Proses RSS</span>
            <strong class="stat-tile__value">${formatNumber(snap.bot.memoryMB)} MB</strong>
            <span class="stat-tile__meta"><span class="stat-tile__note">Node v24+ CJS/ESM</span></span>
          </div>
        </article>
      </section>

      <section class="overview-panel">
        <div class="overview-panel__head">
          <div>
            <h2 class="text-heading-sm overview-panel__title">Semua Direktori Plugin (${cats.length})</h2>
            <p class="overview-panel__sub">Inventaris langsung dari folder <code>plugin/</code> di repository</p>
          </div>
        </div>
        <div class="console-plugin-grid">
          ${cats
            .map(
              (c) => `
            <article class="console-plugin-card">
              <div class="console-plugin-card__head">
                <h3 class="console-plugin-card__title">${iconSvg(c.icon, 16)} ${escapeHtml(c.id)}</h3>
                ${badgeHtml(`${c.commandsCount} cmd · ${c.subcommandsCount} sub`, "pink")}
              </div>
              <p class="console-plugin-card__desc">${escapeHtml(c.description)}</p>
              <div class="console-chip-list">
                ${c.commands
                  .slice(0, 14)
                  .map(
                    (cmd) =>
                      `<span class="console-chip">/${escapeHtml(cmd)}</span>`,
                  )
                  .join("")}
                ${c.commands.length > 14 ? `<span class="console-chip">+${c.commands.length - 14} lainnya</span>` : ""}
              </div>
            </article>`,
            )
            .join("")}
        </div>
      </section>
    `;
  }
}

const controller = new NauraStandaloneConsole();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => controller.init());
} else {
  controller.init();
}
