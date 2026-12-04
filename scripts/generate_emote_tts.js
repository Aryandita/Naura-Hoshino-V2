"use strict";

const fs = require("node:fs");
const path = require("node:path");
const fishAudioService = require("../src/services/fishAudioService");
const { polishVoiceMp3Buffer } = require("./lib/audioPolish");

const EMOTES = {
  Wave: "[cheerful] Halo semuanya! Senang banget ketemu kamu di sini!",
  Thinking: "[curious] Hmm... [break] Naura lagi mikir bentar nih.",
  Dizzy: "[sighing] Aduh, kepala Naura agak muter-muter nih...",
  Cheers: "[excited] Yey! Semangat terus ya hari ini!",
  Shy: "[embarrassed] Hehe... [soft tone] Naura jadi agak malu nih.",
  Sleepy:
    "[yawning] Hoaamm... [soft tone] udah mulai ngantuk nih, istirahat bentar yuk.",
  BlowKiss:
    "[cheerful] Makasih banyak ya! [soft tone] Sehat dan bahagia selalu buat kamu!",
  AstralCast:
    "[excited] Kilau bintang buat harimu! Semoga semua rencanamu lancar ya!",
  StarPose: "[delighted] Tadaaa! Siap bersinar bareng Naura hari ini?",
};

const GREETINGS = {
  morning:
    "[cheerful] Selamat pagi! Semoga harimu dimulai dengan energi hangat dan mood yang bagus ya!",
  afternoon:
    "[cheerful] Selamat siang! Jangan lupa istirahat sebentar dan minum air biar tetap fokus ya.",
  evening:
    "[relaxed] Selamat sore! Pelan-pelan aja, waktunya tarik napas setelah aktivitas hari ini.",
  night:
    "[soft tone] Selamat malam... [break] Terima kasih sudah bertahan hari ini. Yuk santai bareng Naura.",
  welcome_owner:
    "[cheerful] Selamat datang kembali di ruang kendali! Semua sistem siap kamu cek kapan saja.",
  click_react: "[laughing] Eh, hai! Ada yang bisa Naura bantu sekarang?",
};

const emotesDir = path.join(__dirname, "../dashboard/public/sounds/emotes");
const greetingsDir = path.join(
  __dirname,
  "../dashboard/public/sounds/greetings",
);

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
  fs.mkdirSync(emotesDir, { recursive: true });
  fs.mkdirSync(greetingsDir, { recursive: true });

  const jobs = [
    ...Object.entries(EMOTES).map(([name, text]) => ({
      key: name.toLowerCase(),
      label: `emotes/${name.toLowerCase()}.mp3`,
      filePath: path.join(emotesDir, `${name.toLowerCase()}.mp3`),
      text,
    })),
    ...Object.entries(GREETINGS).map(([name, text]) => ({
      key: name.toLowerCase(),
      label: `greetings/${name.toLowerCase()}.mp3`,
      filePath: path.join(greetingsDir, `${name.toLowerCase()}.mp3`),
      text,
    })),
  ].filter((job) => (opts.only ? job.key === opts.only : true));

  if (jobs.length === 0) {
    throw new Error(`Nama emote/sapaan tidak ditemukan: ${opts.only}`);
  }

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    if (!opts.force && fs.existsSync(job.filePath)) {
      console.log(`[SKIP] ${job.label} sudah ada.`);
      continue;
    }

    if (opts.dryRun) {
      console.log(`[DRY-RUN] ${job.label} -> ${job.text}`);
      continue;
    }

    console.log(`[GENERATE] ${job.label}...`);
    const rawBuffer = await fishAudioService.generateSpeech(job.text, {
      format: "mp3",
      latency: "balanced",
      useLocal: false,
    });
    const polished = polishVoiceMp3Buffer(rawBuffer);
    fs.writeFileSync(job.filePath, polished);
    console.log(`[OK] ${job.label} (${polished.length} bytes)`);

    if (i < jobs.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    }
  }

  console.log("Selesai generate audio Dashboard Emotes & Sapaan!");
}

run().catch((err) => {
  console.error("[EmoteTTS] Gagal:", err.message);
  process.exitCode = 1;
});
