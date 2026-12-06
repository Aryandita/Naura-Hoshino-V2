// Lokasi: src/music/spotifyResolver.js
// Resolver link Spotify dengan strategi dua lapis:
//   1. Native via plugin LavaSrc di node Lavalink (jalur utama).
//   2. Translasi manual bot-side bila node tidak punya plugin (jalur cadangan):
//      metadata Spotify (Web API / spotify-url-info) -> ytsearch ISRC/judul.
// Hasil selalu berbentuk respons Poru agar alur plugin/music/music.js tidak berubah.

const env = require("../config/env");
const { logger } = require("../managers/logger");
const { ExternalAPIError } = require("../errors/DomainError");

const SPOTIFY_FETCH_TIMEOUT_MS = 8000;

function fetchWithTimeout(url, init = {}) {
  const signal =
    init.signal ||
    (typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(SPOTIFY_FETCH_TIMEOUT_MS)
      : undefined);
  return fetch(url, {
    ...init,
    ...(signal ? { signal } : {}),
  });
}

const SPOTIFY_HOST_RE =
    /(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]{2,7}\/)?(track|album|playlist|artist)\/([A-Za-z0-9]+)/,
  SPOTIFY_URI_RE = /^spotify:(track|album|playlist|artist):([A-Za-z0-9]+)/;

// Cache token/metadata di memori. Cleanup berkala mencegah memory leak
// (aturan 1.9); interval diberi .unref() agar tidak menahan proses.
const memoryCache = new Map();
const CACHE_SWEEPER = setInterval(
  () => {
    const now = Date.now();
    for (const [key, entry] of memoryCache) {
      if (!entry.expiresAt || entry.expiresAt < now) memoryCache.delete(key);
    }
  },
  10 * 60 * 1000,
);
if (typeof CACHE_SWEEPER.unref === "function") CACHE_SWEEPER.unref();

/**
 * Mendeteksi URL/URI/prefix Spotify dari query bebas user.
 * @param {string} query Query mentah dari user.
 * @returns {{isSpotify: boolean, type: string|null, id: string|null}}
 */
function parseSpotifyUrl(query) {
  if (!query || typeof query !== "string")
    return { isSpotify: false, type: null, id: null };
  if (query.startsWith("spsearch:"))
    return { isSpotify: true, type: "search", id: query.slice(9).trim() };
  const hostMatch = query.match(SPOTIFY_HOST_RE);
  if (hostMatch)
    return { isSpotify: true, type: hostMatch[1], id: hostMatch[2] };
  const uriMatch = query.match(SPOTIFY_URI_RE);
  if (uriMatch) return { isSpotify: true, type: uriMatch[1], id: uriMatch[2] };
  return { isSpotify: false, type: null, id: null };
}

/** Ambil nilai dari cache memori bila belum kedaluwarsa. */
function getMemory(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

/** Simpan nilai ke cache memori beserta masa kedaluwarsa. */
function setMemory(key, value, ttlSeconds) {
  memoryCache.set(key, {
    value,
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
  });
}

/**
 * Ambil nilai dari Redis (cache:spotify:*), jatuh ke cache memori bila
 * Redis tidak tersedia. Selalu ber-TTL sesuai aturan 1.7.3.
 */
async function getCachedJson(key, ttlSeconds, fetchFunction) {
  try {
    // Lazy-require agar test unit tidak memuat koneksi Redis.
    const redisManager = require("../managers/redisManager");
    if (redisManager && typeof redisManager.getOrSetCache === "function") {
      return await redisManager.getOrSetCache(key, ttlSeconds, fetchFunction);
    }
  } catch (e) {
    logger.warn(
      "[spotifyResolver:getCachedJson] Operasi cache Redis gagal: " +
        (e?.message || e),
    );
  }
  const memKey = `spotify:${key}`;
  const hit = getMemory(memKey);
  if (hit !== null && hit !== undefined) return hit;
  const value = await fetchFunction();
  if (value !== null && value !== undefined)
    setMemory(memKey, value, ttlSeconds);
  return value;
}

/**
 * Token Client Credentials Spotify (dipakai Web API bot-side).
 * @returns {Promise<string|null>} Access token atau null bila kredensial kosong/gagal.
 */
async function getSpotifyToken() {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return null;
  const cached = getMemory("token");
  if (cached) return cached;
  try {
    const basic = Buffer.from(
      `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`,
    ).toString("base64");
    const res = await fetchWithTimeout(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.access_token) return null;
    // Simpan sedikit lebih pendek dari expires_in agar aman di tepi.
    setMemory(
      "token",
      data.access_token,
      Math.max((data.expires_in || 3600) - 60, 60),
    );
    return data.access_token;
  } catch (e) {
    logger.warn("[SpotifyResolver] Gagal mengambil token Spotify:", e.message);
    return null;
  }
}

/** Panggilan GET sederhana ke Web API Spotify. */
async function spotifyApiGet(path) {
  const token = await getSpotifyToken();
  if (!token) return null;
  const res = await fetchWithTimeout(`https://api.spotify.com/v1${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

/** Lazy-load spotify-url-info sebagai penyedia metadata tanpa kredensial. */
function loadSpotifyUrlInfo() {
  try {
    return require("spotify-url-info")(fetchWithTimeout);
  } catch (e) {
    return null;
  }
}

/** Ubah satu item track Spotify menjadi deskriptor ringan siap dicari. */
function toTrackMeta(item) {
  if (!item) return null;
  const artists = (item.artists || [])
    .map((a) => (typeof a === "string" ? a : a?.name))
    .filter(Boolean);
  const artworkUrl =
    item.album?.images?.[0]?.url || item.images?.[0]?.url || undefined;
  return {
    name: item.name,
    artists,
    isrc: item.external_ids ? item.external_ids.isrc : undefined,
    artworkUrl,
    durationMs: item.duration_ms || undefined,
  };
}

/**
 * Ambil metadata Spotify untuk satu tipe resource (track/album/playlist/
 * artist/search) via Web API. Mengembalikan null bila tidak tersedia.
 * @returns {Promise<{type:string,name:string,items:Array}|null>}
 */
async function fetchSpotifyMetadata(type, id) {
  const market = env.SPOTIFY_MARKET || "ID";
  try {
    if (type === "track") {
      const data = await spotifyApiGet(`/tracks/${id}?market=${market}`);
      if (!data) return null;
      return { type, name: data.name, items: [toTrackMeta(data)] };
    }

    if (type === "album") {
      const data = await spotifyApiGet(`/albums/${id}?market=${market}`);
      if (!data) return null;
      const albumArtwork = data.images?.[0]?.url;
      const items = (data.tracks?.items || [])
        .map((t) => {
          const meta = toTrackMeta(t);
          if (meta && albumArtwork && !meta.artworkUrl)
            meta.artworkUrl = albumArtwork;
          return meta;
        })
        .filter(Boolean);
      return {
        type,
        name: data.name,
        items: items.slice(0, env.SPOTIFY_MAX_PLAYLIST_TRACKS),
      };
    }

    if (type === "playlist") {
      const data = await spotifyApiGet(
        `/playlists/${id}/tracks?market=${market}&limit=100`,
      );
      if (data && data.items) {
        const pick = (it) => (it && it.track ? toTrackMeta(it.track) : null);
        let items = (data.items || []).map(pick).filter(Boolean);
        let page = data;
        for (
          let i = 0;
          i < 5 &&
          page &&
          page.next &&
          items.length < env.SPOTIFY_MAX_PLAYLIST_TRACKS;
          i++
        ) {
          const res = await fetchWithTimeout(page.next); // URL paginasi resmi dari Spotify.
          if (!res.ok) break;
          page = await res.json();
          items = items.concat((page.items || []).map(pick).filter(Boolean));
        }
        return {
          type,
          name: "Playlist Spotify",
          items: items.slice(0, env.SPOTIFY_MAX_PLAYLIST_TRACKS),
        };
      }
      // Jika Web API playlist mengembalikan 403 (kebijakan baru Spotify), segera jatuh ke scraper
      return await fetchFallbackMetadata(type, id);
    }

    if (type === "artist") {
      const data = await spotifyApiGet(
        `/artists/${id}/top-tracks?market=${market}`,
      );
      if (data && data.tracks && data.tracks.length > 0) {
        return {
          type,
          name: "Top Tracks",
          items: (data.tracks || []).slice(0, 10).map(toTrackMeta),
        };
      }

      // Fallback cerdas: Jika /top-tracks 403 (Spotify Web API 2024 restrictions),
      // ambil nama artist dari /artists/{id} lalu cari trek teratas via search Web API.
      const artistData = await spotifyApiGet(`/artists/${id}`);
      if (artistData && artistData.name) {
        const q = encodeURIComponent(`artist:${artistData.name}`);
        const searchData = await spotifyApiGet(
          `/search?q=${q}&type=track&limit=10`,
        );
        if (searchData && searchData.tracks && searchData.tracks.items) {
          return {
            type,
            name: `${artistData.name} - Top Tracks`,
            items: (searchData.tracks.items || []).map(toTrackMeta),
          };
        }
      }
      return null;
    }

    if (type === "search") {
      // Fallback untuk prefix spsearch: bila node tidak punya LavaSrc.
      const q = encodeURIComponent(id);
      const data = await spotifyApiGet(`/search?q=${q}&type=track&limit=10`);
      if (!data || !data.tracks) return null;
      return {
        type,
        name: id,
        items: (data.tracks.items || []).map(toTrackMeta),
      };
    }
  } catch (e) {
    logger.warn("[SpotifyResolver] Gagal ambil metadata:", e.message);
  }
  return null;
}

/** Metadata cadangan via spotify-url-info (tanpa kredensial, tanpa ISRC). */
async function fetchFallbackMetadata(type, id) {
  const scraper = loadSpotifyUrlInfo();
  if (!scraper) return null;
  try {
    if (type === "search")
      return { type, name: id, items: [{ name: id, artists: [] }] };

    const url = `https://open.spotify.com/${type}/${id}`;
    if (type === "track") {
      const data = await scraper.getData(url);
      return {
        type,
        name: data.name,
        items: [
          toTrackMeta({
            name: data.name,
            artists: data.artists,
            external_ids: {},
          }),
        ],
      };
    }

    if (type === "album" || type === "playlist") {
      let list = [];
      let playlistName = "Playlist Spotify";

      if (typeof scraper.getTracks === "function") {
        try {
          const rawTracks = await scraper.getTracks(url);
          if (Array.isArray(rawTracks) && rawTracks.length > 0) {
            list = rawTracks;
          }
        } catch (err) {
          logger.debug(
            "[spotifyResolver:fetchFallbackMetadata] Operasi audio/voice gagal: " +
              (err?.message || err),
          );
        }
      }

      if (list.length === 0) {
        const data = await scraper.getData(url);
        playlistName = data?.name || data?.title || playlistName;
        list = data?.trackList || [];
      } else {
        try {
          const data = await scraper.getData(url);
          playlistName = data?.name || data?.title || playlistName;
        } catch (err) {
          logger.debug(
            "[spotifyResolver:fetchFallbackMetadata] Operasi audio/voice gagal: " +
              (err?.message || err),
          );
        }
      }

      return {
        type,
        name: playlistName,
        items: list
          .slice(0, env.SPOTIFY_MAX_PLAYLIST_TRACKS)
          .map((t) => {
            const name = t.name || t.title;
            const artistName =
              t.artist ||
              t.subtitle ||
              (Array.isArray(t.artists)
                ? t.artists
                    .map((a) => (typeof a === "string" ? a : a?.name))
                    .filter(Boolean)
                    .join(", ")
                : null);
            return {
              name,
              artists: [artistName].filter(Boolean),
            };
          })
          .filter((t) => Boolean(t.name)),
      };
    }
  } catch (e) {
    logger.warn("[SpotifyResolver] Metadata cadangan gagal:", e.message);
  }
  return null;
}

/**
 * Susun daftar query pencarian berurutan untuk satu metadata lagu.
 * Dipakai juga oleh src/music/poru_events/trackStart.js agar konsisten.
 * @param {{name:string, artists:string[], isrc?:string}} meta
 * @returns {string[]}
 */
function buildSearchQueries(meta) {
  const queries = [];
  if (!meta || !meta.name) return queries;
  if (meta.isrc) {
    queries.push(`ytsearch:"${meta.isrc}"`);
  }
  const label =
    meta.artists && meta.artists.length ? meta.artists.join(", ") : "";
  if (label) {
    // ytsearch lebih dulu: ytmsearch kosong di node tanpa client MUSIC.
    queries.push(`ytsearch:${label} - ${meta.name}`);
    queries.push(`ytmsearch:${label} ${meta.name}`);
    queries.push(`scsearch:${label} - ${meta.name}`);
  } else {
    queries.push(`ytsearch:${meta.name}`);
    queries.push(`ytmsearch:${meta.name}`);
    queries.push(`scsearch:${meta.name}`);
  }
  return queries;
}

/**
 * Normalisasi dan bersihkan nama artis dari suffix otomatis YouTube (e.g. - Topic, VEVO).
 * @param {string} author
 * @param {string} [title]
 * @returns {string}
 */
function cleanArtistName(author, title = "") {
  if (!author && !title) return "Unknown Artist";
  let clean = (author || "").trim();

  // Bersihkan suffix " - Topic" (YouTube auto-generated topic channels)
  clean = clean.replace(/\s*-\s*Topic$/i, "").trim();

  // Bersihkan suffix "VEVO" jika di akhir nama artis
  if (/VEVO$/i.test(clean) && clean.length > 4) {
    clean = clean.replace(/VEVO$/i, "").trim();
  }

  // Jika author berbentuk channel rekaman/artis tanpa spasi, dan title berformat "Artist - Song Title"
  if (title && title.includes(" - ")) {
    const parts = title.split(" - ");
    const potentialArtist = parts[0].trim();
    const normClean = clean.toLowerCase().replace(/[^a-z0-9]/g, "");
    const normPotential = potentialArtist
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

    if (
      !clean ||
      normClean === normPotential ||
      normClean.includes(normPotential) ||
      normPotential.includes(normClean) ||
      clean.toLowerCase().includes(potentialArtist.toLowerCase()) ||
      potentialArtist.toLowerCase().includes(clean.toLowerCase()) ||
      /official|records|entertainment|music|channel|tv|productions|media/i.test(
        clean,
      )
    ) {
      clean = potentialArtist;
    }
  }

  return clean || author || "Unknown Artist";
}

/**
 * Resolve satu metadata menjadi track Poru playable via pencarian bertahap.
 * @returns {Promise<object|null>} Track Poru pertama yang cocok, atau null.
 */
async function translateTrack(poru, meta, requester) {
  const queries = buildSearchQueries(meta);
  for (const query of queries) {
    try {
      const res = await poru.resolve({ query, requester });
      if (res && Array.isArray(res.tracks) && res.tracks.length > 0) {
        const track = res.tracks[0];
        if (track && track.info) {
          if (Array.isArray(meta.artists) && meta.artists.length > 0) {
            track.info.author = meta.artists.join(", ");
          } else if (meta.artists && typeof meta.artists === "string") {
            track.info.author = meta.artists;
          }
          if (meta.name) {
            track.info.title = meta.name;
          }
          if (meta.artworkUrl) {
            track.info.image = meta.artworkUrl;
          }
          track.info.originalSource = "spotify";
        }
        return track;
      }
    } catch (e) {
      logger.debug(
        "[spotifyResolver:translateTrack] Operasi audio/voice gagal: " +
          (e?.message || e),
      );
    }
  }
  return null;
}

/** Stempel sumber Spotify pada semua track hasil resolve. */
function stampSpotify(result, source) {
  result.pluginInfo = Object.assign({}, result.pluginInfo, { source });
  for (const track of result.tracks || []) {
    if (track && track.info) {
      track.info.originalSource = "spotify";
      if (track.info.author) {
        track.info.author = cleanArtistName(
          track.info.author,
          track.info.title,
        );
      }
    }
  }
  return result;
}

/** Deteksi cepat respons Poru yang gagal/kosong. */
function isEmptyResult(res) {
  return (
    !res ||
    !Array.isArray(res.tracks) ||
    res.tracks.length === 0 ||
    res.loadType === "empty" ||
    res.loadType === "NO_MATCHES" ||
    res.loadType === "LOAD_FAILED"
  );
}

/**
 * Pintu masuk tunggal resolusi query musik (pengganti langsung poru.resolve
 * di plugin/music/music.js).
 * - Query non-Spotify: passthrough murni ke Poru.
 * - URL/prefix Spotify: coba native dulu (LavaSrc), lalu translasi manual.
 * @param {object} poru Instance Poru aktif.
 * @param {string} query Query mentah (URL, prefix, atau teks bebas).
 * @param {object} requester User Discord peminta.
 * @returns {Promise<object>} Objek respons bergaya Poru.
 */
async function resolveSpotifyQuery(poru, query, requester) {
  const parsed = parseSpotifyUrl(query);
  if (!parsed.isSpotify) return poru.resolve({ query, requester });

  let nativeError = null;
  let result = null;
  try {
    result = await poru.resolve({ query, requester });
  } catch (e) {
    nativeError = e;
  }

  // Node punya LavaSrc: hasil native dipakai apa adanya + stempel UI hijau.
  if (result && !isEmptyResult(result)) return stampSpotify(result, "lavasrc");

  logger.info(
    `[SpotifyResolver] Node tanpa LavaSrc (${nativeError ? nativeError.message : (result && result.loadType) || "kosong"}), menerjemahkan secara manual.`,
  );

  const cacheKey = `cache:spotify:res:${parsed.type}:${parsed.id || ""}`;
  const fetcher = async () => {
    let meta = await fetchSpotifyMetadata(parsed.type, parsed.id);
    if (!meta && parsed.type !== "search") {
      meta = await fetchFallbackMetadata(parsed.type, parsed.id);
    }
    return meta;
  };

  let metadata = parsed.id
    ? await getCachedJson(cacheKey, 12 * 3600, fetcher)
    : await fetcher();

  if (!metadata && parsed.type !== "search") {
    metadata = await fetchFallbackMetadata(parsed.type, parsed.id);
  }

  if (!metadata || !metadata.items || metadata.items.length === 0)
    throw (
      nativeError ||
      new ExternalAPIError(
        "[SpotifyResolver] Metadata Spotify tidak dapat diambil.",
      )
    );

  const tracks = [];
  const items = metadata.items.slice(0, env.SPOTIFY_MAX_PLAYLIST_TRACKS);
  const BATCH_SIZE = 5;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const resolvedChunk = await Promise.all(
      chunk.map((item) => translateTrack(poru, item, requester)),
    );
    for (const track of resolvedChunk) {
      if (track) tracks.push(track);
    }
  }

  if (tracks.length === 0)
    return {
      loadType: "NO_MATCHES",
      tracks: [],
      pluginInfo: { source: "spotify-fallback" },
    };

  const single = parsed.type === "track" && tracks.length === 1;
  return stampSpotify(
    {
      loadType: single ? "TRACK_LOADED" : "PLAYLIST_LOADED",
      tracks,
      pluginInfo: { source: "spotify-fallback" },
    },
    "spotify-fallback",
  );
}

module.exports = {
  parseSpotifyUrl,
  getSpotifyToken,
  fetchSpotifyMetadata,
  fetchFallbackMetadata,
  buildSearchQueries,
  translateTrack,
  cleanArtistName,
  resolveSpotifyQuery,
};
