const selector = document.getElementById("musicStageGuild");
const status = document.getElementById("musicStageStatus");
const title = document.querySelector("[data-music-stage-title]");
const queue = document.getElementById("jamQueueList");
const timer = document.getElementById("timerDisplay");
const deck = document.getElementById("deckA");
const storageKey = "naura_selected_guild";
let copy;
let requestId = 0;
let refreshTimer;

function formatTrack(track) {
  return [track.title, track.author].filter(Boolean).join(" - ");
}

function formatTime(ms) {
  const seconds = Math.floor(Math.max(0, Number(ms) || 0) / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function render(
  { currentTrack, isPlaying, isPaused, queue: tracks = [] } = {},
  state,
) {
  const playing = Boolean(currentTrack && isPlaying && !isPaused);
  title.hidden = !currentTrack;
  title.textContent = currentTrack ? formatTrack(currentTrack) : "";
  const message =
    state || (playing ? copy.playing : isPaused ? copy.paused : copy.noTrack);
  if (status.textContent !== message) status.textContent = message;
  deck?.classList.toggle("spinning", playing);
  if (timer) {
    timer.textContent = currentTrack
      ? `${formatTime(currentTrack.position)} / ${formatTime(currentTrack.duration)}`
      : "";
  }
  if (queue) {
    const items = tracks.map((track) => {
      const item = document.createElement("li");
      item.textContent = formatTrack(track);
      return item;
    });
    queue.replaceChildren(...items);
    queue.hidden = !items.length;
    document.getElementById("jamQueueEmpty").hidden = items.length > 0;
  }
}

async function refreshState() {
  clearTimeout(refreshTimer);
  const guildId = selector.value;
  if (!guildId) return;
  const request = ++requestId;
  try {
    const response = await fetch(
      `/api/music/state?guildId=${encodeURIComponent(guildId)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!response.ok) throw new Error("Music state unavailable");
    const data = await response.json();
    if (request !== requestId) return;
    if (!data.success || data.guildId !== guildId)
      throw new Error("Invalid music state");
    render(data);
  } catch {
    if (request === requestId) render(undefined, copy.unavailable);
  } finally {
    if (request === requestId) refreshTimer = setTimeout(refreshState, 6000);
  }
}

async function loadServers() {
  try {
    const response = await fetch("/api/music/guilds", {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Music server list unavailable");
    const { success, guilds, current } = await response.json();
    if (!success || !Array.isArray(guilds))
      throw new Error("Invalid music server list");
    const connected = guilds.filter(
      (guild) => guild.botPresent && /^\d{17,20}$/.test(guild.id),
    );
    if (!connected.length) {
      render(undefined, copy.noServer);
      return;
    }

    let saved;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      // Pemilihan tetap tersedia ketika browser memblokir penyimpanan.
    }
    const preferred =
      connected.find(({ id }) => id === saved) ||
      connected.find(({ id }) => id === current) ||
      connected[0];
    selector.replaceChildren(
      ...connected.map(({ id, name }) => new Option(name, id)),
    );
    selector.value = preferred.id;
    selector.disabled = false;
    await refreshState();
  } catch {
    render(undefined, copy.unavailable);
  }
}

selector.addEventListener("change", () => {
  try {
    localStorage.setItem(storageKey, selector.value);
  } catch {
    // Server terpilih tetap digunakan selama halaman terbuka.
  }
  render(undefined, copy.loading);
  refreshState();
});
async function start() {
  try {
    const lang = document.documentElement.lang.startsWith("en") ? "en" : "id";
    const response = await fetch(`/assets/language/${lang}.json`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Music stage messages unavailable");
    ({ dashboardMusicStage: copy } = await response.json());
    if (!copy) throw new Error("Invalid music stage messages");
    for (const element of document.querySelectorAll(
      "[data-music-stage-copy]",
    )) {
      element.textContent = copy[element.dataset.musicStageCopy];
    }
    await loadServers();
  } catch {
    status.textContent = status.dataset.unavailable;
  }
}

start();
