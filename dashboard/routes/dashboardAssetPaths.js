"use strict";

// =============================================================
// Sumber kebenaran path aset yang dirujuk dashboard.
//
// Filesystem-driven: nama file di sini divalidasi oleh
// src/utils/dashboardAssets.test.js terhadap isi disk sungguhan.
// Test itu yang menangkap bug "Surprised.png" dan "Salute.png" yang
// dirujuk padahal tidak pernah ada di assets/Naura_Expression/.
// =============================================================

/**
 * Avatar ekspresi Naura untuk fallback leaderboard.
 * Hanya memuat file yang benar-benar ada di disk.
 * @type {readonly string[]}
 */
const EXPRESSION_AVATARS = Object.freeze([
  "/assets/Naura_Expression/Thinking.png",
  "/assets/Naura_Expression/Cheers.png",
  "/assets/Naura_Expression/Read.png",
  "/assets/Naura_Expression/Shocked.png",
  "/assets/Naura_Expression/Sleepy.png",
]);

/**
 * Flag maintenance sementara: seluruh aset 3D Naura diisolasi dari branch main
 * (tersimpan aman di branch wip/naura-3d-maintenance) sampai re-rigging dan
 * animasi berbasis referensi selesai.
 */
const NAURA_3D_MAINTENANCE = true;

/**
 * Daftar model 3D aktif di branch main. Sengaja dikosongkan selama mode
 * maintenance agar halaman dashboard & CI tidak memuat file .glb/.vrm Naura.
 * @type {readonly string[]}
 */
const MODEL_3D = Object.freeze([]);

module.exports = {
  EXPRESSION_AVATARS,
  MODEL_3D,
  NAURA_3D_MAINTENANCE,
};
