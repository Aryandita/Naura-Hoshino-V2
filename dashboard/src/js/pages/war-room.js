const ui = (id) => document.getElementById(id);
const numeric = new Intl.NumberFormat("id-ID");
const value = (number) =>
  Number.isFinite(number) ? numeric.format(number) : "-";
const guildId = new URLSearchParams(location.search).get("guildId");
const guildQuery = guildId ? "?guildId=" + encodeURIComponent(guildId) : "";
const grid = ui("plotsGrid");
const intel = ui("intelDrawer");
let focusedPlot;
let lastGrid = "";
let loading = false;

async function read(resource) {
  const response = await fetch("/api/survival/" + resource, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Data War Room tidak tersedia.");
  const data = await response.json();
  if (!data.success) throw new Error("Data War Room tidak tersedia.");
  return data;
}

function selectPlot(plot, button) {
  if (focusedPlot?.button.isConnected) {
    focusedPlot.button.classList.remove("selected");
    focusedPlot.button.setAttribute("aria-pressed", "false");
  }
  focusedPlot = { x: plot.x, y: plot.y, button };
  button.classList.add("selected");
  button.setAttribute("aria-pressed", "true");

  ui("intelPlotTitle").textContent = "Kapling (" + plot.x + ", " + plot.y + ")";
  ui("intelPlotDesc").textContent = plot.isClaimed
    ? "Dikuasai oleh " +
      (plot.clanName || plot.clanTag || "klan terdaftar") +
      "."
    : "Belum dikuasai.";
  ui("intelStructure").textContent = plot.structure?.name || "-";
  ui("intelDefVal").textContent = value(plot.defensePower);
  ui("intelBuffVal").textContent = plot.buffs?.join(" · ") || "-";
  intel.hidden = false;
}

async function loadGrid() {
  try {
    const data = await read("territory/grid" + guildQuery);
    if (!["redis", "game-session"].includes(data.source))
      throw new Error("Sumber kapling tidak dikenal.");
    const source =
      data.source === "game-session" ? "Memori sesi permainan" : "Naura Cache";
    ui("gridStatus").textContent =
      data.claimedCount +
      " dari " +
      data.totalPlots +
      " kapling dikuasai · " +
      source;
    const signature = JSON.stringify(data.grid);
    if (signature === lastGrid) return;
    const matchingFocus = focusedPlot?.button === document.activeElement;
    const fragment = document.createDocumentFragment();
    let selected;
    for (const plot of data.grid.flat()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = plot.isClaimed ? "grid-plot claimed" : "grid-plot";
      button.textContent = plot.x + "," + plot.y;
      button.setAttribute(
        "aria-label",
        "Kapling " +
          plot.x +
          ", " +
          plot.y +
          (plot.isClaimed ? ", dikuasai" : ", bebas"),
      );
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => selectPlot(plot, button));
      fragment.append(button);
      if (plot.x === focusedPlot?.x && plot.y === focusedPlot?.y)
        selected = { plot, button };
    }
    grid.replaceChildren(fragment);
    grid.hidden = false;
    lastGrid = signature;
    if (selected) {
      selectPlot(selected.plot, selected.button);
      if (matchingFocus) selected.button.focus({ preventScroll: true });
    }
  } catch {
    ui("gridStatus").textContent = "Data kapling belum tersedia.";
    grid.replaceChildren();
    grid.hidden = true;
    intel.hidden = true;
    focusedPlot = undefined;
    lastGrid = "";
  }
}

function renderList(id, rows, empty) {
  const list = ui(id);
  if (!rows.length) {
    list.textContent = empty;
    return;
  }
  list.replaceChildren(
    ...rows.map(([title, details, description]) => {
      const item = document.createElement("article");
      item.className = "tower-item";
      const name = document.createElement("strong");
      name.textContent = title;
      const body = document.createElement("div");
      body.className = "war-note";
      body.textContent = details;
      item.append(name, body);
      if (description) {
        const extra = document.createElement("div");
        extra.className = "war-note";
        extra.textContent = description;
        item.append(extra);
      }
      return item;
    }),
  );
}

async function loadSectors() {
  try {
    const { sectors } = await read("territory/sectors");
    renderList(
      "territorySectors",
      sectors.map((sector) => [
        sector.name,
        sector.claimed
          ? sector.clanName || "Klan terdaftar"
          : "Belum dikuasai.",
        Number.isFinite(sector.controlPoints)
          ? "Kontrol: " +
            value(sector.controlPoints) +
            " / " +
            value(sector.maxControlPoints)
          : "",
      ]),
      "Belum ada sektor tersimpan.",
    );
  } catch {
    ui("territorySectors").textContent = "Data sektor belum tersedia.";
  }
}

async function loadTowers() {
  try {
    const { towers, source } = await read("territory/towers");
    if (source !== "game-session")
      throw new Error("Sumber menara tidak dikenal.");
    renderList(
      "relicTowersList",
      towers.map((tower) => [
        tower.name,
        [
          tower.region,
          tower.controllerFedName
            ? "Aliansi " + tower.controllerFedName
            : "Netral",
          Number.isFinite(tower.defensePercent)
            ? "Pertahanan " + tower.defensePercent + "%"
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
        tower.buff,
      ]),
      "Belum ada menara relik.",
    );
  } catch {
    ui("relicTowersList").textContent = "Data menara relik belum tersedia.";
  }
}

async function loadBoss() {
  const details = ui("worldBossDetails");
  const status = ui("bossStatus");
  try {
    const { boss, source } = await read("world-boss/active");
    if (source !== "world-boss-engine")
      throw new Error("Sumber World Boss tidak dikenal.");
    details.hidden = !boss;
    status.hidden = Boolean(boss);
    if (!boss) {
      status.textContent = "Tidak ada World Boss aktif.";
      return;
    }
    ui("bossName").textContent = boss.name || "World Boss";
    ui("bossTitle").textContent = [
      boss.title,
      boss.element,
      boss.phase ? "Fase " + boss.phase : null,
    ]
      .filter(Boolean)
      .join(" · ");
    ui("bossTimer").textContent = Number.isFinite(boss.remainingMinutes)
      ? boss.remainingMinutes + " menit tersisa"
      : "";
    ui("bossHpText").textContent =
      value(boss.currentHp) + " / " + value(boss.maxHp);
    ui("bossShieldText").textContent =
      value(boss.shieldHp) + " / " + value(boss.maxShieldHp);
    ui("bossBarFill").style.width = (boss.hpPercent ?? 0) + "%";
    ui("bossShieldFill").style.width = (boss.shieldPercent ?? 0) + "%";
  } catch {
    details.hidden = true;
    status.hidden = false;
    status.textContent = "Data World Boss belum tersedia.";
  }
}

async function refresh() {
  if (loading) return;
  loading = true;
  const button = ui("warRefresh");
  if (button) button.setAttribute("aria-busy", "true");
  try {
    await Promise.all([loadGrid(), loadSectors(), loadTowers(), loadBoss()]);
  } finally {
    loading = false;
    if (button) button.removeAttribute("aria-busy");
  }
}

ui("warRefresh")?.addEventListener("click", refresh);
refresh();
window.setInterval(() => {
  if (!document.hidden) refresh();
}, 30000);
