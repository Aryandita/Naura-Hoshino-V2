"use strict";

/**
 * TypeRace Engine - Pure Logic for TypeRacer Minigame
 *
 * Provides:
 * - Curated bilingual Naura Wilds & Dunia Adisha quotes bank (ID & EN, easy/medium/hard)
 * - Difficulty normalization helper (supports Arcade Indonesian labels)
 * - Standard WPM formula: Math.round(((characterCount / 5) / (elapsedSeconds / 60)))
 * - Levenshtein-based accuracy: Math.max(0, Math.round((1 - (distance / targetLength)) * 100))
 * - Calibrated MP rewards (15-45 MP depending on difficulty, speed, and accuracy)
 */

const { levenshteinDistance } = require("../utils/levenshteinSuggest");

const QUOTES_BANK = {
  id: {
    easy: [
      "Pagi hangat di Desa Sukamaju selalu diawali aroma kopi gula aren.",
      "Lampu pelabuhan Lauthan berkilau pelan saat perahu nelayan kembali.",
      "Belajar sabar di Akademi Draken membuat setiap langkah lebih mantap.",
      "Angin sore berhembus sejuk melintasi jembatan kayu menuju Kota Pratama.",
      "Persahabatan tulus menjadi bekal terbaik bagi setiap petualang Adisha.",
      "Langkah kecil yang konsisten selalu membawa hasil besar di kemudian hari.",
    ],
    medium: [
      "Di sudut Pasar Desa Sukamaju, para pedagang menyapa hangat setiap penjelajah yang pulang dari ekspedisi di rimba Naura Wilds.",
      "Aroma soto mie hangat dan kopi gula aren dari Kedai Kopitiam Adisha selalu mengembalikan semangat setelah hari yang panjang.",
      "Dari menara Akademi Draken, para pelajar memandang hamparan Lembah Khulkhas sambil merancang strategi penjelajahan bersama.",
      "Setiap transaksi di bursa Kota Pratama menuntut ketelitian agar ekonomi seluruh wilayah Adisha tetap seimbang dan adil.",
      "Ombak tenang Pelabuhan Lauthan membawa kabar dari negeri seberang bagi para saudagar yang menanti kapal layar di dermaga.",
      "Kebersamaan antar warga Sukamaju membuktikan bahwa gotong royong adalah harta paling berharga di seluruh dunia Adisha.",
    ],
    hard: [
      "Perjalanan melintasi Lembah Khulkhas hingga puncak Pegunungan Utara menuntut kesiapan logistik, kerja sama tim yang solid, serta ketenangan pikiran saat cuaca berubah drastis di tengah senja.",
      "Di ruang arsip Akademi Draken, para peneliti muda menyalin catatan kuno mengenai sejarah berdirinya Desa Sukamaju dan jalur perdagangan maritim yang menghubungkan Pelabuhan Lauthan dengan Kota Pratama.",
      "Seorang petualang sejati di dunia Adisha tidak diukur dari seberapa banyak koin yang ia kumpulkan, melainkan dari bagaimana ia berbagi ilmu dan membantu sesama ketika menghadapi tantangan berat.",
      "Setiap pagi sebelum gerbang kota dibuka, pemilik Kedai Kopitiam Adisha menyiapkan racikan wedang jahe dan nasi bakar hangat sebagai penghibur lelah bagi para penjaga serta pengelana yang melintas.",
      "Keseimbangan antara berdagang, berpetualang di ruang bawah tanah, dan merawat hasil panen di desa menjadikan kehidupan di Naura Wilds terasa hidup, damai, serta penuh makna bagi semua penghuninya.",
      "Saat fajar menyingsing di balik kubah Akademi Draken, para siswa bergegas menuju lapangan utama dengan penuh tekad untuk membuktikan hasil latihan panjang mereka dalam ujian tahunan bergengsi.",
    ],
  },
  en: {
    easy: [
      "Warm mornings in Sukamaju Village begin with freshly brewed palm sugar coffee.",
      "Gentle waves shimmer beside Lauthan Harbor as fishing boats return at dawn.",
      "Patience and steady practice turn every student at Draken Academy into a master.",
      "Cool evening breezes drift across the wooden bridge toward Pratama City.",
      "True friendship remains the greatest treasure for every traveler in Adisha.",
      "Small consistent steps today build lasting strength for tomorrow.",
    ],
    medium: [
      "Along the lively lane of Sukamaju Village, friendly merchants greet explorers returning with timber and herbs from Naura Wilds.",
      "Steaming bowls of spiced soup and palm sugar coffee at Kopitiam Adisha restore weary travelers after long journeys across the realm.",
      "From the tall towers of Draken Academy, young scholars watch over Khulkhas Valley while planning their next cooperative expedition.",
      "Careful trading at the Pratama City market helps keep the entire economy of Adisha healthy, balanced, and rewarding for everyone.",
      "Evening lanterns glow above Lauthan Harbor as wooden ships unload spices, silk, and letters from distant coastal towns.",
      "True courage is shown when companions support one another through rough weather and unexpected challenges on the open trail.",
    ],
    hard: [
      "Crossing the wide expanse of Khulkhas Valley before nightfall requires careful rationing of supplies, clear communication with your party, and calm judgment when sudden mountain storms sweep across the ridge.",
      "Inside the quiet library of Draken Academy, dedicated apprentices study ancient journals describing the founding of Sukamaju Village and the old sea routes connecting Lauthan Harbor with Pratama City.",
      "A respected explorer in the world of Adisha is remembered not merely for the wealth stored in their pouch, but for the wisdom, generosity, and steady encouragement shared with fellow villagers.",
      "Long before sunrise fills the cobblestone square, the keeper of Kopitiam Adisha prepares ginger tea and grilled rice parcels to comfort tired guards and merchants starting another busy morning.",
      "Balancing honest work, careful trade, and steady exploration across forests and coastlines keeps life in Naura Wilds vibrant, sustainable, and genuinely rewarding for every newcomer.",
      "The finest craftspeople know that lasting quality comes from patient attention to tiny details, disciplined preparation, and the willingness to revise work until every joint fits cleanly.",
    ],
  },
};

const REWARD_BANDS = {
  easy: { min: 15, max: 25 },
  medium: { min: 20, max: 35 },
  hard: { min: 25, max: 45 },
};

/**
 * Maps Indonesian/Arcade difficulty names to canonical TypeRace keys.
 * @param {string} [input='medium']
 * @returns {'easy'|'medium'|'hard'}
 */
function normalizeDifficulty(input = "medium") {
  const key = String(input || "")
    .trim()
    .toLowerCase();
  if (key === "easy" || key === "mudah" || key === "pemula") return "easy";
  if (
    key === "hard" ||
    key === "sulit" ||
    key === "master" ||
    key === "grandmaster"
  ) {
    return "hard";
  }
  return "medium";
}

/**
 * Gets a random quote from the quotes bank
 * @param {'easy'|'medium'|'hard'|string} [difficulty='medium']
 * @param {'id'|'en'} [lang='id']
 * @returns {{quote: string, difficulty: string, lang: string, length: number}}
 */
function getRandomQuote(difficulty = "medium", lang = "id") {
  const normalizedDiff = normalizeDifficulty(difficulty);
  const selectedLang = QUOTES_BANK[lang] ? lang : "id";
  const list =
    QUOTES_BANK[selectedLang][normalizedDiff] ||
    QUOTES_BANK[selectedLang].medium;
  const quote = list[Math.floor(Math.random() * list.length)];
  return {
    quote,
    difficulty: normalizedDiff,
    lang: selectedLang,
    length: quote.length,
  };
}

/**
 * Calculates Words Per Minute (WPM)
 * Standard formula: (characters / 5) / minutes
 * @param {number} characterCount
 * @param {number} elapsedSeconds
 * @returns {number}
 */
function calculateWPM(characterCount, elapsedSeconds) {
  if (!characterCount || characterCount <= 0) return 0;
  const safeSeconds = Math.max(1, elapsedSeconds);
  const minutes = safeSeconds / 60;
  const words = characterCount / 5;
  return Math.round(words / minutes);
}

/**
 * Calculates typing accuracy percentage using Levenshtein distance
 * @param {string} target
 * @param {string} typed
 * @returns {number} 0 - 100
 */
function calculateAccuracy(target, typed) {
  if (!target || typeof target !== "string") return 0;
  if (!typed || typeof typed !== "string") return 0;

  const cleanTarget = target.trim();
  const cleanTyped = typed.trim();
  const targetLength = cleanTarget.length;

  if (targetLength === 0) return 0;

  const distance = levenshteinDistance(cleanTarget, cleanTyped);
  return Math.max(0, Math.round((1 - distance / targetLength) * 100));
}

/**
 * Calculates Net WPM (Gross WPM scaled by accuracy percentage)
 * @param {number} grossWPM
 * @param {number} accuracy
 * @returns {number}
 */
function calculateNetWPM(grossWPM, accuracy) {
  if (!grossWPM || grossWPM <= 0) return 0;
  if (!accuracy || accuracy <= 0) return 0;
  return Math.round(grossWPM * (accuracy / 100));
}

/**
 * Validates whether the attempt is within time limits
 * @param {number} elapsedSeconds
 * @param {number} [maxSeconds=90]
 * @returns {boolean}
 */
function isWithinTimeLimit(elapsedSeconds, maxSeconds = 90) {
  return elapsedSeconds > 0 && elapsedSeconds <= maxSeconds;
}

/**
 * Injects invisible zero-width joiners to discourage casual copy-paste
 * when falling back from Canvas rendering.
 * @param {string} text
 * @returns {string}
 */
function obfuscateForAntiCopy(text) {
  return String(text || "").replace(/\s+/g, " \u200B");
}

/**
 * Calculates calibrated Arcade MP reward based on WPM, accuracy, difficulty, and optional bet.
 * Range: Easy 15-25 MP, Medium 20-35 MP, Hard 25-45 MP (x1.25 for VIP/Premium).
 * Requires minimum 85% accuracy for rewards.
 * @param {Object} options
 * @param {number} options.wpm
 * @param {number} options.accuracy
 * @param {string} [options.difficulty='medium']
 * @param {number} [options.bet=0]
 * @param {boolean} [options.isPremium=false]
 * @returns {{success: boolean, payout: number, rewardMp: number, rewardNsf: number, reason: string}}
 */
function calculateReward({
  wpm,
  accuracy,
  difficulty = "medium",
  bet = 0,
  isPremium = false,
}) {
  if (accuracy < 85) {
    return {
      success: false,
      payout: 0,
      rewardMp: 0,
      rewardNsf: 0,
      reason: "Akurasi di bawah 85% (syarat minimal akurasi adalah 85%)",
    };
  }

  const normalizedDiff = normalizeDifficulty(difficulty);
  const band = REWARD_BANDS[normalizedDiff] || REWARD_BANDS.medium;
  const speedFactor = Math.max(0, Math.min(1, (Number(wpm || 0) - 20) / 60));
  const accFactor = Math.max(0, Math.min(1, (Number(accuracy) - 85) / 15));
  const scoreFactor = 0.6 * speedFactor + 0.4 * accFactor;

  let baseReward = Math.round(band.min + scoreFactor * (band.max - band.min));
  baseReward = Math.max(band.min, Math.min(band.max, baseReward));

  if (isPremium) {
    baseReward = Math.round(baseReward * 1.25);
  }

  let payout = 0;
  if (bet > 0) {
    if (accuracy >= 90 && wpm >= 35) {
      const winMultiplier = isPremium ? 2.2 : 2.0;
      payout = Math.round(bet * winMultiplier);
    } else {
      payout = 0;
    }
  } else {
    payout = baseReward;
  }

  return {
    success: true,
    payout,
    rewardMp: baseReward,
    rewardNsf: baseReward,
    reason: "Sukses menyelesaikan balapan ketik!",
  };
}

const raceSessions = new Map();

function saveRaceSession(raceId, data) {
  raceSessions.set(raceId, {
    ...data,
    savedAt: Date.now(),
  });

  const timer = setTimeout(
    () => {
      raceSessions.delete(raceId);
    },
    10 * 60 * 1000,
  );
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}

function getRaceSession(raceId) {
  return raceSessions.get(raceId) || null;
}

function startRaceSession(raceId) {
  const session = raceSessions.get(raceId);
  if (session) {
    session.startedAt = Date.now();
  }
  return session;
}

function deleteRaceSession(raceId) {
  raceSessions.delete(raceId);
}

module.exports = {
  QUOTES_BANK,
  REWARD_BANDS,
  normalizeDifficulty,
  getRandomQuote,
  calculateWPM,
  calculateAccuracy,
  calculateNetWPM,
  isWithinTimeLimit,
  obfuscateForAntiCopy,
  calculateReward,
  saveRaceSession,
  getRaceSession,
  startRaceSession,
  deleteRaceSession,
};
