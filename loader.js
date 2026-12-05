const { execFileSync, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { parseEnv } = require("node:util");

// ==========================================
// KONFIGURASI BOT & REPOSITORY
// ==========================================

// Default Repository Naura Hoshino V2
// Untuk repo privat, set GITHUB_TOKEN di environment hosting atau .env.
const REPO_URL = "https://github.com/Aryandita/Naura-Hoshino-V2.git";

// Nama branch utama di GitHub kamu
const BRANCH = "main";
const GIT_TOKEN_KEYS = ["GITHUB_TOKEN", "GIT_TOKEN", "GH_TOKEN", "github_token", "git_token"];

// File utama bot kamu yang akan dijalankan.
// Disamakan dengan `npm start` (lihat package.json) agar perilaku hosting
// identik: shard.js men-spawn index.js per shard dan menjalankan dashboard
// di shard utama. Jangan diganti ke index.js kecuali memang ingin mode satu
// proses tanpa ShardingManager.
const ENTRY_FILE = "shard.js";

// Daftar file penting yang WAJIB diamankan sebelum git reset dijalankan
// Kamu bisa menambahkan file lain di sini, misalnya: [".env", "config.json"]
const PROTECTED_FILES = [".env"];

function resolveProtectedRelativeCaPath() {
    let rawCaPath = process.env.DB_SSL_CA_PATH ? String(process.env.DB_SSL_CA_PATH).trim().replace(/^["']|["']$/g, "") : "";
    if (!rawCaPath) {
        const envPath = path.join(__dirname, ".env");
        if (fs.existsSync(envPath)) {
            try {
                const envRaw = fs.readFileSync(envPath, "utf8");
                const match = envRaw.match(/^\s*DB_SSL_CA_PATH\s*=\s*(.+)\s*$/m);
                if (match && match[1]) {
                    rawCaPath = match[1].trim().replace(/^["']|["']$/g, "");
                }
            } catch (_) {
                // Abaikan bila .env tidak terbaca; pemulihan utama tetap berjalan.
            }
        }
    }
    if (!rawCaPath) return null;
    const resolved = path.resolve(__dirname, rawCaPath);
    const relative = path.relative(__dirname, resolved);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
        return null;
    }
    return relative;
}

function getProtectedFilesList() {
    const list = [...PROTECTED_FILES];
    const caRelPath = resolveProtectedRelativeCaPath();
    if (caRelPath && !list.includes(caRelPath)) {
        list.push(caRelPath);
    }
    return list;
}

function getBackupFilePath(relativeFileName) {
    if (relativeFileName === ".env") {
        return path.join(BACKUP_DIR, ".env.bak");
    }
    return path.join(BACKUP_DIR, `${relativeFileName.replace(/[\\/]/g, "__")}.bak`);
}

// Direktori penyimpanan cadangan fisik
const BACKUP_DIR = path.join(__dirname, ".loader_backup");

// ==========================================
// KONFIGURASI WARNA ANSI & ASCII BANNER
// ==========================================

const COLORS = {
    reset: "\x1b[0m",
    bright: "\x1b[1m",
    cyan: "\x1b[36m",
    magenta: "\x1b[35m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    red: "\x1b[31m",
    blue: "\x1b[34m"
};

function printBanner() {
    const c = COLORS.cyan + COLORS.bright;
    const m = COLORS.magenta + COLORS.bright;
    const y = COLORS.yellow + COLORS.bright;
    const r = COLORS.reset;

    const banner = [
        `${c}╔══════════════════════════════════════════════════════════════════════╗${r}`,
        `${c}║${m}   _   _                        _   _           _     _               ${c}║${r}`,
        `${c}║${m}  | \\ | | __ _ _   _ _ __ __ _ | | | | ___  ___| |__ (_)_ __   ___    ${c}║${r}`,
        `${c}║${m}  |  \\| |/ _' | | | | '__/ _' || |_| |/ _ \\/ __| '_ \\| | '_ \\ / _ \\   ${c}║${r}`,
        `${c}║${m}  | |\\  | (_| | |_| | | | (_| ||  _  | (_) \\__ \\ | | | | | | | (_) |  ${c}║${r}`,
        `${c}║${m}  |_| \\_|\\__,_|\\__,_|_|  \\__,_||_| |_|\\___/|___/_| |_|_|_| |_|\\___/   ${c}║${r}`,
        `${c}║                                                                      ║${r}`,
        `${c}║${y}         [ NAURA HOSHINO V2 :: PTERODACTYL AUTO-SYNC LOADER ]         ${c}║${r}`,
        `${c}╚══════════════════════════════════════════════════════════════════════╝${r}`,
        `${COLORS.blue}  Repository : ${COLORS.reset}${REPO_URL}`,
        `${COLORS.blue}  Branch     : ${COLORS.reset}${BRANCH}`,
        `${COLORS.blue}  Entry File : ${COLORS.reset}${ENTRY_FILE}\n`
    ];

    console.log(banner.join("\n"));
}

// ==========================================
// FUNGSI HELPER & PROTEKSI FILE (.ENV)
// ==========================================

function executeCommand(command) {
    try {
        console.log(`${COLORS.cyan}[LOADER]${COLORS.reset} Menjalankan: ${COLORS.yellow}${command}${COLORS.reset}`);
        execSync(command, { stdio: "inherit", cwd: __dirname });
        return true;
    } catch (error) {
        console.error(`${COLORS.red}[LOADER ERROR] Gagal menjalankan perintah: ${command}${COLORS.reset}`);
        return false;
    }
}

// ==========================================
// INSTALASI DEPENDENSI TAHAN GANGGUAN
// ==========================================
// Biner ffmpeg-static diunduh dari GitHub Releases saat npm install; host
// Pterodactyl terkadang mendapat 504/putus koneksi dari CDN, sehingga satu
// kali gagal tidak boleh menggagalkan boot. Script instalasi dilewati agar
// bot tetap jalan tanpa binary ffmpeg (runtime sudah punya fallback via
// FFMPEG_PATH / binary sistem di src/config/env.js).
const NPM_INSTALL_MAX_ATTEMPTS = 3;
const NPM_INSTALL_RETRY_DELAY_MS = 15000;

function sleepSync(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* tunggu sinkron */ }
}

function npmInstallAttempt(flags) {
    return executeCommand(`npm install ${flags}`.trim());
}

function installDependencies(reason) {
    console.log(`${COLORS.cyan}[LOADER]${COLORS.reset} Menginstal dependensi (${reason})...`);

    for (let attempt = 1; attempt <= NPM_INSTALL_MAX_ATTEMPTS; attempt++) {
        if (npmInstallAttempt("--ignore-scripts")) {
            console.log(`${COLORS.green}[LOADER]${COLORS.reset} npm install sukses (script instalasi dilewati, termasuk download ffmpeg-static).`);
            warnFfmpegBinary();
            return true;
        }
        if (attempt < NPM_INSTALL_MAX_ATTEMPTS) {
            console.log(`${COLORS.yellow}[LOADER WARNING]${COLORS.reset} npm install gagal (percobaan ${attempt}/${NPM_INSTALL_MAX_ATTEMPTS}). Menunggu ${NPM_INSTALL_RETRY_DELAY_MS / 1000} detik lalu coba lagi...`);
            sleepSync(NPM_INSTALL_RETRY_DELAY_MS);
        }
    }

    // Node_modules bisa saja parsial; paket lain yang gagal terpasang pada
    // percobaan pertama tidak hilang karena npm ci akan membersihkannya.
    console.log(`${COLORS.yellow}[LOADER WARNING]${COLORS.reset} npm install gagal ${NPM_INSTALL_MAX_ATTEMPTS}x. Mencoba npm ci sebagai pilihan terakhir...`);
    if (executeCommand("npm ci --ignore-scripts")) {
        console.log(`${COLORS.green}[LOADER]${COLORS.reset} npm ci succeeds.`);
        warnFfmpegBinary();
        return true;
    }

    console.error(`${COLORS.red}[LOADER ERROR]${COLORS.reset} Instalasi dependensi tetap gagal. Dashboard mungkin tidak ter-build dan fitur depresi ffmpeg nonaktif, tetapi bot akan tetap dicoba dijalankan.`);
    return false;
}

// Node modules parsial = install sebelumnya gagal di tengah jalan dan
// menyisakan sebagian folder; keberadaan folder saja tidak cukup akurat.
function nodeModulesReady() {
    const required = ["discord.js", "tailwindcss", "ffmpeg-static", "poru"];
    for (const pkg of required) {
        const pkgDir = path.join(__dirname, "node_modules", pkg);
        if (!fs.existsSync(pkgDir)) return false;
        if (!fs.readdirSync(pkgDir).length) return false;
    }
    return true;
}

function warnFfmpegBinary() {
    const ffmpegPath = path.join(__dirname, "node_modules", "ffmpeg-static", "ffmpeg");
    if (!fs.existsSync(ffmpegPath)) {
        console.log(`${COLORS.yellow}[LOADER]${COLORS.reset} Binary ffmpeg-static belum terdownload; downloader akan memakai FFMPEG_PATH atau ffmpeg sistem bila tersedia.`);
    }
}

function getCommitHash() {
    try {
        return execSync("git rev-parse HEAD", { cwd: __dirname }).toString().trim();
    } catch (error) {
        return null;
    }
}

function getPackageJsonHash() {
    const pkgPath = path.join(__dirname, "package.json");
    if (fs.existsSync(pkgPath)) {
        return fs.readFileSync(pkgPath, "utf-8");
    }
    return null;
}

function backupProtectedFiles() {
    const memoryBackup = {};
    const protectedFiles = getProtectedFilesList();

    if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    for (const fileName of protectedFiles) {
        const filePath = path.join(__dirname, fileName);
        const backupFilePath = getBackupFilePath(fileName);

        if (fs.existsSync(filePath)) {
            try {
                const content = fs.readFileSync(filePath);
                memoryBackup[fileName] = content;
                fs.writeFileSync(backupFilePath, content);
                console.log(`${COLORS.green}[PROTECTOR]${COLORS.reset} Berhasil mengamankan backup untuk: ${COLORS.bright}${fileName}${COLORS.reset}`);
            } catch (err) {
                console.error(`${COLORS.red}[PROTECTOR ERROR] Gagal mem-backup ${fileName}: ${err.message}${COLORS.reset}`);
                if (fileName === ".env") process.exit(1);
            }
        } else if (fs.existsSync(backupFilePath)) {
            // Jika file utama hilang tapi ada cadangan di .loader_backup, ambil dari cadangan
            try {
                memoryBackup[fileName] = fs.readFileSync(backupFilePath);
                console.log(`${COLORS.yellow}[PROTECTOR]${COLORS.reset} File ${fileName} tidak ditemukan di root, memuat dari cadangan .loader_backup...`);
            } catch (err) {
                console.error(`${COLORS.red}[PROTECTOR ERROR] Gagal membaca cadangan ${fileName}: ${err.message}${COLORS.reset}`);
            }
        }
    }

    return memoryBackup;
}

function restoreProtectedFiles(memoryBackup) {
    const protectedFiles = memoryBackup
        ? Array.from(new Set([...getProtectedFilesList(), ...Object.keys(memoryBackup)]))
        : getProtectedFilesList();

    for (const fileName of protectedFiles) {
        const filePath = path.join(__dirname, fileName);
        const backupFilePath = getBackupFilePath(fileName);

        if (memoryBackup && memoryBackup[fileName]) {
            try {
                const dir = path.dirname(filePath);
                if (!fs.existsSync(dir)) {
                    fs.mkdirSync(dir, { recursive: true });
                }
                fs.writeFileSync(filePath, memoryBackup[fileName]);
                console.log(`${COLORS.green}[PROTECTOR]${COLORS.reset} File ${COLORS.bright}${fileName}${COLORS.reset} berhasil dipulihkan dengan aman.`);
            } catch (err) {
                console.error(`${COLORS.red}[PROTECTOR ERROR] Gagal memulihkan ${fileName}: ${err.message}${COLORS.reset}`);
                if (fileName === ".env") process.exit(1);
            }
        } else if (fs.existsSync(backupFilePath) && !fs.existsSync(filePath)) {
            try {
                const dir = path.dirname(filePath);
                if (!fs.existsSync(dir)) {
                    fs.mkdirSync(dir, { recursive: true });
                }
                fs.copyFileSync(backupFilePath, filePath);
                console.log(`${COLORS.green}[PROTECTOR]${COLORS.reset} File ${COLORS.bright}${fileName}${COLORS.reset} dipulihkan dari folder .loader_backup.`);
            } catch (err) {
                console.error(`${COLORS.red}[PROTECTOR ERROR] Gagal menyalin ulang cadangan ${fileName}: ${err.message}${COLORS.reset}`);
            }
        }
    }

    // Pengecekan khusus untuk .env jika benar-benar belum pernah dibuat
    const envPath = path.join(__dirname, ".env");
    const envExamplePath = path.join(__dirname, ".env.example");

    if (!fs.existsSync(envPath)) {
        if (fs.existsSync(envExamplePath)) {
            fs.copyFileSync(envExamplePath, envPath);
            console.log(`${COLORS.yellow}[PROTECTOR WARNING] File .env belum ada! Otomatis membuat .env baru dari .env.example. Silakan isi konfigurasi di dalamnya.${COLORS.reset}`);
        } else {
            console.log(`${COLORS.yellow}[PROTECTOR WARNING] File .env tidak ditemukan di server! Pastikan kamu sudah membuat file .env atau mengisi Environment Variables di panel Pterodactyl.${COLORS.reset}`);
        }
    }
}

function getChangedFilesList() {
    try {
        const rawFiles = execSync('git show --name-status --pretty="" HEAD', { cwd: __dirname })
            .toString()
            .trim();

        if (!rawFiles) return [];

        return rawFiles.split("\n").map((line) => {
            const parts = line.trim().split(/\s+/);
            const status = parts[0];
            const filePath = parts.slice(1).join(" ");

            if (status.startsWith("A")) {
                return `${COLORS.green}[+] ${filePath} (Ditambahkan)${COLORS.reset}`;
            } else if (status.startsWith("M")) {
                return `${COLORS.yellow}[~] ${filePath} (Diperbarui)${COLORS.reset}`;
            } else if (status.startsWith("D")) {
                return `${COLORS.red}[-] ${filePath} (Dihapus)${COLORS.reset}`;
            } else if (status.startsWith("R")) {
                return `${COLORS.cyan}[R] ${filePath} (Diganti Nama)${COLORS.reset}`;
            } else {
                return `${COLORS.blue}[*] ${filePath} (${status})${COLORS.reset}`;
            }
        });
    } catch (error) {
        return [];
    }
}

function printLatestCommitInfo() {
    try {
        // Mengambil Hash (%h), Author (%an), Waktu Relatif + Tanggal (%cr & %cd), dan Subjek Pesan Commit (%s)
        const logCommand = 'git log -1 --pretty=format:"%h%n%an%n%cr (%cd)%n%s" --date=format:"%d %b %Y, %H:%M"';
        const output = execSync(logCommand, { cwd: __dirname }).toString().trim().split("\n");

        const commitHash = output[0] || "-";
        const authorName = output[1] || "-";
        const commitTime = output[2] || "-";
        const commitMessage = output[3] || "-";

        const changedFiles = getChangedFilesList();

        const c = COLORS.cyan;
        const y = COLORS.yellow + COLORS.bright;
        const g = COLORS.green + COLORS.bright;
        const m = COLORS.magenta + COLORS.bright;
        const r = COLORS.reset;

        const infoBox = [
            `\n${c}┌──────────────────────────────────────────────────────────────────────┐${r}`,
            `${c}│${y} INFORMASI COMMIT AKTIF                                               ${c}│${r}`,
            `${c}├──────────────────────────────────────────────────────────────────────┤${r}`,
            `${c}│${r} ${COLORS.blue}Hash Commit  :${r} ${g}${commitHash}${r}`,
            `${c}│${r} ${COLORS.blue}Author       :${r} ${m}${authorName}${r}`,
            `${c}│${r} ${COLORS.blue}Waktu Commit :${r} ${commitTime}`,
            `${c}│${r} ${COLORS.blue}Pesan Commit :${r} ${COLORS.bright}${commitMessage}${r}`,
            `${c}├──────────────────────────────────────────────────────────────────────┤${r}`,
            `${c}│${y} DAFTAR FILE YANG BERUBAH (${changedFiles.length} File)${r}`
        ];

        if (changedFiles.length === 0) {
            infoBox.push(`${c}│${r}  Tidak ada perubahan file yang tercatat pada commit ini.`);
        } else {
            changedFiles.forEach((formattedFile) => {
                infoBox.push(`${c}│${r}  ${formattedFile}`);
            });
        }

        infoBox.push(`${c}└──────────────────────────────────────────────────────────────────────┘${r}\n`);

        console.log(infoBox.join("\n"));
    } catch (error) {
        console.error(`${COLORS.red}[LOADER ERROR] Gagal membaca detail commit terakhir.${COLORS.reset}`);
    }
}

// ==========================================
// TAHAP PRA-BOOT (SETARA `npm start` -> prestart)
// ==========================================

// Saat loader menjadi entry point, `npm start` tidak dijalankan, sehingga
// prestart bawaan tidak ikut berjalan. Padahal dbManager memakai strategi
// "produksi tidak auto-migrate", jadi migrasi WAJIB dipanggil manual di sini,
// ditambah build dashboard dan warmup cache agar perilakunya setara hosting.
const BOOT_TASKS = [
    { file: "scripts/ensure-build.js", label: "Membangun aset dashboard" },
    { file: "scripts/migrate.js", label: "Menjalankan migrasi database" },
    { file: "scripts/warmup-cache.js", label: "Warmup cache" },
];

function runBootTasks() {
    for (const task of BOOT_TASKS) {
        const taskPath = path.join(__dirname, task.file);
        if (!fs.existsSync(taskPath)) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} File boot task wajib ${task.file} (${task.label}) tidak ditemukan. Boot dihentikan (fail-closed).`);
            process.exit(1);
        }
        const ok = executeCommand(`node "${task.file}"`);
        if (!ok) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} ${task.label} gagal. Boot dihentikan (fail-closed); perbaiki penyebabnya sebelum restart.`);
            process.exit(1);
        }
    }
}

// ==========================================
// ALUR LOGIKA UTAMA
// ==========================================

function createGitAccess(defaultUrl, settings = process.env) {
    const configuredUrl = (settings.GIT_ADDRESS || defaultUrl).replace(/^["']|["']$/g, "").trim();
    const url = new URL(/^https?:\/\//i.test(configuredUrl) ? configuredUrl : `https://${configuredUrl}`);
    if (url.search || url.hash) {
        throw new Error("URL remote Git tidak boleh memiliki query atau fragmen.");
    }
    const token = (GIT_TOKEN_KEYS.map((key) => settings[key]).find(Boolean) || "")
        .replace(/^["']|["']$/g, "").trim();
    const username = !token && url.password && url.username
        ? decodeURIComponent(url.username)
        : "x-access-token";
    const password = token || decodeURIComponent(url.password || url.username);
    url.username = "";
    url.password = "";

    const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "" };
    for (const key of GIT_TOKEN_KEYS) delete gitEnv[key];
    delete gitEnv.GIT_ADDRESS;
    const remoteUrl = url.href;
    if (!password) return { remoteUrl, gitEnv, fetchEnv: gitEnv };
    if (url.protocol !== "https:") {
        throw new Error("Autentikasi Git membutuhkan URL HTTPS.");
    }

    const configIndex = Number(gitEnv.GIT_CONFIG_COUNT || 0);
    const authorization = Buffer.from(`${username}:${password}`, "utf8").toString("base64");
    const fetchEnv = {
        ...gitEnv,
        GIT_CONFIG_COUNT: String(configIndex + 1),
        [`GIT_CONFIG_KEY_${configIndex}`]: `http.${url.origin}${url.pathname}.extraHeader`,
        [`GIT_CONFIG_VALUE_${configIndex}`]: `Authorization: Basic ${authorization}`,
        GIT_TRACE_REDACT: "1",
    };
    return { remoteUrl, gitEnv, fetchEnv };
}

function setGitOrigin(remoteUrl, options) {
    try {
        execFileSync("git", ["remote", "set-url", "origin", remoteUrl], { ...options, stdio: "ignore" });
    } catch {
        execFileSync("git", ["remote", "add", "origin", remoteUrl], options);
    }
}

function fetchOrigin(gitAccess) {
    try {
        const options = { cwd: __dirname, stdio: "inherit", env: gitAccess.gitEnv };
        setGitOrigin(gitAccess.remoteUrl, options);
        execFileSync("git", ["fetch", "origin"], { ...options, env: gitAccess.fetchEnv });
        return true;
    } catch {
        return false;
    }
}

function setupAndRun() {
    printBanner();
    console.log(`${COLORS.cyan}[LOADER]${COLORS.reset} Memulai pemeriksaan repositori...`);

    // Mencegah error dubious ownership di Pterodactyl / Docker container
    executeCommand('git config --global --add safe.directory "*"');

    const isGitRepo = fs.existsSync(path.join(__dirname, ".git"));
    const envPath = path.join(__dirname, ".env");
    let gitAccess;
    try {
        const fileSettings = fs.existsSync(envPath) ? parseEnv(fs.readFileSync(envPath, "utf8")) : {};
        const settings = {};
        for (const key of ["GIT_ADDRESS", ...GIT_TOKEN_KEYS]) {
            settings[key] = process.env[key] || fileSettings[key];
        }
        gitAccess = createGitAccess(REPO_URL, settings);
    } catch {
        console.error("[LOADER] Konfigurasi remote Git tidak valid.");
    }

    if (!isGitRepo) {
        // ----------------------------------------------------
        // KONDISI 1: Instalasi Pertama Kali (Clone / Init)
        // ----------------------------------------------------
        console.log(`${COLORS.yellow}[LOADER]${COLORS.reset} Repositori belum ada. Melakukan sinkronisasi awal...`);

        // Amankan file .env jika sudah dibuat lebih dulu sebelum git init
        const savedFiles = backupProtectedFiles();

        if (!executeCommand("git init")) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Gagal menginisialisasi repositori Git. Boot dihentikan (fail-closed).`);
            restoreProtectedFiles(savedFiles);
            process.exit(1);
        }
        const fetchOk = gitAccess && fetchOrigin(gitAccess);
        if (!fetchOk) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Gagal mengambil data dari repository. Periksa koneksi internet atau URL repository. Boot dihentikan (fail-closed).`);
            restoreProtectedFiles(savedFiles);
            process.exit(1);
        }

        executeCommand(`git checkout -f -B ${BRANCH} origin/${BRANCH}`);
        const resetSuccess = executeCommand(`git reset --hard origin/${BRANCH}`);
        if (!resetSuccess) {
            console.log(`${COLORS.yellow}[LOADER]${COLORS.reset} Branch '${BRANCH}' tidak ditemukan, mencoba branch 'master'...`);
            if (!executeCommand("git reset --hard origin/master")) {
                console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Gagal menyinkronkan kode dari remote. Boot dihentikan (fail-closed).`);
                restoreProtectedFiles(savedFiles);
                process.exit(1);
            }
        }

        // Pulihkan file .env setelah git reset selesai
        restoreProtectedFiles(savedFiles);

        // Tampilkan informasi commit dan daftar file setelah git reset selesai
        printLatestCommitInfo();
        
        console.log(`${COLORS.cyan}[LOADER]${COLORS.reset} Menginstal dependensi awal (npm install)...`);
        if (!installDependencies("instalasi pertama")) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Instalasi dependensi gagal. Boot dihentikan (fail-closed).`);
            process.exit(1);
        }
    } else {
        // ----------------------------------------------------
        // KONDISI 2: Repositori Sudah Ada (Update Otomatis)
        // ----------------------------------------------------
        console.log(`${COLORS.cyan}[LOADER]${COLORS.reset} Repositori terdeteksi. Memeriksa commit terbaru dari remote...`);

        // Catat hash commit dan isi package.json sebelum update
        const oldCommit = getCommitHash();
        const oldPackageJson = getPackageJsonHash();

        // Amankan file .env dan file penting sebelum git reset dijalankan
        const savedFiles = backupProtectedFiles();

        const fetchOk = gitAccess && fetchOrigin(gitAccess);

        // Force reset lokal agar sama persis dengan commit terbaru di remote.
        // Bila fetch gagal, ref origin/* bisa saja sudah usang: lewati reset
        // supaya kode lokal yang sekarang tidak ditimpa versi lama, lalu tetap
        // jalankan bot agar layanan tidak mati total.
        if (!fetchOk) {
            console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Fetch gagal. Kode lokal tidak dijalankan tanpa sinkronisasi terverifikasi; boot dihentikan (fail-closed).`);
            restoreProtectedFiles(savedFiles);
            process.exit(1);
        } else {
            const updateSuccess = executeCommand(`git reset --hard origin/${BRANCH}`);
            if (!updateSuccess) {
                console.log(`${COLORS.yellow}[LOADER]${COLORS.reset} Mencoba sinkronisasi ke branch 'master'...`);
                if (!executeCommand("git reset --hard origin/master")) {
                    console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Reset ke remote gagal. Boot dihentikan (fail-closed).`);
                    restoreProtectedFiles(savedFiles);
                    process.exit(1);
                }
            }
        }

        // Pulihkan file .env tepat setelah git reset selesai
        restoreProtectedFiles(savedFiles);

        const newCommit = getCommitHash();
        const newPackageJson = getPackageJsonHash();

        if (oldCommit !== newCommit) {
            console.log(`${COLORS.green}[LOADER] Pembaruan berhasil diterapkan! Commit: ${oldCommit?.slice(0, 7)} -> ${newCommit?.slice(0, 7)}${COLORS.reset}`);
        } else {
            console.log(`${COLORS.green}[LOADER] Tidak ada commit baru. File sudah berada pada versi terbaru (${newCommit?.slice(0, 7)}).${COLORS.reset}`);
        }

        // Tampilkan informasi commit dan daftar file setelah git reset selesai
        printLatestCommitInfo();

        // Jalankan npm install HANYA jika package.json berubah atau
        // node_modules tidak lengkap (parsial karena install sebelumnya gagal).
        if (!nodeModulesReady() || oldPackageJson !== newPackageJson) {
            if (!installDependencies("perubahan dependency atau node_modules parsial")) {
                console.error(`${COLORS.red}[LOADER FATAL]${COLORS.reset} Instalasi dependensi gagal. Boot dihentikan (fail-closed).`);
                process.exit(1);
            }
        } else {
            console.log(`${COLORS.green}[LOADER]${COLORS.reset} Tidak ada perubahan dependency. Melewati npm install untuk menghemat waktu booting.`);
        }
    }

    // Tahap pra-boot wajib sebelum bot dijalankan (migrasi, build, warmup).
    runBootTasks();

    // ----------------------------------------------------
    // KONDISI 3: Menjalankan Bot
    // ----------------------------------------------------
    const targetFile = path.join(__dirname, ENTRY_FILE);
    if (fs.existsSync(targetFile)) {
        console.log(`\n${COLORS.cyan}════════════════════════════════════════════════════════════════════════${COLORS.reset}`);
        console.log(`${COLORS.green}${COLORS.bright}[LOADER] Memulai eksekusi Naura Hoshino V2 (${ENTRY_FILE})...${COLORS.reset}`);
        console.log(`${COLORS.cyan}════════════════════════════════════════════════════════════════════════${COLORS.reset}\n`);
        require(targetFile);
    } else {
        console.error(`${COLORS.red}[LOADER FATAL] File ${ENTRY_FILE} tidak ditemukan di direktori saat ini!${COLORS.reset}`);
        process.exit(1);
    }
}

setupAndRun();
