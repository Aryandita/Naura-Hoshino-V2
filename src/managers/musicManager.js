"use strict";

// Lokasi: src/managers/musicManager.js
const fs = require("fs");
const path = require("path");
const { Collection } = require("discord.js");
const { logger } = require("./logger");
const ui = require("../config/ui");
const { lavalinkClusterManager } = require("./lavalinkClusterManager");
const {
  extractHttpStatusCode,
  isUpstreamGatewayError,
} = require("./lavalink/circuitBreaker");

let PoruCtor = null;

function loadPoru() {
  if (!PoruCtor) {
    ({ Poru: PoruCtor } = require("poru"));
  }
  return PoruCtor;
}

const SAVED_QUEUE_TTL_MS = 3600000;
const LAVALINK_REST_TIMEOUT_MS = 8000;
const LAVALINK_RESOLVE_TOTAL_TIMEOUT_MS = 18000;

function withTimeout(promise, timeoutMs, errorMessage = "Operation timed out") {
  const ms = Number(timeoutMs);
  if (!Number.isFinite(ms) || ms <= 0) {
    return Promise.resolve(promise);
  }
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(errorMessage);
      err.code = "ETIMEDOUT";
      reject(err);
    }, ms);
    if (timer.unref) timer.unref();
  });
  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(
    () => {
      if (timer) clearTimeout(timer);
    },
  );
}

function isRestTimeoutError(err) {
  if (!err) return false;
  const code = String(err.code || "").toUpperCase();
  const name = String(err.name || "");
  const msg = String(err.message || err || "");
  return (
    code === "ETIMEDOUT" ||
    code === "ABORT_ERR" ||
    name === "TimeoutError" ||
    name === "AbortError" ||
    /timed out|timeout|aborted/i.test(msg)
  );
}

function createAbortSignal(timeoutMs) {
  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
  ) {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (timer.unref) timer.unref();
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

class MusicManager {
  constructor(client) {
    this.client = client;
    if (client) {
      client.musicManager = this;
      if (!client.poru) {
        Object.defineProperty(client, "poru", {
          get: () => this.poru,
          configurable: true,
          enumerable: true,
        });
      }
    }
    this.ui = ui;
    this.uiCache = new Collection();
    this._poru = null;
    this._eventsLoaded = false;
    this.duplicateFilterStates = new Map();
    this.trackHistories = new Map();
    this.savedQueues = new Map();
    this.skipVotes = new Map();
    this.sleepTimers = new Map();
    this.stay24_7States = new Map();
    this.prebufferDelayMs = 300;
    const VoiceManager = require("./voiceManager");
    this.voiceConnectionGuard = VoiceManager.voiceConnectionGuard;
  }

  get poru() {
    return this.ensurePoru();
  }

  get youtubeCookieConfig() {
    return lavalinkClusterManager.getYoutubeCookieConfig();
  }

  buildNodes() {
    const env = require("../config/env");
    const rawNodes = env.LAVA_NODES;
    let configuredNodes = [];

    if (rawNodes) {
      // 1. Format JSON Array: [{"name":"...","host":"...","port":2333,"password":"...","secure":false}]
      try {
        const nodes = JSON.parse(rawNodes);
        if (Array.isArray(nodes) && nodes.length > 0) {
          configuredNodes = nodes.map((node, index) => ({
            name: node.name || `Naura Node ${index + 1}`,
            host: String(node.host || "localhost").trim(),
            port: parseInt(node.port, 10) || 2333,
            password: String(node.password || "youshallnotpass").trim(),
            secure:
              node.secure === true || String(node.secure).trim() === "true",
          }));
        }
      } catch (_) {
        // 2. Format Comma-Separated: "Node1@host1:port1:pass1:false,Node2@host2:port2:pass2:true"
        if (typeof rawNodes === "string" && rawNodes.includes(":")) {
          const list = rawNodes
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
          if (list.length > 0) {
            const parsed = [];
            list.forEach((item, idx) => {
              let name = `Naura Node ${idx + 1}`;
              let target = item;
              if (target.includes("@")) {
                const parts = target.split("@");
                name = parts[0];
                target = parts[1];
              }
              const segments = target.split(":");
              if (segments.length >= 2) {
                const host = segments[0];
                const port = parseInt(segments[1], 10) || 2333;
                const password = segments[2] || "youshallnotpass";
                const secure = segments[3] === "true" || port === 443;
                parsed.push({ name, host, port, password, secure });
              }
            });
            if (parsed.length > 0) configuredNodes = parsed;
          }
        }
        if (configuredNodes.length === 0) {
          logger.error(
            "[Music] Gagal parse LAVA_NODES, kembali ke mode multi-env / fallback.",
          );
        }
      }
    }

    if (configuredNodes.length === 0) {
      // 3. Scan numbered environment variables via centralized env manager
      configuredNodes = env.getLavalinkNumberedNodes();
    }

    // Bangun daftar node bertingkat (Tier 1: Private, Tier 2: Sekunder, Tier 3: Public Fallback Pool)
    const tieredNodes =
      lavalinkClusterManager.buildTieredNodeList(configuredNodes);
    const cookieConfig = this.youtubeCookieConfig;
    for (const node of tieredNodes) {
      node.cookieConfig = cookieConfig;
    }
    return tieredNodes;
  }

  ensurePoru() {
    if (this._poru) return this._poru;

    const Poru = loadPoru();

    const env = require("../config/env");
    const options = {
      library: "discord.js",
      defaultPlatform: env.MUSIC_DEFAULT_SEARCH || "scsearch",
      clientName: "Naura-Hoshino-Music-System/3.1",
      plugins: [],
    };

    // Inisialisasi Poru Native Mode (Lavalink v4 / LavaSrc)
    this._poru = new Poru(this.client, this.buildNodes(), options);
    this._enhancePoruClusterRouting(this._poru);
    this.loadPoruEvents();

    lavalinkClusterManager.setPoru(this._poru);
    return this._poru;
  }

  /**
   * Pasang pengaman REST (HTML/gateway 502) dan batas reconnect aman pada node Poru.
   * Mencegah error HTML 502 merusak Response parser serta mencegah throw di dalam setTimeout reconnect.
   * @param {object} node
   * @param {object} [poru]
   */
  _guardPoruNode(node, poru = this._poru) {
    if (!node || node._nauraGuarded) return node;
    node._nauraGuarded = true;

    const nodeName = node.name || node.options?.name || "Unknown";
    const getRestTimeoutMs = () =>
      Number(node._restTimeoutMs || this.restTimeoutMs) ||
      LAVALINK_REST_TIMEOUT_MS;

    const parseRestText = (rawText, statusCode, requestPath) => {
      const trimmed = String(rawText || "").trim();
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          return JSON.parse(trimmed);
        } catch (_) {
          // Bukan JSON valid; lanjut periksa indikasi error HTML/gateway
        }
      }
      if (
        statusCode >= 500 ||
        isUpstreamGatewayError(trimmed) ||
        trimmed.startsWith("<")
      ) {
        const status = statusCode || extractHttpStatusCode(trimmed);
        lavalinkClusterManager.recordNodeError(
          nodeName,
          new Error(
            `Upstream REST HTTP ${status || "502/HTML"} from node ${nodeName}`,
          ),
        );
        if (/\/loadtracks\b/i.test(String(requestPath || ""))) {
          return {
            loadType: "error",
            data: {
              message: `Upstream HTTP ${status || "502/Gateway"} from node ${nodeName}`,
              severity: "common",
              cause: "UPSTREAM_HTTP_GATEWAY",
            },
          };
        }
        return null;
      }
      return rawText;
    };

    const handleGetError = (err, requestPath) => {
      const timedOut = isRestTimeoutError(err);
      if (timedOut || isUpstreamGatewayError(err)) {
        lavalinkClusterManager.recordNodeError(nodeName, err);
      }
      if (/\/loadtracks\b/i.test(String(requestPath || ""))) {
        return {
          loadType: "error",
          data: {
            message: err?.message || "Lavalink REST request failed",
            severity: "common",
            cause: timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_HTTP_GATEWAY",
          },
        };
      }
      return null;
    };

    const isRealPoruRest =
      node.rest &&
      node.rest.constructor?.name === "Rest" &&
      typeof node.rest.url === "string";

    if (isRealPoruRest) {
      const execRestFetch = async (method, endpoint, body) => {
        const timeoutMs = getRestTimeoutMs();
        const { signal, cleanup } = createAbortSignal(timeoutMs);
        try {
          const fetchOpts = {
            method,
            headers: node.rest.headers,
            signal,
          };
          if (body !== undefined) {
            fetchOpts.body = JSON.stringify(body);
          }
          const res = await globalThis.fetch(
            node.rest.url + endpoint,
            fetchOpts,
          );
          const rawText = await res.text();
          if (method === "GET") {
            const parsed = parseRestText(
              rawText,
              res.status >= 500 ? res.status : 0,
              endpoint,
            );
            return parsed;
          }
          if (!res.ok) {
            if (res.status >= 500 || isUpstreamGatewayError(rawText)) {
              lavalinkClusterManager.recordNodeError(
                nodeName,
                new Error(
                  `Upstream REST HTTP ${res.status} (${method} ${endpoint}) from node ${nodeName}`,
                ),
              );
            }
            return null;
          }
          const trimmed = rawText.trim();
          if (!trimmed) return null;
          if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            return JSON.parse(trimmed);
          }
          return rawText;
        } catch (err) {
          if (method === "GET") {
            return handleGetError(err, endpoint);
          }
          if (isRestTimeoutError(err) || isUpstreamGatewayError(err)) {
            lavalinkClusterManager.recordNodeError(nodeName, err);
          }
          return null;
        } finally {
          cleanup();
        }
      };

      node.rest.get = async (requestPath) => execRestFetch("GET", requestPath);
      node.rest.patch = async (endpoint, body) =>
        execRestFetch("PATCH", endpoint, body);
      node.rest.post = async (endpoint, body) =>
        execRestFetch("POST", endpoint, body);
      node.rest.delete = async (endpoint) => execRestFetch("DELETE", endpoint);
    } else if (node.rest && typeof node.rest.get === "function") {
      const origGet = node.rest.get.bind(node.rest);
      node.rest.get = async (requestPath, ...restArgs) => {
        try {
          const timeoutMs = getRestTimeoutMs();
          const result = await withTimeout(
            origGet(requestPath, ...restArgs),
            timeoutMs,
            `Lavalink REST timeout (${timeoutMs}ms) on node ${nodeName}`,
          );
          if (typeof result === "string") {
            return parseRestText(result, 0, requestPath);
          }
          return result;
        } catch (err) {
          return handleGetError(err, requestPath);
        }
      };
    }

    if (typeof node.reconnect === "function") {
      const origReconnect = node.reconnect.bind(node);
      node.reconnect = async (...reconnectArgs) => {
        if (node.isDestroyed) return;
        const maxTries = Number(node.reconnectTries) || 5;
        const currentAttempt = Number(node.attempt) || 1;

        if (currentAttempt > maxTries) {
          if (node.reconnectAttempt) {
            clearTimeout(node.reconnectAttempt);
            node.reconnectAttempt = null;
          }
          lavalinkClusterManager.quarantineNode(
            nodeName,
            `Reconnect attempts exceeded (${currentAttempt}/${maxTries})`,
            600000,
          );
          logger.warn(
            `[Lavalink] Menghentikan loop reconnect node "${nodeName}" setelah ${maxTries} percobaan.`,
          );
          return;
        }

        if (lavalinkClusterManager.isNodeQuarantined(nodeName)) {
          const peerHealthy =
            poru?.nodes &&
            typeof poru.nodes.values === "function" &&
            [...poru.nodes.values()].some(
              (peer) =>
                peer &&
                peer.name !== nodeName &&
                Boolean(peer.isConnected ?? peer.connected) &&
                !lavalinkClusterManager.isNodeQuarantined(peer.name),
            );
          if (peerHealthy) {
            if (node.reconnectAttempt) {
              clearTimeout(node.reconnectAttempt);
              node.reconnectAttempt = null;
            }
            logger.debug(
              `[Lavalink] Menunda reconnect node terkarantina "${nodeName}" karena node sehat lain tersedia.`,
            );
            return;
          }
        }

        return origReconnect(...reconnectArgs);
      };
    }

    return node;
  }

  /**
   * Memperkuat Poru dengan pemilihan node cerdas, multi-node resolve fallback,
   * dan perbaikan bug state isPlaying pada TrackEndEvent (loadFailed).
   * @param {object} poru
   */
  _enhancePoruClusterRouting(poru) {
    if (!poru || poru._nauraEnhanced) return;
    poru._nauraEnhanced = true;

    if (poru.nodes && typeof poru.nodes.values === "function") {
      for (const existingNode of poru.nodes.values()) {
        this._guardPoruNode(existingNode, poru);
      }
      if (typeof poru.nodes.set === "function") {
        const origNodesSet = poru.nodes.set.bind(poru.nodes);
        poru.nodes.set = (key, node) => {
          this._guardPoruNode(node, poru);
          return origNodesSet(key, node);
        };
      }
    }

    const scoreNode = (node, querySource = "") => {
      if (!node || !Boolean(node.isConnected ?? node.connected)) return 1e9;
      const rawPenalties =
        (Number(node.penalties) || 0) + (Number(node._extraPenalties) || 0);
      // Batasi penalti bawaan CPU publik (< 500) agar node sehat seperti Millohost tidak kalah oleh node mati,
      // namun tetap hormati penalti tinggi (>= 500) yang diberikan oleh trackError saat stream gagal.
      let score =
        rawPenalties >= 500 ? rawPenalties : Math.min(150, rawPenalties);
      const name = String(node.name || "");
      const caps = lavalinkClusterManager.getCapabilities(name);

      if (lavalinkClusterManager.isNodeQuarantined(name)) {
        score += 100000;
      }

      // Hyperion (youtube-plugin 1.18.1) & Serenetia (REST HTML error) dideprioritaskan ke urutan paling bawah
      if (caps?.hasBrokenYoutube || /hyperion/i.test(name)) {
        score += 50000;
      }
      if (
        /serenetia/i.test(name) ||
        (!caps && lavalinkClusterManager.nodeCapabilities.size > 0)
      ) {
        score += 40000;
      }

      // Prioritaskan node berdasarkan kapabilitas sumber yang diminta
      if (querySource === "scsearch" || querySource === "spsearch") {
        if (caps?.hasYtSosor || /millohost/i.test(name)) {
          score -= 8000;
        } else if (caps?.hasLavaSrc) {
          score -= 3000;
        } else if (caps && !caps.hasSoundCloud) {
          score += 20000;
        }
      } else if (querySource === "http") {
        if (caps && caps.hasHttp === false) {
          score += 50000;
        } else if (caps?.hasHttp || /millohost|glaceyt$/i.test(name)) {
          score -= 2000;
        }
      } else {
        // Default (YouTube / general player): prioritaskan node dengan HTTP + YouTube + SoundCloud sehat (GlaceYT & Millohost)
        if (caps?.hasYtSosor || /millohost/i.test(name)) {
          score -= 1200;
        } else if (/^glaceyt$/i.test(name)) {
          score -= 1000;
        } else if (caps?.hasLavaSrc) {
          score -= 300;
        }
        if ((caps && caps.hasHttp === false) || /glaceyt-2/i.test(name)) {
          score += 500;
        }
      }

      const tier = lavalinkClusterManager.nodeTiers?.get(name) || 3;
      score += tier * 50;
      return score;
    };

    Object.defineProperty(poru, "leastUsedNodes", {
      get() {
        return [...this.nodes.values()]
          .filter((node) => Boolean(node.isConnected ?? node.connected))
          .sort((a, b) => scoreNode(a) - scoreNode(b));
      },
      configurable: true,
    });

    const self = this;

    const origResolve = poru.resolve.bind(poru);
    poru.resolve = async ({ query, source, requester }, preferredNode) => {
      if (
        !poru.isActivated &&
        self.client?.isReady?.() &&
        typeof poru.init === "function"
      ) {
        try {
          await Promise.resolve(poru.init(self.client));
        } catch (initErr) {
          logger.warn(
            `[MusicManager] Auto-init Poru saat resolve gagal: ${initErr?.message || initErr}`,
          );
        }
      }
      if (!poru.isActivated) {
        throw new Error("You have to init poru in your ready event");
      }

      const qStr = String(query || "");
      const prefixMatch = qStr.match(
        /^(ytsearch|ytmsearch|scsearch|spsearch|amsearch|dzsearch):(.*)$/i,
      );
      let normalizedQuery = qStr;
      let normalizedSource = source;
      if (prefixMatch) {
        normalizedSource = prefixMatch[1].toLowerCase();
        normalizedQuery = prefixMatch[2].trim();
      }

      let querySource = String(
        normalizedSource || poru.options?.defaultPlatform || "ytsearch",
      ).toLowerCase();
      if (/^scsearch:/i.test(qStr)) querySource = "scsearch";
      else if (/^spsearch:|spotify\.com/i.test(qStr)) querySource = "spsearch";
      else if (/^ytmsearch:/i.test(qStr)) querySource = "ytmsearch";
      else if (/^ytsearch:|youtube\.com|youtu\.be/i.test(qStr))
        querySource = "ytsearch";
      else if (/^https?:\/\//i.test(qStr)) querySource = "http";

      const allConnected = [...poru.nodes.values()].filter((n) =>
        Boolean(n.isConnected ?? n.connected),
      );
      const healthyConnected = allConnected.filter(
        (n) => !lavalinkClusterManager.isNodeQuarantined(n.name),
      );
      const connectedNodes = (
        healthyConnected.length > 0 ? healthyConnected : allConnected
      ).sort((a, b) => scoreNode(a, querySource) - scoreNode(b, querySource));

      if (
        preferredNode &&
        Boolean(preferredNode.isConnected ?? preferredNode.connected)
      ) {
        const idx = connectedNodes.findIndex(
          (n) => n.name === preferredNode.name,
        );
        if (idx > 0) {
          connectedNodes.splice(idx, 1);
          connectedNodes.unshift(preferredNode);
        } else if (idx === -1) {
          connectedNodes.unshift(preferredNode);
        }
      }

      const perNodeTimeoutMs =
        Number(poru._restTimeoutMs || self.restTimeoutMs) ||
        LAVALINK_REST_TIMEOUT_MS;
      const totalTimeoutMs =
        Number(poru._resolveTimeoutMs || self.resolveTotalTimeoutMs) ||
        LAVALINK_RESOLVE_TOTAL_TIMEOUT_MS;

      if (connectedNodes.length === 0) {
        return withTimeout(
          origResolve(
            { query: normalizedQuery, source: normalizedSource, requester },
            preferredNode,
          ),
          perNodeTimeoutMs,
          "Lavalink resolve timeout (no connected node)",
        );
      }

      const deadline = Date.now() + totalTimeoutMs;
      let lastRes = null;
      let lastErr = null;

      for (const candidateNode of connectedNodes) {
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          if (!lastErr) {
            const timeoutErr = new Error(
              `Lavalink resolve exceeded total budget (${totalTimeoutMs}ms)`,
            );
            timeoutErr.code = "ETIMEDOUT";
            lastErr = timeoutErr;
          }
          break;
        }
        const nodeBudgetMs = Math.min(
          Number(candidateNode._restTimeoutMs) || perNodeTimeoutMs,
          remainingMs,
        );
        try {
          const res = await withTimeout(
            origResolve(
              { query: normalizedQuery, source: normalizedSource, requester },
              candidateNode,
            ),
            nodeBudgetMs,
            `Lavalink node "${candidateNode.name}" resolve timeout (${nodeBudgetMs}ms)`,
          );
          lastRes = res;
          const hasTracks =
            res &&
            Array.isArray(res.tracks) &&
            res.tracks.length > 0 &&
            !["error", "empty", "LOAD_FAILED", "NO_MATCHES"].includes(
              res.loadType,
            );

          if (hasTracks) {
            for (const t of res.tracks) {
              if (t && typeof t === "object") {
                t._resolvedNodeName = candidateNode.name;
              }
            }
            return res;
          }
        } catch (err) {
          lastErr = err;
          if (isRestTimeoutError(err) || isUpstreamGatewayError(err)) {
            lavalinkClusterManager.recordNodeError(candidateNode.name, err);
          }
        }
      }

      if (lastRes) return lastRes;
      if (lastErr) throw lastErr;
      return { loadType: "empty", tracks: [], playlistInfo: {} };
    };

    const origCreateConnection = poru.createConnection.bind(poru);
    poru.createConnection = function guardedCreateConnection(options) {
      if (options && options.guildId) {
        const gId = String(options.guildId);
        const VoiceManager = require("./voiceManager");
        if (VoiceManager.hasActiveConnection(gId)) {
          VoiceManager.cleanTeardownConnection(gId);
        }
      }
      return origCreateConnection(options);
    };

    poru.on("playerCreate", (player) => {
      if (!player || player._nauraPatched) return;
      player._nauraPatched = true;

      if (player.guildId && self.isStay24_7(player.guildId)) {
        player.is247 = true;
        player.is24_7 = true;
      }

      // Perbaiki bug Poru: saat TrackEndEvent dengan reason "loadFailed" atau "replaced",
      // Poru lupa me-reset isPlaying = false dan mengaktifkan cooldown 10 detik palsu.
      const origEventHandler = player.eventHandler.bind(player);
      player.eventHandler = async function patchedEventHandler(data) {
        if (
          data?.type === "TrackEndEvent" &&
          ["loadFailed", "cleanup", "replaced"].includes(data.reason)
        ) {
          this.lastPlayTimestamp = null;
          this.cooldown = null;
          if (data.reason === "loadFailed") {
            this.isPlaying = false;
            if (this.isRecoveringTrack) {
              return;
            }
          }
        }
        return origEventHandler(data);
      };

      // Pastikan player berpindah ke node yang kompatibel bila track berasal dari node fallback,
      // serta terapkan sinkronisasi Voice Gateway lock dan pre-buffering readiness guard
      const origPlay = player.play.bind(player);
      player.play = async function patchedPlay(...args) {
        const VoiceManager = require("./voiceManager");
        const gId = String(this.guildId);

        // 1. Voice Gateway Lock: tunggu jika native voice (misal intro clip) masih aktif
        if (VoiceManager.isVoiceLocked(gId)) {
          logger.info(
            `[MusicManager] Menunggu Voice Lock dilepas oleh "${VoiceManager.getVoiceLockOwner(gId)}" di guild ${gId}...`,
          );
          await VoiceManager.waitForVoiceLock(gId, 15000);
        }

        // 2. Bersihkan sisa sesi native voice jika masih ada yang tertinggal
        if (VoiceManager.hasActiveConnection(gId)) {
          VoiceManager.cleanTeardownConnection(gId);
        }

        // 3. Readiness guard: pastikan koneksi player benar-benar tersambung ke Discord Voice Gateway
        if (!this.isConnected && typeof this.connect === "function") {
          let waitTime = 0;
          const maxWait = 2500;
          while (!this.isConnected && waitTime < maxWait) {
            await new Promise((r) => setTimeout(r, 100));
            waitTime += 100;
          }
        }

        // 4. Pre-buffering guard: saat memulai pemutaran lagu awal atau peralihan dari intro
        const isInitialStart = !this.isPlaying && !this.isPaused;
        if (isInitialStart) {
          const delay =
            typeof self.prebufferDelayMs === "number"
              ? self.prebufferDelayMs
              : 300;
          this.isPrebuffering = true;
          if (delay > 0) {
            await new Promise((r) => setTimeout(r, delay));
          }
          this.isPrebuffering = false;
        }

        const nextTrack = this.queue?.[0] || this.currentTrack;
        const targetNodeName = nextTrack?._resolvedNodeName;
        if (targetNodeName && this.node && this.node.name !== targetNodeName) {
          const currentCaps = lavalinkClusterManager.getCapabilities(
            this.node.name,
          );
          const trackSource = String(
            nextTrack?.info?.sourceName ||
              nextTrack?.info?.originalSource ||
              "",
          ).toLowerCase();
          const needsNodeSwitch =
            nextTrack?._forceNodeSwitch ||
            currentCaps?.hasBrokenYoutube ||
            /hyperion/i.test(this.node.name) ||
            (trackSource === "soundcloud" &&
              !currentCaps?.hasLavaSrc &&
              !/millohost/i.test(this.node.name)) ||
            ((nextTrack?.isTTS || trackSource === "http") &&
              currentCaps?.hasHttp === false);

          if (needsNodeSwitch) {
            await self.switchPlayerNode(this, targetNodeName).catch(() => {});
          }
        }
        return origPlay(...args);
      };
    });
  }

  /**
   * Memindahkan koneksi voice Lavalink player ke node target tanpa memutus sesi Discord.
   * @param {object} player
   * @param {string} targetNodeName
   * @returns {Promise<boolean>}
   */
  async switchPlayerNode(player, targetNodeName) {
    if (!player || !this._poru || !targetNodeName) return false;
    const targetNode = this._poru.nodes.get(targetNodeName);
    if (!targetNode || !Boolean(targetNode.isConnected ?? targetNode.connected))
      return false;
    if (player.node && player.node.name === targetNode.name) return true;

    const oldNode = player.node;
    try {
      if (oldNode?.rest?.destroyPlayer) {
        await oldNode.rest.destroyPlayer(player.guildId).catch(() => {});
      }
      player.node = targetNode;

      const voiceData = player.connection?.voice;
      if (voiceData?.token && voiceData?.sessionId && voiceData?.endpoint) {
        await targetNode.rest.updatePlayer({
          guildId: player.guildId,
          data: {
            voice: voiceData,
            volume: typeof player.volume === "number" ? player.volume : 65,
          },
        });
      } else if (typeof player.connect === "function") {
        player.connect({
          guildId: player.guildId,
          voiceChannel: player.voiceChannel,
          deaf: true,
          mute: player.mute || false,
        });
      }

      logger.info(
        `[MusicManager] Player guild ${player.guildId} dialihkan dari node "${oldNode?.name || "unknown"}" ke "${targetNode.name}".`,
      );
      return true;
    } catch (err) {
      logger.warn(
        `[MusicManager] Gagal mengalihkan node ke "${targetNodeName}": ${err.message}`,
      );
      return false;
    }
  }

  initialize() {
    logger.info("Memulai Ekosistem Lavalink (Native Mode)...");

    const poru = this.ensurePoru();

    const connectPoru = () => {
      try {
        poru.init(this.client);
      } catch (e) {
        logger.error("[Poru Init Error]", e);
      }
    };

    if (this.client.isReady()) {
      connectPoru();
    } else {
      this.client.once("ready", connectPoru);
      this.client.once("clientReady", connectPoru);
    }
  }

  loadPoruEvents() {
    if (this._eventsLoaded || !this._poru) return;
    this._eventsLoaded = true;

    const poru = this._poru;
    const eventsPath = path.join(__dirname, "../music/poru_events");
    if (!fs.existsSync(eventsPath)) return;

    const eventFiles = fs
      .readdirSync(eventsPath)
      .filter(
        (file) =>
          file.endsWith(".js") &&
          !file.endsWith(".test.js") &&
          !file.endsWith(".spec.js"),
      );

    for (const file of eventFiles) {
      try {
        const event = require(`../music/poru_events/${file}`);
        const fallbackName = file.split(".")[0];
        const eventNames = Array.isArray(event.events)
          ? event.events
          : [fallbackName];
        if (typeof event.execute === "function") {
          for (const eventName of eventNames) {
            poru.on(eventName, (...args) =>
              Promise.resolve(event.execute(this, ...args)).catch((err) =>
                logger.error(`[Poru Event Error] ${eventName}:`, err),
              ),
            );
          }
        }
      } catch (err) {
        logger.error(`[Poru Event Error] Gagal memuat ${file}:`, err);
      }
    }

    logger.info(`[Music] ${eventFiles.length} Poru Events dimuat.`);
  }

  async updatePanelEmbed(player) {
    if (!player) return;
    try {
      const cached = this.uiCache.get(player.guildId);
      if (
        !cached ||
        !cached.messageId ||
        typeof cached.generatePayload !== "function"
      )
        return;

      const channel = this.client.channels.cache.get(player.textChannel);
      if (!channel) return;

      const msg = await channel.messages
        .fetch(cached.messageId)
        .catch(() => null);
      if (!msg) return;

      const payload = await cached.generatePayload(player.position || 0, true);
      await msg.edit(payload).catch(() => {});
    } catch (e) {
      logger.debug(
        "[musicManager:updatePanelEmbed] Operasi audio/voice gagal: " +
          (e?.message || e),
      );
    }
  }

  /**
   * Cek apakah filter deteksi lagu duplikat aktif di guild tertentu.
   * @param {string} guildId
   * @returns {boolean}
   */
  isDuplicateFilterEnabled(guildId) {
    if (!guildId) return false;
    const gid = String(guildId);
    if (this.duplicateFilterStates.has(gid)) {
      return this.duplicateFilterStates.get(gid);
    }
    return false;
  }

  /**
   * Atur status filter deteksi lagu duplikat untuk guild tertentu.
   * @param {string} guildId
   * @param {boolean} enabled
   */
  setDuplicateFilterEnabled(guildId, enabled) {
    if (!guildId) return;
    const gid = String(guildId);
    this.duplicateFilterStates.set(gid, Boolean(enabled));
  }

  /**
   * Catat lagu yang baru saja dimainkan ke dalam riwayat 10 lagu terakhir guild.
   * @param {string} guildId
   * @param {object} track
   */
  recordPlayedTrack(guildId, track) {
    if (!guildId || !track || !track.info) return;
    const history = this.trackHistories.get(guildId) || [];
    const info = track.info;
    history.unshift({
      title: String(info.title || "")
        .toLowerCase()
        .trim(),
      author: String(info.author || "")
        .toLowerCase()
        .trim(),
      uri: String(info.uri || ""),
      identifier: String(info.identifier || ""),
      timestamp: Date.now(),
    });
    if (history.length > 10) history.pop();
    this.trackHistories.set(guildId, history);
  }

  /**
   * Cek apakah lagu ini pernah diputar dalam 5 lagu terakhir di guild ini.
   * @param {string} guildId
   * @param {object} track
   * @returns {boolean}
   */
  isRecentDuplicate(guildId, track) {
    if (!guildId || !track || !track.info) return false;
    const history = this.trackHistories.get(guildId);
    if (!history || history.length === 0) return false;

    const recent = history.slice(0, 5);
    const newTitle = String(track.info.title || "")
      .toLowerCase()
      .trim();
    const newUri = String(track.info.uri || "");
    const newId = String(track.info.identifier || "");

    return recent.some((past) => {
      if (newId && past.identifier && newId === past.identifier) return true;
      if (newUri && past.uri && newUri === past.uri) return true;
      if (newTitle && past.title && newTitle === past.title) return true;
      return false;
    });
  }

  /**
   * Menyimpan antrean aktif ke Redis (backup) dan memori (primary).
   * @param {string} guildId
   * @param {object} player
   */
  async saveQueueState(guildId, player) {
    if (!guildId || !player) return;
    if (!player.currentTrack && (!player.queue || player.queue.length === 0)) {
      return;
    }

    const serializeTrack = (t) => {
      const info = t.info || {};
      return {
        title: info.title,
        author: info.author,
        uri: info.uri,
        length: info.length,
        identifier: info.identifier,
        sourceName: info.sourceName,
      };
    };

    const payload = {
      guildId,
      voiceChannel: player.voiceChannel,
      textChannel: player.textChannel,
      currentTrack: player.currentTrack
        ? serializeTrack(player.currentTrack)
        : null,
      position: player.position || 0,
      queue: (player.queue || []).map(serializeTrack),
      volume: player.volume || 100,
      savedAt: Date.now(),
    };

    this.savedQueues.set(guildId, payload);

    try {
      const redisManager = require("./redisManager");
      if (redisManager.isReady) {
        await redisManager.setCache(`music:queue:${guildId}`, payload, 3600);
      }
    } catch (err) {
      logger.warn(
        "[musicManager:saveQueueState] Gagal persist antrean ke Redis: " +
          (err?.message || err),
      );
    }
  }

  /**
   * Mengambil antrean tersimpan dari memori (primary) atau Redis (fallback).
   * @param {string} guildId
   * @returns {Promise<object|null>}
   */
  async getSavedQueueState(guildId) {
    if (!guildId) return null;

    const saved = this.savedQueues.get(guildId);
    if (saved) {
      const savedAt = Number(saved.savedAt);
      if (
        Number.isFinite(savedAt) &&
        savedAt > 0 &&
        Date.now() - savedAt > SAVED_QUEUE_TTL_MS
      ) {
        this.savedQueues.delete(guildId);
        return null;
      }
      return saved;
    }

    try {
      const redisManager = require("./redisManager");
      if (redisManager.isReady) {
        const cached = await redisManager.getCache(`music:queue:${guildId}`);
        if (cached) {
          this.savedQueues.set(guildId, cached);
          return cached;
        }
      }
    } catch (err) {
      logger.debug(
        "[musicManager:getSavedQueueState] Redis queue restore gagal: " +
          (err?.message || err),
      );
    }

    return null;
  }

  /**
   * Menghapus antrean tersimpan dari memori dan Redis.
   * @param {string} guildId
   */
  async clearSavedQueueState(guildId) {
    if (!guildId) return;
    this.savedQueues.delete(guildId);

    try {
      const redisManager = require("./redisManager");
      if (redisManager.isReady) {
        await redisManager.deleteCache(`music:queue:${guildId}`);
      }
    } catch (_) {
      // Abaikan error Redis saat cleanup
    }
  }

  /**
   * Mengambil suara vote skip yang sedang aktif di guild.
   * @param {string} guildId
   * @returns {Set<string>}
   */
  getSkipVotes(guildId) {
    if (!guildId) return new Set();
    if (!this.skipVotes.has(guildId)) {
      this.skipVotes.set(guildId, new Set());
    }
    return this.skipVotes.get(guildId);
  }

  /**
   * Menambahkan vote skip seorang anggota.
   * @param {string} guildId
   * @param {string} userId
   * @returns {{added: boolean, votes: Set<string>}}
   */
  addSkipVote(guildId, userId) {
    const votes = this.getSkipVotes(guildId);
    if (votes.has(userId)) {
      return { added: false, votes };
    }
    votes.add(userId);
    return { added: true, votes };
  }

  /**
   * Mengosongkan suara vote skip (misal saat lagu berganti).
   * @param {string} guildId
   */
  clearSkipVotes(guildId) {
    if (!guildId) return;
    this.skipVotes.delete(guildId);
  }

  /**
   * Memasang sleep timer terpusat dengan efek audio fade-out 15 detik sebelum pemutusan.
   * @param {string} guildId - ID server discord.
   * @param {number} minutes - Durasi dalam menit (0 untuk membatalkan).
   * @param {object} [options={}] - Opsi callback pengujian dan event lifecycle.
   * @param {Function} [options.onFadeStart] - Callback saat fase fade-out dimulai.
   * @param {Function} [options.onExpire] - Callback saat timer selesai dan player diputus.
   * @returns {object|null} Informasi timer yang terdaftar.
   */
  setSleepTimer(guildId, minutes, options = {}) {
    let gid =
      typeof guildId === "object" && guildId !== null ? guildId.id : guildId;
    if (!gid) return null;
    gid = String(gid);

    let numMinutes = Number(minutes);
    if (isNaN(numMinutes) && typeof options === "number") {
      numMinutes = Number(options);
    }

    // Bersihkan timer sebelumnya jika ada
    this.cancelSleepTimer(gid);

    if (isNaN(numMinutes) || numMinutes <= 0) {
      return { success: true, cancelled: true };
    }

    const totalMs = Math.round(numMinutes * 60 * 1000);
    const fadeDurationMs = Math.min(15000, totalMs);
    const normalDurationMs = totalMs - fadeDurationMs;
    const endsAt = Date.now() + totalMs;

    const player = this._poru?.players?.get(gid);
    const initialVolume =
      player && typeof player.volume === "number" ? player.volume : 100;

    const entry = {
      guildId: gid,
      minutes: numMinutes,
      endsAt,
      totalMs,
      fadeDurationMs,
      normalDurationMs,
      initialVolume,
      timeoutId: null,
      fadeIntervalId: null,
      isFading: false,
    };

    const startFadeOut = () => {
      entry.isFading = true;
      if (typeof options.onFadeStart === "function") {
        try {
          options.onFadeStart();
        } catch (e) {
          logger.debug("[MusicManager] onFadeStart error: " + e.message);
        }
      }

      const totalSteps = 15;
      const stepIntervalMs = Math.max(
        100,
        Math.floor(fadeDurationMs / totalSteps),
      );
      let currentStep = totalSteps;

      entry.fadeIntervalId = setInterval(() => {
        currentStep--;
        const activePlayer = this._poru?.players?.get(gid);
        if (activePlayer && typeof activePlayer.setVolume === "function") {
          const newVol = Math.max(
            0,
            Math.round((initialVolume * currentStep) / totalSteps),
          );
          activePlayer.setVolume(newVol);
        }

        if (currentStep <= 0) {
          if (entry.fadeIntervalId) {
            clearInterval(entry.fadeIntervalId);
            entry.fadeIntervalId = null;
          }
          this.sleepTimers.delete(gid);

          const finalPlayer = this._poru?.players?.get(gid);
          if (finalPlayer) {
            const { is247Active, parkPlayer } = require("../music/standby247");
            if (is247Active(this, finalPlayer)) {
              parkPlayer(this, finalPlayer).catch(() => {});
            } else {
              const textChannelId = finalPlayer.textChannel;
              if (typeof finalPlayer.destroy === "function") {
                finalPlayer.destroy();
              }

              if (textChannelId && this.client) {
                const textChan =
                  this.client.channels?.cache?.get(textChannelId);
                if (textChan && typeof textChan.send === "function") {
                  const {
                    buildContainerV2,
                  } = require("../utils/NauraContainerBuilder");
                  const sleepEndPayload = buildContainerV2({
                    accentColorHex: ui.getColor("primary") || "#FFB6C1",
                    title: "😴 Sleep Timer Selesai",
                    description:
                      "Waktu sleep timer telah habis. Pemutaran musik dihentikan dan Naura pamit dari Voice Channel. Selamat beristirahat! 💤\n-# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
                    expression: "sleepy",
                    footerText: ui.getFooter("music"),
                  });
                  textChan.send(sleepEndPayload).catch(() => {});
                }
              }
            }
          }

          if (typeof options.onExpire === "function") {
            try {
              options.onExpire();
            } catch (e) {
              logger.debug("[MusicManager] onExpire error: " + e.message);
            }
          }
        }
      }, stepIntervalMs);

      if (entry.fadeIntervalId.unref) entry.fadeIntervalId.unref();
    };

    if (normalDurationMs <= 0) {
      startFadeOut();
    } else {
      entry.timeoutId = setTimeout(() => {
        startFadeOut();
      }, normalDurationMs);
      if (entry.timeoutId.unref) entry.timeoutId.unref();
    }

    this.sleepTimers.set(gid, entry);
    return entry;
  }

  /**
   * Membatalkan sleep timer aktif pada suatu guild dan memulihkan volume jika perlu.
   * @param {string|object} guildId - ID server discord atau objek guild.
   * @returns {boolean} True jika ada timer yang berhasil dibatalkan.
   */
  cancelSleepTimer(guildId) {
    const gid =
      typeof guildId === "object" && guildId !== null
        ? guildId.id
        : String(guildId || "");
    if (!gid || !this.sleepTimers.has(gid)) return false;

    const entry = this.sleepTimers.get(gid);
    if (entry.timeoutId) clearTimeout(entry.timeoutId);
    if (entry.fadeIntervalId) clearInterval(entry.fadeIntervalId);

    // Pulihkan volume jika sebelumnya sedang dalam fase fade
    if (entry.isFading && typeof entry.initialVolume === "number") {
      const player = this._poru?.players?.get(gid);
      if (
        player &&
        typeof player.setVolume === "function" &&
        player.volume < entry.initialVolume
      ) {
        player.setVolume(entry.initialVolume);
      }
    }

    this.sleepTimers.delete(gid);
    return true;
  }

  /**
   * Mengambil status sleep timer aktif di guild.
   * @param {string|object} guildId - ID server discord atau objek guild.
   * @returns {object|null} Status timer tidur atau null jika tidak aktif.
   */
  getSleepTimer(guildId) {
    const gid =
      typeof guildId === "object" && guildId !== null
        ? guildId.id
        : String(guildId || "");
    if (!gid || !this.sleepTimers.has(gid)) return null;

    const entry = this.sleepTimers.get(gid);
    const remainingMs = Math.max(0, entry.endsAt - Date.now());

    return {
      guildId: gid,
      minutes: entry.minutes,
      endsAt: entry.endsAt,
      remainingMs,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      isFading: entry.isFading || remainingMs <= 15000,
      initialVolume: entry.initialVolume,
    };
  }

  cleanupGuildState(guildId) {
    if (!guildId) return false;
    const gid =
      typeof guildId === "object" && guildId !== null
        ? String(guildId.id || "")
        : String(guildId);
    if (!gid) return false;

    const cached = this.uiCache.get(gid);
    if (cached) {
      if (cached.interval) clearInterval(cached.interval);
      this.uiCache.delete(gid);
    }

    this.duplicateFilterStates.delete(gid);
    this.trackHistories.delete(gid);
    this.savedQueues.delete(gid);
    this.skipVotes.delete(gid);
    this.stay24_7States.delete(gid);
    this.cancelSleepTimer(gid);
    return true;
  }

  /**
   * Cek apakah server mengaktifkan mode standby 24/7 (Guild Patron Tier 3).
   * @param {string} guildId
   * @returns {boolean}
   */
  isStay24_7(guildId) {
    if (!guildId) return false;
    const gid = String(guildId);
    if (this.stay24_7States.has(gid)) {
      return this.stay24_7States.get(gid);
    }
    return false;
  }

  /**
   * Mengatur status mode standby 24/7 untuk server.
   * @param {string} guildId
   * @param {boolean} enabled
   * @returns {boolean}
   */
  setStay24_7(guildId, enabled) {
    if (!guildId) return false;
    const gid = String(guildId);
    const val = Boolean(enabled);
    this.stay24_7States.set(gid, val);
    const activePlayer = this._poru?.players?.get(gid);
    if (activePlayer) {
      activePlayer.is247 = val;
      activePlayer.is24_7 = val;
      if (val && activePlayer.standbyTimeout) {
        clearTimeout(activePlayer.standbyTimeout);
        activePlayer.standbyTimeout = null;
      } else if (!val) {
        activePlayer.isIdle247 = false;
        activePlayer.aloneParked247 = false;
      }
    }
    return val;
  }
  /**
   * Mengambil voice lock eksklusif untuk guild tertentu.
   * @param {string} guildId
   * @param {string} [owner="music"]
   * @param {number} [timeoutMs=15000]
   * @returns {Promise<boolean>}
   */
  acquireVoiceLock(guildId, owner = "music", timeoutMs = 15000) {
    const VoiceManager = require("./voiceManager");
    return VoiceManager.acquireVoiceLock(guildId, owner, timeoutMs);
  }

  /**
   * Melepaskan voice lock untuk guild tertentu.
   * @param {string} guildId
   * @param {string} [owner="music"]
   * @returns {Promise<boolean>}
   */
  releaseVoiceLock(guildId, owner = "music") {
    const VoiceManager = require("./voiceManager");
    return VoiceManager.releaseVoiceLock(guildId, owner);
  }

  /**
   * Cek status kunci voice gateway untuk guild tertentu.
   * @param {string} guildId
   * @returns {boolean}
   */
  isVoiceLocked(guildId) {
    const VoiceManager = require("./voiceManager");
    return VoiceManager.isVoiceLocked(guildId);
  }

  /**
   * Menunggu hingga voice lock pada guild dilepaskan.
   * @param {string} guildId
   * @param {number} [timeoutMs=15000]
   * @returns {Promise<boolean>}
   */
  waitForVoiceLock(guildId, timeoutMs = 15000) {
    const VoiceManager = require("./voiceManager");
    return VoiceManager.waitForVoiceLock(guildId, timeoutMs);
  }

  /**
   * Mengambil pemilik voice lock saat ini.
   * @param {string} guildId
   * @returns {string|null}
   */
  getVoiceLockOwner(guildId) {
    const VoiceManager = require("./voiceManager");
    return VoiceManager.getVoiceLockOwner(guildId);
  }

  /**
   * Mengatur durasi pre-buffering (ms) saat memulai pemutaran lagu awal.
   * @param {number} ms
   */
  setPrebufferDelay(ms) {
    this.prebufferDelayMs = Math.max(0, Number(ms) || 0);
  }

  /**
   * Mengambil durasi pre-buffering aktif (ms).
   * @returns {number}
   */
  getPrebufferDelay() {
    return this.prebufferDelayMs;
  }

  /**
   * Membuat koneksi voice Poru dengan perlindungan state lock dan pembersihan
   * sesi voice native yang tertinggal.
   * @param {object} options
   * @returns {Promise<object>}
   */
  async createGuardedConnection(options) {
    if (options && options.guildId) {
      const gId = String(options.guildId);
      const VoiceManager = require("./voiceManager");
      if (VoiceManager.isVoiceLocked(gId)) {
        await VoiceManager.waitForVoiceLock(gId, 15000);
      }
      if (VoiceManager.hasActiveConnection(gId)) {
        VoiceManager.cleanTeardownConnection(gId);
      }
    }
    return this.poru.createConnection(options);
  }
}

/**
 * Pilih node Lavalink terbaik yang non-fallback.
 *
 * Jika semua node private down, kembalikan node publik (Serenetia)
 * sebagai cadangan terakhir. Fungsi ini dipanggil oleh plugin musik
 * saat createConnection() agar Poru tidak memilih Serenetia saat ada
 * node yang lebih stabil.
 *
 * @param {Poru} poru - Instance Poru yang sudah terhubung.
 * @returns {string|undefined} Nama node terpilih, atau undefined (biarkan Poru auto-pilih).
 */
MusicManager.getPreferredNode = function (poru, options = {}) {
  return lavalinkClusterManager.getPreferredNode(poru, options);
};

const VoiceManager = require("./voiceManager");
MusicManager.voiceConnectionGuard = VoiceManager.voiceConnectionGuard;

MusicManager.acquireVoiceLock = function (
  guildId,
  owner = "music",
  timeoutMs = 15000,
) {
  const VM = require("./voiceManager");
  return VM.acquireVoiceLock(guildId, owner, timeoutMs);
};

MusicManager.releaseVoiceLock = function (guildId, owner = "music") {
  const VM = require("./voiceManager");
  return VM.releaseVoiceLock(guildId, owner);
};

MusicManager.isVoiceLocked = function (guildId) {
  const VM = require("./voiceManager");
  return VM.isVoiceLocked(guildId);
};

MusicManager.waitForVoiceLock = function (guildId, timeoutMs = 15000) {
  const VM = require("./voiceManager");
  return VM.waitForVoiceLock(guildId, timeoutMs);
};

MusicManager.getVoiceLockOwner = function (guildId) {
  const VM = require("./voiceManager");
  return VM.getVoiceLockOwner(guildId);
};

MusicManager.createGuardedConnection = async function (poru, options) {
  if (options && options.guildId) {
    const gId = String(options.guildId);
    const VM = require("./voiceManager");
    if (VM.isVoiceLocked(gId)) {
      await VM.waitForVoiceLock(gId, 15000);
    }
    if (VM.hasActiveConnection(gId)) {
      VM.cleanTeardownConnection(gId);
    }
  }
  return poru.createConnection(options);
};

MusicManager.MusicManager = MusicManager;
module.exports = MusicManager;
