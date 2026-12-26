const { SERVER_PORT: allocatedServerPort, PORT: allocatedPort } = process.env;
const isolatedTests =
  process.env.NODE_ENV === "test" && process.env.NAURA_ISOLATED_TESTS === "1";
if (!isolatedTests) {
  try {
    process.loadEnvFile();
    // Shards inherit process.env. Keep dotenv port values separate from host allocations.
    if (allocatedServerPort === undefined) delete process.env.SERVER_PORT;
    if (allocatedPort === undefined) delete process.env.PORT;
  } catch {
    // .env is optional when the host supplies configuration.
  }
}

// Helper untuk membersihkan tanda kutip yang tidak sengaja terbawa dari panel Pterodactyl
const cleanEnv = (val) => {
  if (!val) return val;
  const cleaned = val.replace(/^["']|["']$/g, "").trim();
  if (
    cleaned.startsWith("YOUR_") ||
    cleaned.endsWith("_HERE") ||
    cleaned === "YOUR_DISCORD_BOT_TOKEN_HERE" ||
    cleaned === "YOUR_CLIENT_ID_HERE"
  ) {
    return "";
  }
  return cleaned;
};

// ShardingManager discord.js mengisi SHARDS pada setiap proses anak berisi array
// id shard yang ditangani proses itu (contoh: "[0]"). Nilainya diterjemahkan ke
// satu id supaya sisa kode cukup membaca env.SHARD_ID.
//
// Sebelum ini env.SHARD_ID tidak pernah didefinisikan, sehingga pemeriksaan
// isPrimaryShard di index.js selalu bernilai true. Efeknya setiap shard mencoba
// deploy slash command dan membuka port dashboard, dan shard kedua mati dengan
// EADDRINUSE.
const readShardId = () => {
  const raw = process.env.SHARDS;
  if (raw) {
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) return String(list[0]);
    } catch (e) {
      // Intentional: Parsing data gagal, menggunakan fallback
    }
  }
  const manual = cleanEnv(process.env.SHARD_ID);
  return manual ? manual : undefined;
};

let packageJson;
try {
  packageJson = require("../../package.json");
} catch (error) {
  throw new Error(
    "Gagal memuat package.json sebagai SSOT versi. Pastikan file tersedia di root repository.",
    { cause: error },
  );
}
if (
  !packageJson ||
  typeof packageJson.version !== "string" ||
  !packageJson.version
) {
  throw new Error(
    "package.json tidak memuat properti version yang valid sebagai SSOT versi.",
  );
}
const BASE_VERSION = packageJson.version;

const parseTrustProxy = (rawVal) => {
  const val = cleanEnv(rawVal);
  if (!val || val === "false" || val === "0") return false;
  if (val === "true") return true;
  if (/^\d+$/.test(val)) return parseInt(val, 10);
  return val;
};

const parsePort = (rawVal, fallback) => {
  if (typeof rawVal === "number") {
    return Number.isInteger(rawVal) && rawVal >= 0 && rawVal <= 65535
      ? rawVal
      : fallback;
  }
  const cleaned = cleanEnv(rawVal);
  if (typeof cleaned !== "string" || !/^\d+$/.test(cleaned)) {
    return fallback;
  }
  const port = Number(cleaned);
  return Number.isSafeInteger(port) && port >= 0 && port <= 65535
    ? port
    : fallback;
};

const parsePositiveInt = (rawVal, fallback) => {
  const cleaned = cleanEnv(rawVal);
  if (typeof cleaned === "string" && /^\d+$/.test(cleaned)) {
    const parsed = parseInt(cleaned, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return fallback;
};

const dashboardPort =
  parsePort(allocatedServerPort, null) ??
  parsePort(allocatedPort, null) ??
  parsePort(process.env.DASHBOARD_PORT, 3000);

const env = {
  // RUNTIME & DEBUG
  NODE_ENV: cleanEnv(process.env.NODE_ENV) || "development",
  ISOLATED_TESTS: isolatedTests,
  DEBUG: process.env.DEBUG === "true",
  SKIP_DB_MIGRATE: cleanEnv(process.env.SKIP_DB_MIGRATE) || "",
  STORY_DISABLE_DB_HEALTH_TIMER:
    process.env.STORY_DISABLE_DB_HEALTH_TIMER === "true",
  PROLOGUE_STAGING_MODE:
    process.env.PROLOGUE_STAGING_MODE === "true" ||
    process.env.STORY_STAGING_MODE === "true",
  STORY_STAGING_PROJECT_ID:
    cleanEnv(process.env.STORY_STAGING_PROJECT_ID) || "pzwuextkmfqphxzckvfz",
  DEPLOY_GUILD_ONLY:
    process.env.DEPLOY_GUILD_ONLY === "true" ||
    process.env.PROLOGUE_STAGING_MODE === "true" ||
    process.env.STORY_STAGING_MODE === "true",

  // SHARDING
  // SHARD_ID sengaja dibiarkan undefined saat proses dijalankan mandiri
  // (node index.js), karena pemanggil membedakan "mandiri" dan "anak shard"
  // lewat typeof.
  SHARD_ID: readShardId(),
  TOTAL_SHARDS: parseInt(process.env.TOTAL_SHARDS) || 1,

  // DISCORD CORE
  TOKEN: cleanEnv(process.env.DISCORD_TOKEN),
  CLIENT_ID: cleanEnv(process.env.DISCORD_CLIENT_ID || process.env.CLIENT_ID),
  CLIENT_SECRET: cleanEnv(process.env.DISCORD_CLIENT_SECRET),
  PREFIX: cleanEnv(process.env.PREFIX) || "n!",
  GUILD_ID: cleanEnv(process.env.GUILD_ID),
  SENTRY_DSN: cleanEnv(process.env.SENTRY_DSN),
  DISCORD_PUBLIC_KEY: cleanEnv(process.env.DISCORD_PUBLIC_KEY),
  OWNER_IDS:
    process.env.OWNER_IDS || process.env.OWNER_ID
      ? (process.env.OWNER_IDS || process.env.OWNER_ID)
          .split(",")
          .map((id) => cleanEnv(id))
          .filter(Boolean)
      : [],

  // VERSION & PARTNERSHIP CONFIG (Single Source of Truth: package.json)
  BOT_VERSION: cleanEnv(process.env.BOT_VERSION) || BASE_VERSION,
  ENGINE_VERSION: cleanEnv(process.env.ENGINE_VERSION) || BASE_VERSION,
  BASE_VERSION: BASE_VERSION,
  PARTNERSHIP: cleanEnv(process.env.PARTNERSHIP) || "Belum ada kolaborasi",

  // SUPABASE (Primary Relational Cloud Provider)
  // Tidak ada hardcoded fallback - wajib diisi di .env untuk produksi
  SUPABASE_URL: cleanEnv(process.env.SUPABASE_URL) || "",
  SUPABASE_KEY:
    cleanEnv(
      process.env.SUPABASE_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.SUPABASE_PUBLISHABLE_KEY,
    ) || "",
  SUPABASE_PROJECT_ID: cleanEnv(process.env.SUPABASE_PROJECT_ID) || "",

  // DATABASE (Multi-Dialect: Supabase / PostgreSQL, MySQL, SQLite Fallback)
  DATABASE_URL: cleanEnv(
    process.env.DATABASE_URL ||
      process.env.SUPABASE_DATABASE_URL ||
      process.env.SUPABASE_DB_URL,
  ),
  DB_DIALECT:
    cleanEnv(process.env.DB_DIALECT) ||
    (cleanEnv(process.env.DATABASE_URL)?.startsWith("postgres") ||
    process.env.SUPABASE_URL ||
    process.env.SUPABASE_DATABASE_URL
      ? "postgres"
      : "postgres"),
  DB_HOST: cleanEnv(
    process.env.DB_HOST ||
      process.env.SUPABASE_DB_HOST ||
      process.env.MYSQL_HOST ||
      "localhost",
  ),
  DB_PORT:
    parseInt(
      process.env.DB_PORT ||
        process.env.SUPABASE_DB_PORT ||
        process.env.MYSQL_PORT,
    ) || 5432,
  DB_USER: cleanEnv(
    process.env.DB_USER ||
      process.env.SUPABASE_DB_USER ||
      process.env.MYSQL_USER ||
      "postgres",
  ),
  DB_PASS: cleanEnv(
    process.env.DB_PASSWORD ||
      process.env.DB_PASS ||
      process.env.SUPABASE_DB_PASSWORD ||
      process.env.MYSQL_PASSWORD,
  ),
  DB_NAME: cleanEnv(
    process.env.DB_NAME ||
      process.env.SUPABASE_DB_NAME ||
      process.env.MYSQL_DATABASE ||
      "postgres",
  ),
  DB_SSL_CA_PATH: cleanEnv(process.env.DB_SSL_CA_PATH) || "",
  DB_SSL:
    cleanEnv(process.env.DB_SSL) === "false" ||
    cleanEnv(process.env.DB_SSL) === "0"
      ? false
      : true,
  USE_SQLITE:
    isolatedTests ||
    cleanEnv(process.env.USE_SQLITE) === "true" ||
    cleanEnv(process.env.USE_SQLITE) === "1",
  USE_MYSQL:
    cleanEnv(process.env.USE_MYSQL) === "true" ||
    cleanEnv(process.env.USE_MYSQL) === "1",

  // POOL KONEKSI DATABASE
  // Pool bersifat per proses. DB_POOL_BUDGET adalah anggaran TOTAL untuk seluruh
  // shard, lalu dbManager membaginya dengan TOTAL_SHARDS. Isi DB_POOL_MAX hanya
  // bila ingin memaksa angka per proses secara manual.
  DB_POOL_BUDGET: parseInt(process.env.DB_POOL_BUDGET) || 80,
  DB_POOL_MAX: parseInt(process.env.DB_POOL_MAX) || 0,

  // LAVALINK & AUDIO
  LAVA_NODES:
    cleanEnv(process.env.LAVA_NODES) || cleanEnv(process.env.LAVALINK_NODES),
  LAVA_HOST: cleanEnv(process.env.LAVALINK_HOST) || "localhost",
  LAVA_PORT: parseInt(process.env.LAVALINK_PORT) || 2333,
  LAVA_PASS: cleanEnv(process.env.LAVALINK_PASSWORD) || "youshallnotpass",
  LAVA_SECURE: process.env.LAVALINK_SECURE === "true",
  // ytsearch dipakai sebagai default karena bekerja di semua node yang dipakai
  // bot. ytmsearch bergantung pada client MUSIC youtube-plugin yang tidak aktif
  // di setiap node (mis. Hyperion mengembalikan loadType "empty"), sehingga
  // nilai lama dari .env dinormalkan di sini agar deployment tidak perlu diubah.
  MUSIC_DEFAULT_SEARCH: (() => {
    const configured = String(
      cleanEnv(process.env.MUSIC_DEFAULT_SEARCH) || "",
    ).toLowerCase();
    return configured === "ytmsearch" ? "ytsearch" : configured || "ytsearch";
  })(),

  // SPOTIFY (poru-spotify + LavaSrc node + spotifyResolver fallback)
  SPOTIFY_CLIENT_ID: cleanEnv(process.env.SPOTIFY_CLIENT_ID),
  SPOTIFY_CLIENT_SECRET: cleanEnv(process.env.SPOTIFY_CLIENT_SECRET),
  // Pasar regional untuk Web API & countryCode LavaSrc (ISO 3166-1 alpha-2)
  SPOTIFY_MARKET: cleanEnv(process.env.SPOTIFY_MARKET) || "ID",
  // Batas jumlah track playlist Spotify saat translasi manual bot-side
  SPOTIFY_MAX_PLAYLIST_TRACKS:
    parseInt(process.env.SPOTIFY_MAX_PLAYLIST_TRACKS) || 100,

  // GOOGLE GEMINI AI
  GEMINI_API: cleanEnv(process.env.GEMINI_API_KEY),
  GEMINI_MODEL: cleanEnv(process.env.GEMINI_MODEL) || "gemini-2.5-flash",

  // GROQ CLOUD AI (High-Speed & Failover Fallback)
  GROQ_API_KEY: cleanEnv(process.env.GROQ_API_KEY),
  GROQ_MODEL: cleanEnv(process.env.GROQ_MODEL) || "llama-3.3-70b-versatile",

  // OPENROUTER (Free Tier Gateway & Multi-Model Cascade)
  OPENROUTER_API_KEY: cleanEnv(process.env.OPENROUTER_API_KEY),
  OPENROUTER_MODEL: cleanEnv(process.env.OPENROUTER_MODEL) || "openrouter/free",
  OPENROUTER_VISION_MODEL: cleanEnv(process.env.OPENROUTER_VISION_MODEL) || "",
  OPENROUTER_REASONING_MODEL:
    cleanEnv(process.env.OPENROUTER_REASONING_MODEL) || "",
  OPENROUTER_CODE_MODEL: cleanEnv(process.env.OPENROUTER_CODE_MODEL) || "",
  OPENROUTER_LONG_CONTEXT_MODEL:
    cleanEnv(process.env.OPENROUTER_LONG_CONTEXT_MODEL) || "",
  OPENROUTER_LONG_CONTEXT_TIMEOUT_MS:
    parseInt(process.env.OPENROUTER_LONG_CONTEXT_TIMEOUT_MS, 10) || 45000,
  OPENROUTER_BASE_URL:
    cleanEnv(process.env.OPENROUTER_BASE_URL) || "https://openrouter.ai/api/v1",
  AI_FREE_FALLBACK_DAILY_LIMIT: parsePositiveInt(
    process.env.AI_FREE_FALLBACK_DAILY_LIMIT,
    10,
  ),

  // REDIS
  REDIS_URL: cleanEnv(process.env.REDIS_URL),

  // MONGODB
  MONGODB_URI: cleanEnv(process.env.MONGODB_URI || process.env.MONGO_URI),

  // BACKUP & PORTABLE RECOVERY
  BACKUP_OUTPUT_DIR: cleanEnv(process.env.BACKUP_OUTPUT_DIR),
  BACKUP_PASSPHRASE: cleanEnv(
    process.env.BACKUP_PASSPHRASE || process.env.BACKUP_ENCRYPTION_KEY,
  ),

  // OLLAMA (Local AI Fallback - Dinonaktifkan default untuk lingkungan Web Hosting)
  OLLAMA_ENABLED: cleanEnv(process.env.OLLAMA_ENABLED) === "true",
  OLLAMA_BASE_URL: cleanEnv(process.env.OLLAMA_BASE_URL) || "",
  OLLAMA_MODEL: cleanEnv(process.env.OLLAMA_MODEL) || "llama3.1",

  // FOOOCUS (Local Image Generation)
  FOOOCUS_BASE_URL:
    cleanEnv(process.env.FOOOCUS_BASE_URL) || "http://localhost:7865",

  // FISH AUDIO (TTS & Voice AI Companion / AI DJ)
  FISH_AUDIO_API_KEY: cleanEnv(process.env.FISH_AUDIO_API_KEY),
  FISH_AUDIO_VOICE_ID: cleanEnv(process.env.FISH_AUDIO_VOICE_ID),
  FISH_AUDIO_MODEL: cleanEnv(process.env.FISH_AUDIO_MODEL) || "s3-pro-free",
  AI_DJ_ENABLED: cleanEnv(process.env.AI_DJ_ENABLED) === "true",
  VOICE_GATEWAY_VAD: cleanEnv(process.env.VOICE_GATEWAY_VAD) || "enabled",
  VOICE_MAX_LATENCY_MS: parseInt(process.env.VOICE_MAX_LATENCY_MS, 10) || 300,

  // MEDIA TOOLING
  // Dipakai downloaderCompress.js. Kosongkan saja bila memakai ffmpeg-static
  // bawaan npm; isi hanya kalau host menyediakan binary FFmpeg sendiri.
  FFMPEG_PATH: cleanEnv(process.env.FFMPEG_PATH),
  OMDB_API_KEY: cleanEnv(process.env.OMDB_API_KEY),
  TMDB_API_KEY: cleanEnv(process.env.TMDB_API_KEY),
  TMDB_BASE_URL:
    cleanEnv(process.env.TMDB_BASE_URL) || "https://api.themoviedb.org/3",
  COBALT_API_URL: cleanEnv(process.env.COBALT_API_URL),
  YTDLP_PINNED_VERSION:
    cleanEnv(process.env.YTDLP_PINNED_VERSION) || "2026.01.01",
  YTDLP_CHECKSUM_SHA256: cleanEnv(process.env.YTDLP_CHECKSUM_SHA256),
  RCON_CIPHER: cleanEnv(process.env.RCON_CIPHER) || "aes-256-gcm",
  MUSIXMATCH_API_KEY: cleanEnv(process.env.MUSIXMATCH_API_KEY),
  YOUTUBE_COOKIE_PATH:
    cleanEnv(process.env.YOUTUBE_COOKIE_PATH) || "cookies.txt",

  // ERROR REPORTING
  ERROR_WEBHOOK_URL: cleanEnv(process.env.ERROR_WEBHOOK_URL),

  // WEBHOOK PREMIUM (Saweria, Trakteer & Top.gg)
  WEBHOOK_AUTH_SAWERIA: cleanEnv(process.env.WEBHOOK_AUTH_SAWERIA),
  WEBHOOK_AUTH_TRAKTEER: cleanEnv(process.env.WEBHOOK_AUTH_TRAKTEER),
  WEBHOOK_AUTH_VOTE: cleanEnv(process.env.WEBHOOK_AUTH_VOTE),
  METRICS_TOKEN: (() => {
    const configured = cleanEnv(process.env.METRICS_TOKEN) || "";
    if (
      configured === "CHANGE_ME" ||
      configured === "YOUR_METRICS_TOKEN_HERE" ||
      configured.startsWith("YOUR_") ||
      configured.endsWith("_HERE")
    ) {
      return "";
    }
    return configured;
  })(),
  MINECRAFT_WEBHOOK_SECRET: cleanEnv(
    process.env.MINECRAFT_WEBHOOK_SECRET || process.env.MINECRAFT_VERIFY_SECRET,
  ),
  TOPGG_TOKEN: cleanEnv(process.env.TOPGG_TOKEN || process.env.TOP_GG_TOKEN),

  // WEB DASHBOARD & PORTS (Dynamic Pterodactyl Resolution)
  DASHBOARD_HOST: cleanEnv(process.env.DASHBOARD_HOST) || "0.0.0.0",
  DASHBOARD_PORT: dashboardPort,
  TRIVIA_PORT: parsePort(process.env.PORT, dashboardPort),
  DASHBOARD_ORIGIN: cleanEnv(process.env.DASHBOARD_ORIGIN) || "",
  WEBHOOK_PORT: parsePort(process.env.WEBHOOK_PORT, 3071),
  SESSION_SECRET: cleanEnv(process.env.SESSION_SECRET),
  CALLBACK_URL: cleanEnv(process.env.DISCORD_CALLBACK_URL),
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  HTTPS_REDIRECT: cleanEnv(process.env.HTTPS_REDIRECT) === "true",
  CLOUDFLARE_TUNNEL_TOKEN: cleanEnv(process.env.CLOUDFLARE_TUNNEL_TOKEN),
  CLOUDFLARED_PATH: cleanEnv(process.env.CLOUDFLARED_PATH),
  NAURA_ALLOW_CODE_UPDATE:
    cleanEnv(process.env.NAURA_ALLOW_CODE_UPDATE) === "1",
  OWNER_EVAL_ENABLED: cleanEnv(process.env.OWNER_EVAL_ENABLED) === "true",
  USE_CLUSTERING: cleanEnv(process.env.USE_CLUSTERING) === "true",
};

// ffmpeg-static harus dikonfigurasi sebelum modul voice membuat resource audio.
// Akses process.env dipusatkan di file konfigurasi ini agar modul lain tetap
// memakai objek env dan lolos pemeriksaan drift arsitektur.
if (!env.FFMPEG_PATH) {
  try {
    const staticFfmpegPath = require("ffmpeg-static");
    if (staticFfmpegPath) {
      env.FFMPEG_PATH = staticFfmpegPath;
      process.env.FFMPEG_PATH = staticFfmpegPath;
    }
  } catch (_) {
    // Host dapat menyediakan ffmpeg melalui PATH.
  }
}

// Variabel yang wajib ada sebelum bot boleh menyala
const REQUIRED_KEYS = [
  "TOKEN",
  "CLIENT_ID",
  "SUPABASE_URL",
  "SUPABASE_KEY",
  "SUPABASE_PROJECT_ID",
];

/** Daftar variabel wajib yang masih kosong. */
function getMissingEnvKeys() {
  return REQUIRED_KEYS.filter((key) => !env[key]);
}

/**
 * Validasi konfigurasi environment.
 *
 * Sebelumnya validasi ini berjalan otomatis saat modul di-import dan langsung
 * memanggil process.exit(1). Karena ShardingManager memakai respawn: true, itu
 * membuat setiap shard mati lalu dilahirkan ulang tanpa henti ketika config kurang.
 * Sekarang validasi dipanggil eksplisit: fatal di shard.js (sebelum spawn), dan
 * non-fatal di dalam proses anak shard.
 *
 * @param {{ fatal?: boolean }} [options]
 * @returns {boolean} true jika seluruh variabel wajib terisi
 */
function validateEnv({ fatal = false } = {}) {
  const missing = getMissingEnvKeys();

  if (missing.length > 0) {
    for (const key of missing) {
      console.warn(
        `\x1b[43m\x1b[30m PERINGATAN CONFIG \x1b[0m \x1b[33mVariabel ${key} belum diisi di dalam file .env!\x1b[0m`,
      );
    }
    if (fatal && process.env.STRICT_CONFIG === "true") {
      console.error(
        "\x1b[31mBot dihentikan karena konfigurasi wajib belum lengkap.\x1b[0m",
      );
      process.exit(1);
    }
    return false;
  }

  // Peringatan opsional (tidak menghentikan bot)
  if (!env.GEMINI_API && !env.OPENROUTER_API_KEY) {
    console.warn(
      "[CONFIG] OPENROUTER_API_KEY dan GEMINI_API_KEY tidak ditemukan di .env. Fitur AI utama mungkin tidak berfungsi.",
    );
  }
  if (env.NODE_ENV === "production" && !env.MINECRAFT_WEBHOOK_SECRET) {
    console.warn(
      "[CONFIG] MINECRAFT_WEBHOOK_SECRET belum diatur; endpoint /api/minecraft/verify ditutup (fail-closed) di production.",
    );
  }
  if (!env.SESSION_SECRET) {
    console.warn(
      "[CONFIG] SESSION_SECRET tidak ditemukan di .env. Sesi Web Dashboard sebaiknya tidak memakai secret bawaan.",
    );
  }

  return true;
}

/**
 * Scan numbered environment variables for multi-node Lavalink cluster fallback.
 * @returns {Array<{name: string, host: string, port: number, password: string, secure: boolean}>}
 */
function getLavalinkNumberedNodes() {
  const nodes = [];
  if (env.LAVA_HOST) {
    nodes.push({
      name:
        cleanEnv(process.env.LAVALINK_NAME) ||
        cleanEnv(process.env.LAVA_NAME) ||
        "Naura Node 1",
      host: String(env.LAVA_HOST || "localhost").trim(),
      port: parseInt(env.LAVA_PORT, 10) || 2333,
      password: String(env.LAVA_PASS || "youshallnotpass").trim(),
      secure: env.LAVA_SECURE || false,
    });
  }

  let nodeIndex = 2;
  while (
    cleanEnv(process.env[`LAVALINK_HOST_${nodeIndex}`]) ||
    cleanEnv(process.env[`LAVA_HOST_${nodeIndex}`])
  ) {
    const host =
      cleanEnv(process.env[`LAVALINK_HOST_${nodeIndex}`]) ||
      cleanEnv(process.env[`LAVA_HOST_${nodeIndex}`]);
    const port =
      parsePort(
        process.env[`LAVALINK_PORT_${nodeIndex}`] ||
          process.env[`LAVA_PORT_${nodeIndex}`],
        2333,
      ) || 2333;
    const password =
      cleanEnv(process.env[`LAVALINK_PASSWORD_${nodeIndex}`]) ||
      cleanEnv(process.env[`LAVA_PASS_${nodeIndex}`]) ||
      "youshallnotpass";
    const secureRaw =
      cleanEnv(process.env[`LAVALINK_SECURE_${nodeIndex}`]) ||
      cleanEnv(process.env[`LAVA_SECURE_${nodeIndex}`]);
    const secure = secureRaw === "true" || port === 443;
    const name =
      cleanEnv(process.env[`LAVALINK_NAME_${nodeIndex}`]) ||
      cleanEnv(process.env[`LAVA_NAME_${nodeIndex}`]) ||
      `Naura Node ${nodeIndex}`;

    nodes.push({
      name,
      host: String(host).trim(),
      port,
      password: String(password).trim(),
      secure,
    });
    nodeIndex++;
  }

  return nodes;
}

// Dipasang non-enumerable agar tidak ikut terbaca saat env di-iterasi/di-serialize.
Object.defineProperty(env, "validateEnv", {
  value: validateEnv,
  enumerable: false,
});
Object.defineProperty(env, "getMissingEnvKeys", {
  value: getMissingEnvKeys,
  enumerable: false,
});
Object.defineProperty(env, "getLavalinkNumberedNodes", {
  value: getLavalinkNumberedNodes,
  enumerable: false,
});
Object.defineProperty(env, "parsePort", {
  value: parsePort,
  enumerable: false,
});

// Self-referencing agar destructuring const { env } = require("./env") selalu aman
env.env = env;

module.exports = env;
