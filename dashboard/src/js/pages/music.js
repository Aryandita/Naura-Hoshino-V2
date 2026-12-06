/**
 * Music Page - Music Hub
 * Lavalink player, queue, search, AI DJ, node management
 */

class MusicPage {
  constructor() {
    this.socket = null;
    this.currentGuild = null;
    this.searchSource = "youtube";
    this.init();
  }

  init() {
    this.connectSocket();
    this.setupEventListeners();
    this.loadGuilds();
    this.loadNodes();
  }

  async loadNodes() {
    try {
      const res = await fetch("/api/health");
      const data = res.ok ? await res.json().catch(() => null) : null;
      const lav = data?.services?.lavalink;
      const tbody = document.getElementById("musicNodesTable");
      if (!tbody) return;
      if (!lav || !lav.nodes) {
        this.updateNodes({ nodes: [] });
        return;
      }
      this.updateNodes({
        nodes: [
          {
            name: "Naura Audio Cluster",
            status: lav.connected > 0 ? "connected" : "disconnected",
            region: `${lav.connected}/${lav.nodes} Node`,
            players: 0,
            cpu: data?.bot?.cpuPercent ?? 0,
            memory: data?.bot?.memoryUsageMB ?? 0,
            ping: data?.bot?.ping ?? 0,
            uptime: data?.bot?.uptimeSeconds ?? 0,
          },
        ],
      });
    } catch (_) {
      this.updateNodes({ nodes: [] });
    }
  }

  connectSocket() {
    if (typeof io !== "function") return;
    this.socket = io({
      transports: ["websocket", "polling"],
      reconnection: true,
    });

    this.socket.on("connect", () => {
      this.socket.emit("subscribe", ["music"]);
      if (this.currentGuild) {
        this.socket.emit("join_guild_music", this.currentGuild);
      }
    });

    this.socket.on("music_state", (data) => this.updatePlayer(data));
    this.socket.on("music_error", ({ message } = {}) => {
      if (typeof window.showToast === "function") {
        window.showToast({
          title: "Musik",
          message: message || "Kontrol musik gagal.",
          type: "error",
        });
      }
    });
    this.socket.on("music:state", (data) => this.updatePlayer(data));
    this.socket.on("music:queue", (data) => this.updateQueue(data));
    this.socket.on("music:nodes", (data) => this.updateNodes(data));
    this.socket.on("music:search:results", (data) =>
      this.updateSearchResults(data),
    );
  }

  setupEventListeners() {
    // Guild selector
    const guildSelect = document.getElementById("musicGuildDropdown");
    guildSelect?.addEventListener("change", (e) =>
      this.switchGuild(e.target.value),
    );

    // Player controls
    document
      .getElementById("musicBtnPlayPause")
      ?.addEventListener("click", () => this.togglePlayPause());
    document
      .getElementById("musicBtnPrev")
      ?.addEventListener("click", () => this.sendCommand("previous"));
    document
      .getElementById("musicBtnNext")
      ?.addEventListener("click", () => this.sendCommand("skip"));
    document
      .getElementById("musicBtnShuffle")
      ?.addEventListener("click", () => this.sendCommand("shuffle"));
    document
      .getElementById("musicBtnLoop")
      ?.addEventListener("click", () => this.sendCommand("loop"));
    document
      .getElementById("musicBtnLyrics")
      ?.addEventListener("click", () => this.showLyrics());
    document
      .getElementById("musicBtnQueue")
      ?.addEventListener("click", () => this.focusQueue());

    // Volume
    const volumeSlider = document.getElementById("musicVolume");
    volumeSlider?.addEventListener("change", (e) =>
      this.sendCommand("volume", { volume: parseInt(e.target.value, 10) }),
    );

    // Search
    document
      .getElementById("musicBtnSearch")
      ?.addEventListener("click", () => this.search());
    document
      .getElementById("musicSearchInput")
      ?.addEventListener("keypress", (e) => {
        if (e.key === "Enter") this.search();
      });

    // Source buttons
    document.querySelectorAll("[data-source]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.searchSource = btn.dataset.source;
        document.querySelectorAll("[data-source]").forEach((b) => {
          b.className =
            b === btn ? "btn btn-ghost btn-sm" : "btn btn-ghost btn-sm";
          if (b === btn) b.classList.add("btn-primary");
        });
      });
    });

    // Queue actions
    document
      .getElementById("musicBtnAddSearch")
      ?.addEventListener("click", () => this.focusSearch());
    document
      .getElementById("musicBtnClearQueue")
      ?.addEventListener("click", () => this.clearQueue());
    document
      .getElementById("musicQueueSearch")
      ?.addEventListener("input", (e) => this.filterQueue(e.target.value));

    // AI DJ
    document
      .getElementById("musicBtnStartDJ")
      ?.addEventListener("click", () => this.startDJ());
    document
      .getElementById("musicBtnStopDJ")
      ?.addEventListener("click", () => this.stopDJ());

    // Empty state search
    document
      .getElementById("musicEmptyBtnSearch")
      ?.addEventListener("click", () => this.focusSearch());

    // Settings save
    document
      .getElementById("musicSettingsBtnSave")
      ?.addEventListener("click", () => this.saveMusicSettings());
  }

  isValidGuildId(guildId) {
    return typeof guildId === "string" && /^\d{17,20}$/.test(guildId);
  }

  loadGuilds() {
    fetch("/api/music/guilds")
      .then((r) => r.json())
      .then((data) => {
        const select = document.getElementById("musicGuildDropdown");
        if (!select) return;
        const guilds = Array.isArray(data?.guilds)
          ? data.guilds.filter((g) => this.isValidGuildId(String(g?.id || "")))
          : [];
        select.innerHTML =
          '<option value="">Pilih Server</option>' +
          guilds
            .map(
              (g) =>
                `<option value="${this.escapeAttribute(g.id)}">${this.escapeHtml(g.name)} (${this.escapeHtml(g.memberCount)} users)</option>`,
            )
            .join("");

        let preferred = "";
        try {
          const urlGuild = new URLSearchParams(
            window.location?.search || "",
          ).get("guildId");
          const savedGuild =
            typeof localStorage !== "undefined"
              ? localStorage.getItem("naura_selected_guild")
              : "";
          if (urlGuild && guilds.some((g) => String(g.id) === urlGuild))
            preferred = urlGuild;
          else if (
            savedGuild &&
            guilds.some((g) => String(g.id) === savedGuild)
          )
            preferred = savedGuild;
          else if (
            data?.current &&
            guilds.some((g) => String(g.id) === String(data.current))
          )
            preferred = String(data.current);
        } catch (_) {
          if (
            data?.current &&
            guilds.some((g) => String(g.id) === String(data.current))
          )
            preferred = String(data.current);
        }

        if (preferred) {
          select.value = preferred;
          this.switchGuild(preferred);
        } else {
          this.currentGuild = null;
        }
      })
      .catch((err) => console.warn("[Music] Failed to load guilds:", err));
  }

  switchGuild(guildId) {
    if (!this.isValidGuildId(guildId)) {
      this.currentGuild = null;
      return;
    }
    this.currentGuild = guildId;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("naura_selected_guild", guildId);
      }
    } catch (_) {}
    this.joinGuildRoom(guildId);
    this.loadGuildState(guildId);
    this.loadGuildSettings(guildId);
  }

  joinGuildRoom(guildId) {
    if (!this.isValidGuildId(guildId)) return;
    if (this.socket?.connected) {
      this.socket.emit("join_guild_music", guildId);
    }
  }

  loadGuildState(guildId) {
    if (!this.isValidGuildId(guildId)) return;
    fetch(`/api/music/state?guildId=${encodeURIComponent(guildId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data && data.success) {
          this.updatePlayer(data);
        }
      })
      .catch(() => {});
  }

  loadGuildSettings(guildId) {
    if (!this.isValidGuildId(guildId)) return;
    fetch(`/api/music/guild/${encodeURIComponent(guildId)}/settings`)
      .then((r) => r.json())
      .then((data) => {
        const volEl = document.getElementById("musicVolume");
        const djRoleEl = document.getElementById("musicDJRole");
        if (volEl && data?.volume !== undefined) volEl.value = data.volume;
        if (djRoleEl && data?.djRole !== undefined)
          djRoleEl.value = data.djRole;
      })
      .catch(() => {});
  }

  updatePlayer(data) {
    if (!data) return;
    if (
      data.guildId &&
      this.currentGuild &&
      String(data.guildId) !== String(this.currentGuild)
    ) {
      return;
    }

    const track = data.currentTrack || null;
    const isPlaying =
      data.playing !== undefined
        ? Boolean(data.playing)
        : Boolean(data.isPlaying && !data.isPaused);
    const title = track ? track.title : data.title || "Tidak Ada Lagu Diputar";
    const author = track
      ? track.author
      : data.author ||
        (this.currentGuild ? "Antrian kosong" : "Pilih server untuk memulai");
    const durationSec = track
      ? Math.floor((Number(track.duration) || 0) / 1000)
      : Number(data.totalTime) || 0;
    const currentSec = track
      ? Math.floor((Number(track.position) || 0) / 1000)
      : Number(data.currentTime) || 0;
    const progress =
      data.progress !== undefined
        ? Number(data.progress) || 0
        : durationSec > 0
          ? Math.min(100, Math.round((currentSec / durationSec) * 100))
          : 0;
    const artwork = track?.artwork || track?.thumbnail || data.thumbnail || "";

    const titleEl =
      document.getElementById("musicNowPlayingTitle") ||
      document.getElementById("nowPlayingTitle");
    const artistEl =
      document.getElementById("musicNowPlayingArtist") ||
      document.getElementById("nowPlayingArtist");
    const progressEl =
      document.getElementById("musicProgressFill") ||
      document.getElementById("nowPlayingProgress");
    const currentTimeEl =
      document.getElementById("musicCurrentTime") ||
      document.getElementById("nowPlayingCurrentTime");
    const totalTimeEl =
      document.getElementById("musicTotalTime") ||
      document.getElementById("nowPlayingTotalTime");
    const playIcon = document.getElementById("musicPlayIcon");
    const artworkImg = document.getElementById("musicArtworkImg");
    const disc = document.getElementById("musicArtworkDisc");
    const eqBars = document.getElementById("musicEqualizerBars");

    if (titleEl) titleEl.textContent = title || "Tidak Ada Lagu Diputar";
    if (artistEl) artistEl.textContent = author || "Antrian kosong";
    if (progressEl) progressEl.style.width = `${progress}%`;
    if (currentTimeEl) currentTimeEl.textContent = this.formatTime(currentSec);
    if (totalTimeEl) totalTimeEl.textContent = this.formatTime(durationSec);
    if (playIcon)
      playIcon.className = isPlaying ? "fa-solid fa-pause" : "fa-solid fa-play";
    if (disc) disc.classList.toggle("playing", isPlaying);
    if (eqBars) eqBars.classList.toggle("eq-playing", isPlaying);

    // Artwork
    const safeArtwork = this.safeImageUrl(artwork);
    if (artworkImg && safeArtwork) {
      artworkImg.src = safeArtwork;
      artworkImg.style.opacity = "1";
    } else if (artworkImg) {
      artworkImg.style.opacity = "0";
    }

    // Source badge
    const sourceBadge = document.getElementById("musicSourceBadge");
    if (sourceBadge)
      sourceBadge.textContent = track?.source || data.source || "Naura Audio";

    // Node badge
    const nodeBadge = document.getElementById("musicNodeBadge");
    const nodeName =
      typeof data.node === "object" ? data.node?.name : data.node;
    if (nodeBadge) nodeBadge.textContent = `Node: ${nodeName || "-"}`;

    // Bitrate & ping
    const bitrateEl = document.getElementById("musicBitrate");
    if (bitrateEl) bitrateEl.textContent = `${data.bitrate || "-"} kbps`;
    const pingEl = document.getElementById("musicPing");
    const nodePing =
      typeof data.node === "object" ? data.node?.latency : data.ping;
    if (pingEl) pingEl.textContent = `${nodePing ?? "-"} ms`;

    if (Array.isArray(data.queue)) {
      this.updateQueue(data.queue);
    }
  }

  updateQueue(data) {
    const container = document.getElementById("musicQueueList");
    if (!container) return;

    if (!data || !data.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding:var(--space-8); border:none; background:transparent;">
          <div class="empty-state-icon" style="background:var(--ui-primary-glow); border-color:var(--hairline-brand); color:var(--ui-primary);">
            <i class="fa-solid fa-music" style="font-size:2rem;"></i>
          </div>
          <h3 class="empty-state-title">Antrian Kosong</h3>
          <p class="empty-state-body">Tambahkan lagu dari YouTube, Spotify, SoundCloud, atau cari langsung.</p>
          <button type="button" class="btn btn-primary btn-sm" id="musicEmptyBtnSearch2" style="margin-top:var(--space-3);">
            <i class="fa-solid fa-search" aria-hidden="true"></i> Cari Lagu
          </button>
        </div>
      `;
      document
        .getElementById("musicEmptyBtnSearch2")
        ?.addEventListener("click", () => this.focusSearch());
      return;
    }

    container.innerHTML = data
      .map(
        (track, i) => `
      <div class="card" style="padding:var(--space-3); display:flex; align-items:center; gap:var(--space-3); ${i === 0 ? "border-color:var(--hairline-brand); background:var(--ui-primary-glow);" : ""} ${data.current === i ? "box-shadow:0 0 16px var(--ui-primary-glow);" : ""}" data-index="${i}">
        <div style="width:44px; height:44px; border-radius:var(--radius-md); background:var(--ui-primary-glow); border:1px solid var(--hairline-brand); display:flex; align-items:center; justify-content:center; font-size:1.1rem; color:var(--ui-primary); flex-shrink:0;">${i + 1}</div>
        <img src="${this.safeImageUrl(track.thumbnail)}" alt="" style="width:44px; height:44px; border-radius:var(--radius-md); object-fit:cover; flex-shrink:0;" onerror="this.style.display='none'">
        <div style="flex:1; min-width:0;">
          <div style="font-weight:600; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.escapeHtml(track.title)}</div>
          <div style="font-size:var(--text-xs); color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.escapeHtml(track.author)} · ${this.formatTime(track.duration)}</div>
        </div>
        <div style="display:flex; gap:var(--space-1);">
          <button type="button" class="btn btn-icon-only btn-ghost btn-sm" data-action="moveUp" aria-label="Naikkan" title="Naikkan"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
          <button type="button" class="btn btn-icon-only btn-ghost btn-sm" data-action="moveDown" aria-label="Turunkan" title="Turunkan"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>
          <button type="button" class="btn btn-icon-only btn-ghost btn-sm" data-action="remove" aria-label="Hapus" title="Hapus"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
        </div>
      </div>
    `,
      )
      .join("");

    // Add action listeners
    container.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = parseInt(btn.closest("[data-index]")?.dataset.index);
        const action = btn.dataset.action;
        this.queueAction(action, index);
      });
    });
  }

  filterQueue(query) {
    const items = document.querySelectorAll("#musicQueueList [data-index]");
    const q = query.toLowerCase();
    items.forEach((item) => {
      const text = item.textContent.toLowerCase();
      item.style.display = text.includes(q) ? "flex" : "none";
    });
  }

  queueAction(action, index) {
    if (!this.currentGuild) return;
    this.socket?.emit("music:queue:action", {
      guildId: this.currentGuild,
      action,
      index,
    });
  }

  updateNodes(data) {
    const tbody = document.getElementById("musicNodesTable");
    if (!tbody || !data) return;

    tbody.innerHTML =
      (data.nodes || [])
        .map(
          (node) => `
      <tr>
        <td style="font-weight:600; color:var(--ink);">${this.escapeHtml(node.name)}</td>
        <td><span class="badge ${node.status === "connected" ? "badge-success" : "badge-error"}" style="font-size:var(--text-xs);">${this.escapeHtml(node.status)}</span></td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.escapeHtml(node.region || "-")}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.escapeHtml(node.players || 0)}</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.escapeHtml(node.cpu || 0)}%</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.escapeHtml(node.memory || 0)}MB</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.escapeHtml(node.ping || 0)}ms</td>
        <td style="font-family:var(--font-mono); font-size:var(--text-xs);">${this.formatUptime(node.uptime || 0)}</td>
        <td>
          <button type="button" class="btn btn-ghost btn-sm" data-action="restart" data-node="${this.escapeAttribute(node.name)}" aria-label="Restart node"><i class="fa-solid fa-rotate" aria-hidden="true"></i></button>
        </td>
      </tr>
    `,
        )
        .join("") ||
      '<tr><td colspan="9" style="text-align:center; padding:var(--space-6); color:var(--text-muted);">Tidak ada node Naura Audio aktif</td></tr>';

    tbody.querySelectorAll('[data-action="restart"]').forEach((btn) => {
      btn.addEventListener("click", () => this.restartNode(btn.dataset.node));
    });
  }

  updateSearchResults(data) {
    const container = document.getElementById("musicSearchResults");
    if (!container || !data) return;

    if (!data.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding:var(--space-6); border:none; background:transparent;">
          <div class="empty-state-icon" style="background:var(--amber-dim); border-color:rgba(245,158,11,0.3); color:var(--color-warning);">
            <i class="fa-solid fa-search" style="font-size:1.5rem;"></i>
          </div>
          <h3 class="empty-state-title">Tidak Ditemukan</h3>
          <p class="empty-state-body">Coba kata kunci lain atau sumber berbeda.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = data
      .map(
        (track) => `
      <div class="card" style="padding:var(--space-3); display:flex; align-items:center; gap:var(--space-3); cursor:pointer;" data-track='${this.escapeAttribute(JSON.stringify(track))}'>
        <img src="${this.safeImageUrl(track.thumbnail)}" alt="" style="width:48px; height:48px; border-radius:var(--radius-md); object-fit:cover; flex-shrink:0;" onerror="this.style.display='none'">
        <div style="flex:1; min-width:0;">
          <div style="font-weight:600; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.escapeHtml(track.title)}</div>
          <div style="font-size:var(--text-xs); color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.escapeHtml(track.author)} · ${this.formatTime(track.duration)} · ${this.escapeHtml(track.source)}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="add" aria-label="Tambah ke antrian">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
      </div>
    `,
      )
      .join("");

    container.querySelectorAll('[data-action="add"]').forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const track = JSON.parse(
          btn.closest("[data-track]")?.dataset.track || "{}",
        );
        this.addToQueue(track);
      });
    });
  }

  search() {
    const input = document.getElementById("musicSearchInput");
    const query = input?.value?.trim();
    if (!query || !this.currentGuild) return;

    this.socket?.emit("music:search", {
      guildId: this.currentGuild,
      query,
      source: this.searchSource,
    });
  }

  addToQueue(track) {
    if (!this.currentGuild) return;
    this.socket?.emit("music:queue:add", { guildId: this.currentGuild, track });
    NauraOS.showToast({
      title: "Ditambahkan",
      message: `${track.title} masuk antrian`,
      type: "success",
    });
  }

  clearQueue() {
    if (!this.isValidGuildId(this.currentGuild)) return;
    if (confirm("Bersihkan seluruh antrian?")) {
      this.sendCommand("clear");
    }
  }

  togglePlayPause() {
    this.sendCommand("playpause");
  }

  sendCommand(command, params = {}) {
    if (!this.isValidGuildId(this.currentGuild)) {
      if (
        typeof window !== "undefined" &&
        typeof window.showToast === "function"
      ) {
        window.showToast({
          title: "Pilih Server",
          message:
            "Pilih server terlebih dahulu sebelum mengatur pemutar musik.",
          type: "warning",
        });
      }
      return;
    }
    const action = command === "next" ? "skip" : command;
    const value = params.volume !== undefined ? params.volume : params.value;
    const payload = { guildId: this.currentGuild, action, value };
    if (this.socket?.connected) {
      this.socket.emit("music_control", payload);
    } else {
      fetch("/api/music/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
  }

  focusSearch() {
    document.getElementById("musicSearchInput")?.focus();
  }

  focusQueue() {
    document.getElementById("musicQueueSearch")?.focus();
  }

  startDJ() {
    if (!this.currentGuild) return;
    const mode = document.getElementById("musicDJMode")?.value;
    const genre = document.getElementById("musicDJGenre")?.value;
    const energy = document.getElementById("musicDJEnergy")?.value;
    const duration = document.getElementById("musicDJDuration")?.value;

    this.socket?.emit("music:dj:start", {
      guildId: this.currentGuild,
      mode,
      genre,
      energy: parseFloat(energy),
      duration: parseInt(duration),
    });
    NauraOS.showToast({
      title: "AI DJ Dimulai",
      message: `Mode ${mode} aktif`,
      type: "success",
    });
  }

  stopDJ() {
    if (!this.currentGuild) return;
    this.socket?.emit("music:dj:stop", { guildId: this.currentGuild });
    NauraOS.showToast({ title: "AI DJ Dihentikan", type: "info" });
  }

  showLyrics() {
    NauraOS.showModal({
      title: "Lirik Lagu",
      content:
        '<div class="empty-state" style="padding:var(--space-8);"><div class="empty-state-icon"><i class="fa-solid fa-music" style="font-size:2rem;"></i></div><h3 class="empty-state-title">Lirik Belum Tersedia</h3><p class="empty-state-body">Fitur lirik akan hadir di update mendatang.</p></div>',
      actions: [{ label: "Tutup", variant: "btn-primary", onClick: () => {} }],
    });
  }

  restartNode(nodeName) {
    if (!this.currentGuild) return;
    if (confirm(`Restart node ${nodeName}?`)) {
      this.socket?.emit("music:node:restart", {
        guildId: this.currentGuild,
        node: nodeName,
      });
    }
  }

  saveMusicSettings() {
    if (!this.currentGuild) return;
    const settings = {
      defaultVolume: document.getElementById("musicDefaultVolume")?.value,
      defaultQuality: document.getElementById("musicDefaultQuality")?.value,
      normalize: document.getElementById("musicNormalize")?.checked,
      autoplay: document.getElementById("musicAutoplay")?.checked,
      crossfadeEnabled: document.getElementById("musicCrossfadeEnabled")
        ?.checked,
      crossfadeDuration: document.getElementById("musicCrossfadeDuration")
        ?.value,
      djEnabled: document.getElementById("musicDJEnabled")?.checked,
      djDefaultMode: document.getElementById("musicDJDefaultMode")?.value,
      djCooldown: document.getElementById("musicDJCooldown")?.value,
      allowDJ: document.getElementById("musicAllowDJ")?.checked,
      djRoleOnly: document.getElementById("musicDJRoleOnly")?.checked,
      djRole: document.getElementById("musicDJRole")?.value,
      maxQueue: document.getElementById("musicMaxQueue")?.value,
      maxSongDuration: document.getElementById("musicMaxSongDuration")?.value,
    };

    fetch(`/api/music/guild/${this.currentGuild}/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    })
      .then((r) => r.json())
      .then(() => {
        NauraOS.showToast({
          title: "Tersimpan",
          message: "Pengaturan musik diperbarui",
          type: "success",
        });
      })
      .catch((err) => {
        NauraOS.showToast({
          title: "Error",
          message: "Gagal menyimpan pengaturan",
          type: "error",
        });
        console.error("[Music] Save settings failed:", err);
      });
  }

  formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }

  formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}j ${hours}j`;
    if (hours > 0) return `${hours}j ${mins}m`;
    return `${mins}m`;
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  escapeAttribute(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  }

  safeImageUrl(value) {
    try {
      const url = new URL(String(value));
      return url.protocol === "https:" ? this.escapeAttribute(url.href) : "";
    } catch (_) {
      return "";
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.musicPage = new MusicPage();
});
