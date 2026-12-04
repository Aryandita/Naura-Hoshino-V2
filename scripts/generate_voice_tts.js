"use strict";

const fs = require("node:fs");
const path = require("node:path");
const fishAudioService = require("../src/services/fishAudioService");
const { polishVoiceMp3Buffer } = require("./lib/audioPolish");

const VOICE_SCRIPTS = {
  standby:
    "[soft tone] Lagu terakhir sudah selesai diputar. [cheerful] Ada yang mau tambah lagu lagi? Naura tungguin di sini sebentar ya! Kalau tidak ada, Naura pamit dalam dua menit.",
  goodbye:
    "[soft tone] Sepertinya sudah tidak ada lagu lagi untuk sekarang. [cheerful] Naura pamit dari Voice Channel dulu ya! Sampai jumpa di sesi musik berikutnya!",
  welcome_vc:
    "[cheerful] Halo semuanya! Naura sudah masuk ke Voice Channel dan siap menemani sesi musik kalian hari ini!",
  queue_empty:
    "[soft tone] Antrean lagunya sudah habis nih. [cheerful] Yuk tambah lagu favoritmu biar suasananya tetap hidup!",
  autoplay_on:
    "[cheerful] Mode autoplay aktif! [soft tone] Tenang aja, Naura bakal pilihkan lagu-lagu yang seirama buat terus menemani kalian.",
  sleep_timer:
    "[soft tone] Waktu sleep timer sudah selesai... [break] Naura matikan musiknya pelan-pelan ya. Selamat istirahat, semoga tidurmu nyenyak.",
  stay_247:
    "[cheerful] Mode siaga dua puluh empat jam aktif! [soft tone] Naura bakal tetap standby di sini kapan pun kalian mau dengar musik lagi.",
};

const outputDir = path.join(__dirname, "..", "assets", "audio", "voice");

function parseArgs() {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf("--only");
  const only =
    onlyIdx >= 0
      ? String(args[onlyIdx + 1] || "")
          .trim()
          .toLowerCase()
      : null;
  return {
    force: args.includes("--force"),
    dryRun: args.includes("--dry-run"),
    only: only || null,
  };
}

async function run() {
  const opts = parseArgs();
  fs.mkdirSync(outputDir, { recursive: true });

  const entries = Object.entries(VOICE_SCRIPTS).filter(([name]) =>
    opts.only ? name === opts.only : true,
  );
  if (entries.length === 0) {
    throw new Error(`Nama cue voice tidak ditemukan: ${opts.only}`);
  }

  for (let i = 0; i < entries.length; i++) {
    const [name, script] = entries[i];
    const targetPath = path.join(outputDir, `${name}.mp3`);

    if (!opts.force && fs.existsSync(targetPath)) {
      console.log(`[SKIP] ${name}.mp3 sudah ada.`);
      continue;
    }

    if (opts.dryRun) {
      console.log(`[DRY-RUN] ${name}.mp3 -> ${script}`);
      continue;
    }

    console.log(`[GENERATE] ${name}.mp3...`);
    const rawBuffer = await fishAudioService.generateSpeech(script, {
      format: "mp3",
      latency: "balanced",
      useLocal: false,
    });
    const polished = polishVoiceMp3Buffer(rawBuffer);
    fs.writeFileSync(targetPath, polished);
    console.log(`[OK] ${name}.mp3 (${polished.length} bytes)`);

    if (i < entries.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    }
  }

  console.log("Selesai generate voice Discord!");
}

run().catch((err) => {
  console.error("[VoiceTTS] Gagal:", err.message);
  process.exitCode = 1;
});
