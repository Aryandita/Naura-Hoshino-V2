"use strict";

// Helper murni untuk normalisasi lokasi dan deteksi progres pemain survival.
// Dipakai oleh UI builder, shop, market, travel, dan roam agar tombol serta
// petunjuk yang tampil selalu selaras dengan kondisi pemain sebenarnya.

const LOCATION_META = {
  desa: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  village: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  desa_sukamaju: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  sukamaju: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  desa_adisha: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  adisha: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  balai_desa: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Balai Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  hutan_pinus: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Tepi Hutan Pinus Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  tambang_gua: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Lereng Gua Tambang Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  jalanan: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Pinggir Jalan Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  hutan: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Hutan Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  sawah: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Sawah Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  pantai: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Pesisir Pantai Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  laut: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Pesisir Laut Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  tambang: {
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: "Tambang Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  kota: {
    regionGroup: "kota",
    shopKey: "kota",
    canonicalTravelKey: "kota_pratama",
    label: "Kota Pratama",
    isVillage: false,
    isCity: true,
    isAcademy: false,
    isPrison: false,
  },
  city: {
    regionGroup: "kota",
    shopKey: "kota",
    canonicalTravelKey: "kota_pratama",
    label: "Kota Pratama",
    isVillage: false,
    isCity: true,
    isAcademy: false,
    isPrison: false,
  },
  kota_pratama: {
    regionGroup: "kota",
    shopKey: "kota",
    canonicalTravelKey: "kota_pratama",
    label: "Kota Pratama",
    isVillage: false,
    isCity: true,
    isAcademy: false,
    isPrison: false,
  },
  pratama: {
    regionGroup: "kota",
    shopKey: "kota",
    canonicalTravelKey: "kota_pratama",
    label: "Kota Pratama",
    isVillage: false,
    isCity: true,
    isAcademy: false,
    isPrison: false,
  },
  park: {
    regionGroup: "kota",
    shopKey: "kota",
    canonicalTravelKey: "kota_pratama",
    label: "Taman Kota Pratama",
    isVillage: false,
    isCity: true,
    isAcademy: false,
    isPrison: false,
  },
  academy: {
    regionGroup: "academy",
    shopKey: "kota",
    canonicalTravelKey: "academy",
    label: "Naura Academy",
    isVillage: false,
    isCity: false,
    isAcademy: true,
    isPrison: false,
  },
  desa_khulkhas: {
    regionGroup: "desa_khulkhas",
    shopKey: "desa_khulkhas",
    canonicalTravelKey: "desa_khulkhas",
    label: "Desa Khul'Khas",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  khulkhas: {
    regionGroup: "desa_khulkhas",
    shopKey: "desa_khulkhas",
    canonicalTravelKey: "desa_khulkhas",
    label: "Desa Khul'Khas",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  hutan_dha_mhai: {
    regionGroup: "hutan_dha_mhai",
    shopKey: "hutan_dha_mhai",
    canonicalTravelKey: "hutan_dha_mhai",
    label: "Hutan Rimba Dha Mhai",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  dhamhai: {
    regionGroup: "hutan_dha_mhai",
    shopKey: "hutan_dha_mhai",
    canonicalTravelKey: "hutan_dha_mhai",
    label: "Hutan Rimba Dha Mhai",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  desa_lauh_than: {
    regionGroup: "desa_lauh_than",
    shopKey: "desa_lauh_than",
    canonicalTravelKey: "desa_lauh_than",
    label: "Desa Pesisir Lauh Than",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  lauhthan: {
    regionGroup: "desa_lauh_than",
    shopKey: "desa_lauh_than",
    canonicalTravelKey: "desa_lauh_than",
    label: "Desa Pesisir Lauh Than",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  tambang_raksasa: {
    regionGroup: "tambang_raksasa",
    shopKey: "tambang_raksasa",
    canonicalTravelKey: "tambang_raksasa",
    label: "Kawasan Tambang Raksasa",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  kampus_draken: {
    regionGroup: "kampus_draken",
    shopKey: "kampus_draken",
    canonicalTravelKey: "kampus_draken",
    label: "Kampus Universitas Draken",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  istana_draken: {
    regionGroup: "istana_draken",
    shopKey: "kampus_draken",
    canonicalTravelKey: "istana_draken",
    label: "Istana Draken",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  draken: {
    regionGroup: "istana_draken",
    shopKey: "kampus_draken",
    canonicalTravelKey: "istana_draken",
    label: "Istana Draken",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: false,
  },
  prison: {
    regionGroup: "prison",
    shopKey: null,
    canonicalTravelKey: "prison",
    label: "Penjara Kota Pratama",
    isVillage: false,
    isCity: false,
    isAcademy: false,
    isPrison: true,
  },
};

const PROPERTY_LABELS = {
  jalanan: "Belum Punya Hunian (Kemah/Jalanan)",
  gudang: "Pondok Bambu / Gudang Desa",
  kos: "Kamar Kos AC Pratama",
  rumah: "Rumah Klaster Pratama",
  mansion: "Mansion Kebayoran Pratama",
};

const VEHICLE_LABELS = {
  bicycle: "Sepeda Onthel / Gunung Harian",
  motorcycle: "Skutik Harian Kota Pratama",
  motor_bebek_sukamaju: "Bebek Trail Adisha 125cc",
  motor_neo_pratama: "Neo-Cyber Scrambler 250cc",
  motor_gletser_khulkhas: "Gletser Snow-Cruiser 300cc",
  motor_enduro_dhamhai: "Dha Mhai Wild Enduro 250cc",
  motor_wave_lauhthan: "Wave Runner Coastal 175cc",
  motor_astral_draken: "Astral Scholar E-Bike 400cc",
  motor_trike_tambang: "Colossal Quarry Heavy Trike 500cc",
};

/**
 * Menormalisasi string lokasi survival ke metadata wilayah yang konsisten.
 * @param {string|null|undefined} rawLocation
 * @returns {object}
 */
function normalizeSurvivalLocation(rawLocation) {
  const key = String(rawLocation || "desa")
    .trim()
    .toLowerCase();
  const matched = LOCATION_META[key];
  if (matched) {
    return Object.freeze({
      rawKey: key,
      ...matched,
      isOtherRegion:
        !matched.isVillage &&
        !matched.isCity &&
        !matched.isAcademy &&
        !matched.isPrison,
    });
  }
  return Object.freeze({
    rawKey: key || "desa",
    regionGroup: "desa",
    shopKey: "desa",
    canonicalTravelKey: "desa_sukamaju",
    label: key ? key.replace(/_/g, " ") : "Desa Adisha",
    isVillage: true,
    isCity: false,
    isAcademy: false,
    isPrison: false,
    isOtherRegion: false,
  });
}

function buildMilestoneHint(state) {
  if (state.isPrison) {
    return "Kamu sedang berada di Penjara Kota Pratama. Selesaikan masa tahanan terlebih dahulu sebelum bertransaksi atau bepergian.";
  }
  if (state.isVillage) {
    if (!state.hasProperty && !state.hasVehicle) {
      return "Masih merintis di desa: kumpulkan **SC** dari `/survival collect` atau `/survival roam`, lalu beli **Pondok Desa (1.500 SC)** dan **Sepeda Harian (2.000 SC)** di `/survival market` untuk membuka perjalanan ke kota.";
    }
    if (state.hasProperty && !state.hasVehicle) {
      return "Hunian desa sudah siap! Beli **Sepeda Harian (2.000 SC)** di `/survival market` atau **Bebek Trail** di dealer wilayah agar bisa merantau ke **Kota Pratama**.";
    }
    if (!state.hasProperty && state.hasVehicle) {
      return "Kendaraanmu sudah siap jalan! Tinggal beli **Pondok Desa (1.500 SC)** di `/survival market` agar syarat merantau ke kota terpenuhi.";
    }
    return "Hunian & kendaraan lengkap! Saat saldo **SC** dan bekal cukup, kamu bebas merantau ke **Kota Pratama** lewat `/survival travel`.";
  }
  if (state.isCity) {
    return "Di **Kota Pratama**, kamu bisa bekerja bergaji **PD** (`/survival work`), belanja butik kota, atau menukar **SC -> PD** di Bank Sentral.";
  }
  if (state.isAcademy) {
    return "Fokus belajar di **Naura Academy** (`/survival study`) untuk meraih ijazah agar bisa melamar pekerjaan tingkat lanjut di kota.";
  }
  return `Kamu sedang menjelajahi **${state.locationLabel}**. Manfaatkan pos lokal di \`/survival roam\` dan perlengkapan khas kawasan di \`/survival shop\`.`;
}

/**
 * Menginspeksi progres survival pemain untuk menyesuaikan tombol aksi dan deskripsi UI.
 * @param {object|null} survival
 * @param {object|null} profile
 * @returns {object}
 */
function inspectPlayerProgression(survival, profile = null) {
  const safeSurvival = survival || {};
  const locMeta = normalizeSurvivalLocation(safeSurvival.currentLocation);
  const inGameDay = Math.max(
    1,
    Math.floor(Number(safeSurvival.inGameDay) || 1),
  );
  const inGameHour = Math.max(
    0,
    Math.min(23, Math.floor(Number(safeSurvival.inGameHour) || 6)),
  );
  const level = Math.max(
    1,
    Math.floor(Number(safeSurvival.survival_level) || 1),
  );

  const propertyId = String(safeSurvival.propertyId || "jalanan")
    .trim()
    .toLowerCase();
  const hasProperty = Boolean(propertyId && propertyId !== "jalanan");
  const propertyLabel =
    PROPERTY_LABELS[propertyId] ||
    (hasProperty ? propertyId : PROPERTY_LABELS.jalanan);

  const rawVehicle = safeSurvival.vehicle
    ? String(safeSurvival.vehicle).trim().toLowerCase()
    : "";
  const hasVehicle = Boolean(
    rawVehicle && rawVehicle !== "none" && rawVehicle !== "null",
  );
  const vehicleLabel = hasVehicle
    ? VEHICLE_LABELS[rawVehicle] || rawVehicle
    : "Jalan Kaki (Belum punya kendaraan)";

  const hunger = Number.isFinite(Number(safeSurvival.hunger))
    ? Number(safeSurvival.hunger)
    : 100;
  const thirst = Number.isFinite(Number(safeSurvival.thirst))
    ? Number(safeSurvival.thirst)
    : 100;
  const stamina = Number.isFinite(Number(safeSurvival.stamina))
    ? Number(safeSurvival.stamina)
    : 100;
  const hp = Number.isFinite(Number(safeSurvival.hp))
    ? Number(safeSurvival.hp)
    : 100;
  const needsRecovery =
    hunger <= 25 || thirst <= 25 || stamina <= 20 || hp <= 30;

  const canTravelOutsideVillage = Boolean(
    hasProperty && hasVehicle && !locMeta.isPrison,
  );

  let stage = "perintis";
  let stageLabel = "Perintis Desa";
  if (locMeta.isPrison) {
    stage = "prison";
    stageLabel = "Masa Tahanan";
  } else if (locMeta.isCity || locMeta.isAcademy) {
    stage = locMeta.isAcademy ? "akademisi" : "kota_warga";
    stageLabel = locMeta.isAcademy
      ? "Pelajar Naura Academy"
      : "Warga Kota Pratama";
  } else if (locMeta.isOtherRegion) {
    stage = "penjelajah";
    stageLabel = "Penjelajah Nusantara";
  } else if (!canTravelOutsideVillage && inGameDay <= 5) {
    stage = "pemula";
    stageLabel = "Pendatang Baru Desa";
  } else if (canTravelOutsideVillage) {
    stage = "siap_merantau";
    stageLabel = "Perantau Siap Jalan";
  }

  const state = {
    inGameDay,
    inGameHour,
    level,
    rawLocation: locMeta.rawKey,
    regionGroup: locMeta.regionGroup,
    shopKey: locMeta.shopKey,
    canonicalTravelKey: locMeta.canonicalTravelKey,
    locationLabel: locMeta.label,
    isVillage: locMeta.isVillage,
    isCity: locMeta.isCity,
    isAcademy: locMeta.isAcademy,
    isCityOrAcademy: locMeta.isCity || locMeta.isAcademy,
    isOtherRegion: locMeta.isOtherRegion,
    isPrison: locMeta.isPrison,
    propertyId,
    propertyLabel,
    hasProperty,
    vehicleId: hasVehicle ? rawVehicle : null,
    vehicleLabel,
    hasVehicle,
    canTravelOutsideVillage,
    needsRecovery,
    stage,
    stageLabel,
    profileAvailable: Boolean(profile),
  };

  const nextMilestoneHint = buildMilestoneHint(state);
  const travelTag = canTravelOutsideVillage
    ? "Siap Travel Antar Wilayah"
    : "Belum Memenuhi Syarat Travel Kota";

  const statusBannerLine = [
    `📅 Hari ke-**${inGameDay}** (Lv.${level} • ${stageLabel})`,
    `📍 **${locMeta.label}** • 🏠 ${propertyLabel} • 🚲 ${vehicleLabel} (${travelTag})`,
  ].join("\n");

  return Object.freeze({
    ...state,
    nextMilestoneHint,
    statusBannerLine,
  });
}

module.exports = {
  LOCATION_META,
  PROPERTY_LABELS,
  VEHICLE_LABELS,
  normalizeSurvivalLocation,
  inspectPlayerProgression,
};
