import { iconSvg } from "./icons/lucide.js";
import { bindHomeSearch } from "./homeSearch.js";

function bootstrapMotionRuntime() {
  if (typeof window === "undefined") return;
  const loadMotion = () => {
    if (
      window.__nauraMotion &&
      typeof window.__nauraMotion.refresh === "function"
    ) {
      window.__nauraMotion.refresh();
      return;
    }
    const bundleUrl = "/vendor/naura-motion.bundle.js";
    import(/* @vite-ignore */ bundleUrl)
      .then((mod) => mod?.initNauraMotion?.())
      .catch(() => {});
  };
  const scheduleIdle = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(loadMotion, { timeout: 1200 });
    } else {
      window.setTimeout(loadMotion, 0);
    }
  };
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(scheduleIdle);
  } else {
    scheduleIdle();
  }
}

const STORAGE_THEME_KEY = "naura_console_theme_v1";

export const CONSOLE_TOP_LINK = {
  path: "/",
  label: "Beranda",
  icon: "layout-dashboard",
  exact: true,
};

export const CONSOLE_STATUS_LINK = {
  path: "/status",
  label: "Status Sistem",
  icon: "activity",
  search: "mesin layanan telemetri status",
};

export const CONSOLE_NAV_GROUPS = [
  {
    id: "studio",
    heading: "Studio",
    items: [
      {
        path: "/lounge",
        label: "3D AI Lounge",
        icon: "box",
        search: "avatar karakter animasi 3d",
      },
      { path: "/chat", label: "Obrolan Naura", icon: "sparkles" },
      {
        path: "/music",
        label: "Musik & Radio",
        icon: "music-2",
        search: "lagu musik antrean playlist audio",
      },
      { path: "/player", label: "Pemutar Musik", icon: "play" },
      {
        path: "/soundboard",
        label: "Soundboard",
        icon: "sliders-horizontal",
        search: "efek suara audio",
      },
      { path: "/karaoke", label: "Karaoke", icon: "music-2" },
      { path: "/jam", label: "Jam Session", icon: "radio" },
    ],
  },
  {
    id: "jelajah",
    heading: "Jelajah",
    items: [
      {
        path: "/world",
        label: "Peta Adisha",
        icon: "map",
        search: "naura wilds dunia peta rpg adisha-map adisha",
        aliases: ["/adisha-map", "/adisha"],
      },
      {
        path: "/room",
        label: "Ruang Adisha",
        icon: "box",
        aliases: ["/realm"],
      },
      { path: "/survival-map", label: "Peta Survival", icon: "map" },
      {
        path: "/clan",
        label: "Klan",
        icon: "users",
        search: "guild klan clan komunitas",
      },
      { path: "/war-room", label: "War Room", icon: "swords" },
      { path: "/arcade", label: "Arcade & Duel", icon: "gamepad-2" },
      {
        path: "/leaderboard",
        label: "Peringkat",
        icon: "trophy",
        search: "leaderboard ranking",
      },
      { path: "/achievements", label: "Pencapaian", icon: "trophy" },
    ],
  },
  {
    id: "ekonomi",
    heading: "Ekonomi",
    items: [
      { path: "/economy", label: "Ringkasan Ekonomi", icon: "coins" },
      {
        path: "/marketplace",
        label: "Pasar",
        icon: "wallet",
        search: "jual beli marketplace",
      },
      { path: "/treasury", label: "Perbendaharaan", icon: "database" },
    ],
  },
  {
    id: "komunitas",
    heading: "Komunitas",
    items: [
      { path: "/feed", label: "Feed Komunitas", icon: "activity" },
      { path: "/portfolio", label: "Portofolio", icon: "layers" },
      { path: "/builder", label: "Pembuat Pesan", icon: "sliders-horizontal" },
    ],
  },
  {
    id: "akun",
    heading: "Akun",
    items: [
      { path: "/profile", label: "Profil", icon: "users" },
      {
        path: "/inventory",
        label: "Inventaris",
        icon: "box",
        search: "tas ransel barang",
      },
      {
        path: "/tickets",
        label: "Tiket Saya",
        icon: "ticket",
        search: "tiket pribadi bantuan dukungan",
      },
      {
        path: "/portfolio/me/edit",
        label: "Edit Portofolio",
        icon: "folder-code",
      },
    ],
  },
];

export const CONSOLE_ROLE_GROUPS = [
  {
    id: "moderator",
    heading: "Kelola Server",
    role: "moderator",
    items: [
      {
        path: "/automod",
        label: "AutoMod",
        icon: "shield-check",
        search: "moderasi keamanan filter spam",
      },
      {
        path: "/moderation/tickets",
        label: "Tiket Server",
        icon: "ticket",
        search: "tiket staf laporan modmail",
      },
      {
        path: "/settings",
        label: "Pengaturan Server",
        icon: "settings",
        search: "pengaturan guild kelola server",
      },
      { path: "/welcomer", label: "Welcomer", icon: "users" },
      { path: "/automations", label: "Otomasi", icon: "activity" },
    ],
  },
  {
    id: "owner",
    heading: "Owner",
    role: "owner",
    items: [
      {
        path: "/admin",
        label: "Panel Owner",
        icon: "shield-check",
        search: "admin pemilik panel owner",
      },
      { path: "/overview", label: "Konsol Plugin", icon: "layers" },
      { path: "/topology", label: "Topologi", icon: "server" },
    ],
  },
];

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeAvatarUrl(value) {
  if (typeof value !== "string") return "/assets/core/avatar.png";
  if (/^\/(?!\/)[a-zA-Z0-9_./% -]+$/.test(value)) {
    try {
      const decoded = decodeURIComponent(value);
      if (!decoded.includes("..") && !decoded.includes("\\")) return value;
    } catch {
      return "/assets/core/avatar.png";
    }
  }
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      url.hostname === "cdn.discordapp.com" &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    // Ignore invalid avatar URLs and fall back safely.
  }
  return "/assets/core/avatar.png";
}

function normalizeRoute(pathname) {
  if (!pathname) return "/";
  const clean = pathname
    .toLowerCase()
    .replace(/\/index\.html$/, "")
    .replace(/\.html$/, "")
    .replace(/\/+$/, "");
  return clean || "/";
}

function isLinkActive(item, currentPath) {
  if (item.exact) return currentPath === item.path;
  if (currentPath === item.path) return true;
  if (Array.isArray(item.aliases) && item.aliases.includes(currentPath)) {
    return true;
  }
  return false;
}

function renderNavLinkHtml(item, isActive) {
  const searchAttr = item.search
    ? ` data-search="${escapeHtml(item.search)}"`
    : "";
  const currentAttr = isActive ? ' aria-current="page"' : "";
  return `<a class="bot-console__nav-link" href="${escapeHtml(item.path)}"${searchAttr}${currentAttr}>
    <span class="bot-console__nav-icon" aria-hidden="true">${iconSvg(item.icon, 16)}</span>
    <span>${escapeHtml(item.label)}</span>
  </a>`;
}

function renderSidebarHtml(currentPath, redirectQuery) {
  const groupsHtml = CONSOLE_NAV_GROUPS.map((group) => {
    const hasActive = group.items.some((item) =>
      isLinkActive(item, currentPath),
    );
    const itemsHtml = group.items
      .map((item) => renderNavLinkHtml(item, isLinkActive(item, currentPath)))
      .join("\n");
    return `<details class="bot-console__nav-group" data-nav-group="${escapeHtml(group.id)}"${hasActive ? " open" : ""}>
      <summary class="bot-console__nav-heading">${escapeHtml(group.heading)}</summary>
      <div class="bot-console__nav-items">${itemsHtml}</div>
    </details>`;
  }).join("\n");

  const roleGroupsHtml = CONSOLE_ROLE_GROUPS.map((group) => {
    const itemsHtml = group.items
      .map((item) => renderNavLinkHtml(item, isLinkActive(item, currentPath)))
      .join("\n");
    return `<div class="bot-console__nav-group" hidden data-dashboard-role="${escapeHtml(group.role)}">
      <div class="bot-console__nav-heading">${escapeHtml(group.heading)}</div>
      <div class="bot-console__nav-items">${itemsHtml}</div>
    </div>`;
  }).join("\n");

  const loginHref = `/login?redirect=${encodeURIComponent(redirectQuery)}`;

  return `
    <div class="bot-console__scrim" id="consoleScrim" data-open="false" aria-hidden="true"></div>
    <aside class="bot-console__sidebar sidebar" id="consoleSidebar" data-open="false" aria-label="Navigasi utama">
      <div class="bot-console__sidebar-top">
        <a href="/" class="bot-console__brand">
          <span class="bot-console__brand-mark"><img src="/assets/discord_profile/naura_discord_avatar.png" alt="Naura Hoshino" /></span>
          <div style="min-width: 0">
            <div class="bot-console__brand-title">Naura Hoshino</div>
            <div class="bot-console__brand-sub" id="displayQuickEngineVersion">v2.10.0</div>
          </div>
        </a>
        <button type="button" class="bot-console__icon-btn bot-console__close-btn" id="consoleCloseBtn">
          Tutup
        </button>
      </div>

      <nav class="bot-console__nav" aria-label="Menu utama dashboard">
        ${renderNavLinkHtml(CONSOLE_TOP_LINK, isLinkActive(CONSOLE_TOP_LINK, currentPath))}
        ${groupsHtml}
        ${renderNavLinkHtml(CONSOLE_STATUS_LINK, isLinkActive(CONSOLE_STATUS_LINK, currentPath))}
        ${roleGroupsHtml}
      </nav>

      <a href="${escapeHtml(loginHref)}" class="home-sidebar-user sidebar-user" id="sidebarUser">
        <img src="/assets/core/avatar.png" alt="" class="home-sidebar-user__avatar sidebar-user-avatar" id="sidebarAvatar" />
        <div class="home-sidebar-user__meta">
          <div class="home-sidebar-user__name sidebar-user-name" id="sidebarUserName">Tamu</div>
          <div class="home-sidebar-user__role sidebar-user-role" id="sidebarUserRole">Klik untuk login Discord</div>
        </div>
        <span style="color: var(--color-ink-faint); display: inline-flex;">${iconSvg("chevron-right", 15)}</span>
      </a>

      <div class="bot-console__shard-card">
        <div class="bot-console__shard-status">
          <span class="bot-console__shard-dot" id="sidebarShardDot" aria-hidden="true"></span>
          <span id="sidebarShardTitle">Memeriksa sistem...</span>
        </div>
        <p class="bot-console__shard-desc" id="sidebarShardDesc">
          Menghubungkan telemetri gateway dan status layanan...
        </p>
      </div>
    </aside>`;
}

function renderHeaderHtml() {
  return `
    <header class="bot-console__header" role="banner">
      <div class="bot-console__header-inner">
        <button
          type="button"
          id="hamburgerBtn"
          class="bot-console__menu bot-console__icon-btn"
          aria-expanded="false"
          aria-controls="consoleSidebar"
          aria-label="Buka menu navigasi"
        >
          ${iconSvg("menu", 18)}
        </button>

        <div class="home-search" id="homeSearch" role="search">
          <label class="bot-console__search">
            <span aria-hidden="true" style="display: inline-flex; color: var(--color-ink-faint)">${iconSvg("search", 16)}</span>
            <input
              id="homeSearchInput"
              type="search"
              class="bot-console__search-input"
              placeholder="Cari halaman"
              aria-label="Cari halaman"
              aria-controls="homeSearchResults"
              autocomplete="off"
            />
            <kbd class="bot-console__kbd" aria-hidden="true">/</kbd>
          </label>
          <div class="home-search__results" id="homeSearchResults" hidden>
            <ul class="home-search__list" aria-label="Hasil pencarian"></ul>
            <p class="home-search__empty" hidden>Halaman tidak ditemukan.</p>
          </div>
          <span class="sr-only" id="homeSearchStatus" role="status"></span>
        </div>

        <div class="bot-console__header-actions">
          <button
            type="button"
            id="themeDarkLightToggle"
            class="bot-console__theme-btn"
            aria-pressed="false"
            aria-label="Ganti Mode Terang atau Mode Malam"
          >
            <span id="consoleThemeIcon" style="display: inline-flex">${iconSvg("moon", 15)}</span>
            <span id="consoleThemeText" class="bot-console__theme-text">Mode Malam</span>
          </button>

          <span class="bot-console__status-pill" id="homeRealtimePill">
            <span class="bot-console__status-dot" aria-hidden="true"></span>
            <span id="homeRealtimeText">Memuat...</span>
          </span>

          <div class="bot-console__wallet-pill" id="headerWallet" title="Pratama Dollars (PD)">
            <span style="color: var(--color-primary-strong); display: inline-flex">${iconSvg("wallet", 14)}</span>
            <span id="walletAmount">0</span>
          </div>

          <a
            href="/auth/discord"
            id="headerAuthBtn"
            class="bot-console__auth-btn"
            data-authenticated="false"
            title="Login dengan Discord"
          >
            <span id="headerAuthIcon" style="display: inline-flex">${iconSvg("log-in", 15)}</span>
            <span id="headerAuthLabel">Login</span>
          </a>
        </div>
      </div>
    </header>`;
}

function resolveCurrentTheme() {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "light" || attr === "light-horizon") return "light";
  if (attr === "dark" || attr === "midnight") return "dark";
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage access errors.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function syncThemeToggleUi(theme) {
  const isDark = theme === "dark";
  const btn = document.getElementById("themeDarkLightToggle");
  const icon = document.getElementById("consoleThemeIcon");
  const text = document.getElementById("consoleThemeText");
  if (btn) {
    btn.setAttribute("aria-pressed", String(isDark));
    btn.setAttribute(
      "aria-label",
      isDark ? "Aktifkan mode terang" : "Aktifkan mode malam",
    );
  }
  if (icon) icon.innerHTML = iconSvg(isDark ? "sun" : "moon", 15);
  if (text) text.textContent = isDark ? "Mode Terang" : "Mode Malam";
}

function applyShellTheme(nextTheme, persist = true) {
  const next = nextTheme === "dark" ? "dark" : "light";
  if (window.NauraOS && typeof window.NauraOS.applyTheme === "function") {
    window.NauraOS.applyTheme(next, { persist });
  } else {
    document.documentElement.setAttribute("data-theme", next);
    if (persist) {
      try {
        localStorage.setItem(STORAGE_THEME_KEY, next);
        localStorage.setItem(
          "naura_theme",
          next === "dark" ? "midnight" : "light-horizon",
        );
      } catch {
        // Ignore storage errors.
      }
    }
  }
  syncThemeToggleUi(next);
}

function removeLegacyChrome(mainEl) {
  const selectors = [
    ".sidebar:not(.bot-console__sidebar)",
    ".sidebar-overlay:not(.bot-console__scrim)",
    "#sidebarBackdrop",
    "header.app-header",
    ".top-header",
    ".topbar",
    "nav.mobile-nav",
    "#shared-nav",
    "#naura-pillar-dock",
    ".naura-mobile-dock",
    "#naura-cmd-palette",
  ];
  for (const selector of selectors) {
    document.querySelectorAll(selector).forEach((node) => {
      if (node.closest(".bot-console__sidebar, .bot-console__header")) return;
      if (mainEl && mainEl.contains(node) && node.tagName === "HEADER") {
        // Legacy headers inside main (not player.html's .top-bar) are replaced by unified header.
        node.remove();
        return;
      }
      if (!mainEl || !mainEl.contains(node)) {
        node.remove();
      }
    });
  }
  document
    .querySelectorAll('a.skip-link[href="#mainContent"]')
    .forEach((el) => el.remove());
}

function extractMainContent() {
  let mainEl =
    document.querySelector("main") ||
    document.getElementById("mainContent") ||
    document.querySelector(".page-content");

  if (!mainEl) {
    mainEl = document.createElement("main");
    mainEl.id = "mainContent";
    const preserve = new Set(["SCRIPT", "STYLE", "LINK"]);
    Array.from(document.body.childNodes).forEach((node) => {
      if (node.nodeType === 1 && preserve.has(node.tagName)) return;
      mainEl.appendChild(node);
    });
  }

  removeLegacyChrome(mainEl);

  if (!document.getElementById("mainContent")) {
    mainEl.id = "mainContent";
  }
  mainEl.classList.add("bot-console__page-main");
  return mainEl;
}

function bindShellInteractions() {
  let drawerOpen = false;
  const sidebar = document.getElementById("consoleSidebar");
  const scrim = document.getElementById("consoleScrim");
  const menuBtn = document.getElementById("hamburgerBtn");
  const closeBtn = document.getElementById("consoleCloseBtn");
  const mainCol = document.querySelector(".bot-console__main-col");

  function setDrawerOpen(next) {
    const wasOpen = drawerOpen;
    drawerOpen = Boolean(next);
    const val = String(drawerOpen);
    if (sidebar) sidebar.setAttribute("data-open", val);
    if (scrim) scrim.setAttribute("data-open", val);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", val);
    if (mainCol) mainCol.inert = drawerOpen;
    if (drawerOpen) {
      closeBtn?.focus();
    } else if (wasOpen && menuBtn?.offsetWidth) {
      menuBtn.focus();
    }
  }

  menuBtn?.addEventListener("click", () => setDrawerOpen(!drawerOpen));
  closeBtn?.addEventListener("click", () => setDrawerOpen(false));
  scrim?.addEventListener("click", () => setDrawerOpen(false));

  sidebar?.addEventListener("click", (ev) => {
    const link = ev.target.closest("a.bot-console__nav-link");
    if (link && window.innerWidth <= 1023) {
      setDrawerOpen(false);
    }
  });

  window.matchMedia("(max-width: 1023px)").addEventListener("change", (ev) => {
    if (!ev.matches && drawerOpen) setDrawerOpen(false);
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && drawerOpen) {
      setDrawerOpen(false);
    }
    if (
      (ev.ctrlKey || ev.metaKey) &&
      ev.shiftKey &&
      ev.key.toUpperCase() === "T"
    ) {
      ev.preventDefault();
      applyShellTheme(
        resolveCurrentTheme() === "dark" ? "light" : "dark",
        true,
      );
    }
  });

  const themeBtn = document.getElementById("themeDarkLightToggle");
  themeBtn?.addEventListener("click", () => {
    applyShellTheme(resolveCurrentTheme() === "dark" ? "light" : "dark", true);
  });

  const sidebarAvatar = document.getElementById("sidebarAvatar");
  sidebarAvatar?.addEventListener("error", () => {
    if (sidebarAvatar.dataset.fallbackApplied) return;
    sidebarAvatar.dataset.fallbackApplied = "1";
    sidebarAvatar.src = "/assets/core/avatar.png";
  });

  syncThemeToggleUi(resolveCurrentTheme());
  bindHomeSearch();
}

async function hydrateShellState() {
  try {
    const [healthRes, authRes] = await Promise.all([
      fetch("/api/health", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/auth/status", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    const pill = document.getElementById("homeRealtimePill");
    const pillText = document.getElementById("homeRealtimeText");
    const shardDot = document.getElementById("sidebarShardDot");
    const shardTitle = document.getElementById("sidebarShardTitle");
    const shardDesc = document.getElementById("sidebarShardDesc");

    if (healthRes && healthRes.bot) {
      const online = Boolean(healthRes.bot.online);
      const ping = healthRes.bot.ping;
      const guilds = healthRes.bot.guilds || 0;
      const shards = healthRes.bot.shards || { total: 1 };
      if (pill) pill.setAttribute("data-status", online ? "online" : "standby");
      if (pillText) {
        pillText.textContent = online
          ? `Online${Number.isFinite(ping) ? ` · ${ping} ms` : ""}`
          : "Siaga";
      }
      if (shardDot) {
        shardDot.style.background = online
          ? "var(--color-success)"
          : "var(--color-warning)";
      }
      if (shardTitle) {
        shardTitle.textContent = online
          ? "Bot & Gateway Online"
          : "Dashboard Siaga";
      }
      if (shardDesc) {
        shardDesc.textContent = online
          ? `${shards.total || 1} shard aktif, melayani ${guilds} server Discord.`
          : "Gateway Discord belum terhubung ke proses dashboard ini.";
      }
    } else if (pillText) {
      pillText.textContent = "Server Lokal";
      if (shardTitle) shardTitle.textContent = "Telemetri Offline";
      if (shardDesc)
        shardDesc.textContent = "Gagal membaca endpoint /api/health.";
    }

    if (authRes && authRes.authenticated && authRes.user) {
      const user = authRes.user;
      const name = user.globalName || user.username || "Pengguna";
      const sidebarName = document.getElementById("sidebarUserName");
      const sidebarRole = document.getElementById("sidebarUserRole");
      const sidebarAvatar = document.getElementById("sidebarAvatar");
      const sidebarUser = document.getElementById("sidebarUser");
      const authBtn = document.getElementById("headerAuthBtn");
      const authIcon = document.getElementById("headerAuthIcon");
      const authLabel = document.getElementById("headerAuthLabel");

      if (sidebarName) sidebarName.textContent = name;
      if (sidebarRole) sidebarRole.textContent = "Akun Discord terhubung";
      if (sidebarUser) sidebarUser.setAttribute("href", "/profile");
      if (sidebarAvatar && user.id && user.avatar) {
        sidebarAvatar.src = safeAvatarUrl(
          `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`,
        );
      }
      if (authBtn && authBtn.dataset.authenticated !== "true") {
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
        authBtn.setAttribute("title", `Keluar dari ${name}`);
        if (authIcon) authIcon.innerHTML = iconSvg("log-out", 15);
        if (authLabel) authLabel.textContent = name;
      }
    }
  } catch {
    // Non-fatal: shell remains usable without telemetry.
  }
}

async function applyRoleNavigation() {
  if (typeof window.__nauraRefreshAccessNav === "function") {
    window.__nauraRefreshAccessNav();
    return;
  }
  try {
    await import("/src/js/dashboardAccessNav.js");
  } catch {
    // Ignore optional role filter errors.
  }
}

export function mountConsoleShell() {
  if (typeof document === "undefined" || !document.body) return;
  if (document.querySelector(".bot-console")) return;
  if (document.documentElement.dataset.consoleShellMounted === "1") return;
  document.documentElement.dataset.consoleShellMounted = "1";

  const currentPath = normalizeRoute(window.location.pathname);
  const redirectQuery = `${window.location.pathname || "/"}${window.location.search || ""}`;
  const mainEl = extractMainContent();

  // Preserve outer wrapper containers only until their main element is lifted out.
  const oldShells = Array.from(
    document.querySelectorAll(".app-shell, .app-container"),
  );

  const skipLink = document.createElement("a");
  skipLink.href = "#mainContent";
  skipLink.className = "sr-only bot-console__skip-link";
  skipLink.textContent = "Lewati ke konten utama";

  const shell = document.createElement("div");
  shell.className = "bot-console";
  shell.innerHTML = `
    ${renderSidebarHtml(currentPath, redirectQuery)}
    <div class="bot-console__main-col">
      ${renderHeaderHtml()}
      <div class="bot-console__page-slot" id="consolePageSlot"></div>
    </div>
  `;

  document.body.prepend(shell);
  document.body.prepend(skipLink);

  const pageSlot = shell.querySelector("#consolePageSlot");
  pageSlot.appendChild(mainEl);

  oldShells.forEach((wrapper) => {
    if (wrapper !== shell && wrapper.children.length === 0) {
      wrapper.remove();
    } else if (wrapper !== shell && !shell.contains(wrapper)) {
      while (wrapper.firstChild) {
        pageSlot.appendChild(wrapper.firstChild);
      }
      wrapper.remove();
    }
  });

  bindShellInteractions();
  applyRoleNavigation();
  hydrateShellState();
  bootstrapMotionRuntime();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountConsoleShell(), {
      once: true,
    });
  } else {
    mountConsoleShell();
  }
}
