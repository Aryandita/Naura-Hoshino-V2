"use strict";

/**
 * dashboard/routes/survival.js - Router Tactical War Room & Survival Territory
 *
 * Mengelola endpoint API untuk 8x8 Land Grid, Relic Towers, dan World Boss Tracker.
 */

const express = require("express");
const { randomUUID } = require("node:crypto");
const { logger } = require("../../src/managers/logger");
const { requireApiLogin } = require("../middleware/auth");
const { registerWarRoom } = require("./warRoom");
const { buildMapNpcs } = require("./adishaMapNpcs");
const { registerAdishaNpcRoutes } = require("./adishaNpcInteractions");
const { executeAtomicPayment } = require("../../src/utils/transactionHelper");

module.exports = () => {
  const router = express.Router();

  // Default timeout untuk survival route
  router.use((req, res, next) => {
    req.timeoutMs = 30000;
    next();
  });

  // ------------------------------------------------------------------
  // 0. Profil Karakter Survival (Mobile & Web Dashboard)
  // ------------------------------------------------------------------
  router.get("/profile", async (req, res) => {
    if (
      typeof req.isAuthenticated !== "function" ||
      !req.isAuthenticated() ||
      !req.user
    ) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    try {
      const cacheManager = require("../../src/managers/cacheManager");
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(req.user.id),
        cacheManager.getUserSurvival(req.user.id),
      ]);
      let weather = "sunny";
      try {
        const seasonEngine = require("../../src/services/seasonEngine");
        weather = seasonEngine.getCurrentWeather?.()?.id || "sunny";
      } catch (_) {}

      return res.json({
        success: true,
        hp: Number(survival?.hp ?? 100),
        health: Number(survival?.hp ?? 100),
        maxHp: calculateMaxHp(survival),
        hunger: Number(survival?.hunger ?? 100),
        thirst: Number(survival?.thirst ?? 100),
        stamina: Number(survival?.stamina ?? 100),
        maxStamina: getMaxEnergy(getUserPremiumTier(profile)),
        sukamajuCoins: Number(
          survival?.sukamajuCoins ?? survival?.starFragments ?? 0,
        ),
        starFragments: Number(
          survival?.sukamajuCoins ?? survival?.starFragments ?? 0,
        ),
        pratamaDollars: Number(
          profile?.pratamaDollars ?? profile?.economy_wallet ?? 0,
        ),
        wallet: Number(profile?.pratamaDollars ?? profile?.economy_wallet ?? 0),
        scholarshipVouchers: Number(
          survival?.scholarshipVouchers ?? survival?.coupons ?? 0,
        ),
        coupons: Number(
          survival?.scholarshipVouchers ?? survival?.coupons ?? 0,
        ),
        adishaDiamonds: Number(survival?.adishaDiamonds ?? 0),
        medaliPermainan: Number(profile?.medaliPermainan ?? 0),
        level: Number(survival?.survival_level || survival?.level || 1),
        xp: Number(survival?.survival_xp || survival?.xp || 0),
        weather,
        inventory: Array.isArray(profile?.inventory) ? profile.inventory : [],
        activeQuest: survival?.activeQuest || null,
      });
    } catch (err) {
      logger.error("[API Survival Profile] Error:", err);
      return res.status(500).json({ error: "Gagal memuat profil survival." });
    }
  });

  registerWarRoom(router);

  // ------------------------------------------------------------------
  // 6. Endpoint Peta Dunia Adisha & Roam Interaktif
  // ------------------------------------------------------------------
  const {
    ADISHA_REGIONS,
    ADISHA_VEHICLES,
    getVehicleInfo,
    calculateResaleValue,
    canAccessArea,
    calculateRoamCost,
    evaluateWorkEligibility,
  } = require("../../src/survival/data/adishaWorldData");
  const cacheManager = require("../../src/managers/cacheManager");
  const { getTimeState } = require("../../src/survival/helpers/survivalTime");
  const {
    calculateMaxHp,
  } = require("../../src/survival/engines/survivalLeveling");
  const {
    getMaxEnergy,
    getUserPremiumTier,
  } = require("../../src/premium/premiumHelper");

  const CURRENCY_FIELDS = Object.freeze({
    SC: { owner: "survival", field: "sukamajuCoins" },
    PD: { owner: "profile", field: "pratamaDollars" },
    VB: { owner: "survival", field: "scholarshipVouchers" },
  });

  function currencyFieldOf(currencyType) {
    return CURRENCY_FIELDS[currencyType] || null;
  }

  function balanceOf(player, currencyType) {
    const config = currencyFieldOf(currencyType);
    return config ? Number(player[config.field] ?? 0) : 0;
  }

  async function refundCurrency(userId, currencyType, amount) {
    const config = currencyFieldOf(currencyType);
    if (!config || amount <= 0) return false;
    return config.owner === "profile"
      ? cacheManager.incrementUserProfile(userId, { [config.field]: amount })
      : cacheManager.incrementUserSurvival(userId, { [config.field]: amount });
  }

  async function freshBalance(userId, currencyType) {
    const config = currencyFieldOf(currencyType);
    if (!config) return 0;
    const holder =
      config.owner === "profile"
        ? await cacheManager.getUserProfile(userId)
        : await cacheManager.getUserSurvival(userId);
    return Number(holder?.[config.field] ?? 0);
  }

  async function runPlayerMutation(req, workFn) {
    return cacheManager.withLock(
      `lock:dashboard:survival:${req.user.id}`,
      10000,
      async () => {
        const player = await resolvePlayerSurvivalState(req);
        if (!player.isLoggedIn) {
          return {
            status: 503,
            body: {
              success: false,
              error: "Data petualang belum bisa dimuat.",
            },
          };
        }
        return workFn(player);
      },
    );
  }

  const UUID_V4_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function strictKeyOf(req) {
    const headerKey = req.headers?.["idempotency-key"];
    const bodyKey = req.body?.requestId;
    const candidate =
      typeof headerKey === "string" && headerKey ? headerKey : bodyKey;
    return typeof candidate === "string" && UUID_V4_RE.test(candidate)
      ? candidate.toLowerCase()
      : null;
  }

  async function runPaidMutation({
    player,
    currencyType,
    amount,
    reason,
    action,
    requestKey,
  }) {
    const config = currencyFieldOf(currencyType);
    if (!config) return { ok: false, reason: "INVALID_CURRENCY" };
    // Jalur dashboard tetap legacy bila klien belum mengirim kunci valid:
    // frontend belum mengirim Idempotency-Key, jadi fail-closed di sini
    // akan memutus pembelian lama. Mode strict hanya bila UUIDv4 valid.
    if (!requestKey) {
      logger.warn(
        `[DashboardSurvival] Pembayaran legacy tanpa kunci idempotensi user=${player.userId} reason=${reason}`,
      );
      return executeAtomicPayment({
        userId: player.userId,
        amount,
        currency: config.field,
        reason,
        action,
      });
    }
    return executeAtomicPayment({
      userId: player.userId,
      amount,
      currency: config.field,
      reason,
      action,
      requestId: requestKey,
      idempotency: "required",
    });
  }

  function paymentFailure(payment, insufficientMessage) {
    if (
      payment.reason === "insufficient" ||
      payment.reason === "INSUFFICIENT_FUNDS"
    ) {
      return {
        status: 400,
        body: { success: false, error: insufficientMessage },
      };
    }
    return {
      status: 409,
      body: {
        success: false,
        code: "TRANSACTION_UNCONFIRMED",
        error: `Status transaksi dan saldo belum dapat dipastikan; refund otomatis tidak dijalankan. Jangan ulangi transaksi dan hubungi pengelola.${payment.reference ? ` Referensi: ${payment.reference}` : ""}`,
        ...(payment.reference ? { reference: payment.reference } : {}),
      },
    };
  }

  // Helper untuk membaca status pemain yang sudah terautentikasi.
  async function resolvePlayerSurvivalState(req) {
    const isAuth =
      typeof req.isAuthenticated === "function" &&
      req.isAuthenticated() &&
      req.user;
    if (isAuth) {
      try {
        const [survival, profile] = await Promise.all([
          cacheManager.getUserSurvival(req.user.id),
          cacheManager.getUserProfile(req.user.id),
        ]);
        if (!survival || !profile) return { isLoggedIn: false };
        const currentAreaId = survival.currentLocation || "desa_sukamaju";
        const currentLocId = survival.rpg_state?.currentSubLocation || "warung";
        const vehicleId = survival.vehicle || null;
        return {
          isLoggedIn: true,
          userId: req.user.id,
          displayName: req.user.username || req.user.displayName || "Petualang",
          avatar: req.user.avatar
            ? `https://cdn.discordapp.com/avatars/${req.user.id}/${req.user.avatar}.png`
            : "/assets/core/avatar.png",
          currentAreaId,
          currentLocationId: currentLocId,
          vehicle: vehicleId,
          activeVehicle: getVehicleInfo(vehicleId),
          level: survival.survival_level ?? null,
          hp: survival.hp ?? null,
          maxHp: calculateMaxHp(survival),
          stamina: survival.stamina ?? null,
          maxStamina: getMaxEnergy(getUserPremiumTier(profile)),
          hunger: survival.hunger ?? null,
          thirst: survival.thirst ?? null,
          sukamajuCoins: Number(
            survival.sukamajuCoins ?? survival.starFragments ?? 0,
          ),
          pratamaDollars: Number(
            profile?.pratamaDollars ?? profile?.coins ?? profile?.balance ?? 0,
          ),
          scholarshipVouchers: Number(
            survival.scholarshipVouchers ?? survival.coupons ?? 0,
          ),
          stats: {
            strength: Number(survival.strength || 5),
            intelligence: Number(survival.intelligence || 6),
            agility: Number(survival.agility || 5),
            charisma: Number(survival.charisma || 7),
            luck: Number(survival.luck || 5),
          },
        };
      } catch (err) {
        logger.warn(
          `[AdishaMap] Gagal mengambil data user live: ${err.message}`,
        );
      }
    }

    return { isLoggedIn: false };
  }

  // 6.1 Data Peta Dunia Adisha Lengkap
  router.get("/world/adisha-map", (req, res) => {
    try {
      const now = new Date();
      const inGameHour = Math.floor(
        (now.getHours() * 60 + now.getMinutes()) / 60,
      );
      const timeState = getTimeState(inGameHour);
      let weather = "sunny";
      try {
        const seasonEngine = require("../../src/services/seasonEngine");
        weather = seasonEngine.getCurrentWeather?.()?.id || "sunny";
      } catch (_) {}
      let worldPois = null;
      try {
        const {
          REGIONS: WORLD_REGIONS,
        } = require("../../src/survival/data/worldMapData");
        worldPois = WORLD_REGIONS;
      } catch (_) {}

      return res.json({
        success: true,
        worldName: "Benua Adisha",
        tagline: "Ekosistem Kehidupan & Petualangan Naura Wilds",
        inGameHour,
        timeState,
        weather,
        regions: ADISHA_REGIONS,
        worldPois,
        vehicles: ADISHA_VEHICLES,
        mapNpcs: buildMapNpcs(),
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.2 Status & Vitalitas Pemain
  router.get("/world/player-status", async (req, res) => {
    try {
      if (!req.isAuthenticated?.() || !req.user) {
        return res.json({
          success: true,
          player: {
            isLoggedIn: false,
            currentAreaId: "desa_sukamaju",
            currentLocationId: "balai_desa",
          },
        });
      }
      const player = await resolvePlayerSurvivalState(req);
      if (!player.isLoggedIn) {
        return res.status(503).json({
          success: false,
          error: "Data petualang belum bisa dimuat.",
        });
      }
      return res.json({ success: true, player });
    } catch (err) {
      logger.warn("[AdishaMap] Gagal memuat status pemain:", err);
      return res
        .status(503)
        .json({ success: false, error: "Data petualang belum bisa dimuat." });
    }
  });

  // 6.3 Berpindah Tempat (Roam)
  router.post("/world/roam", requireApiLogin, async (req, res) => {
    try {
      const { targetAreaId, targetLocationId } = req.body || {};
      if (!targetAreaId || !targetLocationId) {
        return res.status(400).json({
          success: false,
          error: "Target wilayah dan sub-lokasi wajib diisi.",
        });
      }

      const area = ADISHA_REGIONS[targetAreaId];
      if (!area) {
        return res.status(404).json({
          success: false,
          error: `Wilayah ${targetAreaId} tidak ditemukan.`,
        });
      }

      const location = area.locations?.[targetLocationId];
      if (!location) {
        return res.status(404).json({
          success: false,
          error: `Sub-lokasi ${targetLocationId} tidak ditemukan di wilayah ini.`,
        });
      }

      const outcome = await runPlayerMutation(req, async (player) => {
        // Cek izin akses wilayah (Kawasan Tambang Raksasa wajib kendaraan)
        const accessCheck = canAccessArea(targetAreaId, player.vehicle);
        if (!accessCheck.canAccess) {
          return {
            status: 403,
            body: {
              success: false,
              error: accessCheck.reason,
              requiresVehicle: true,
            },
          };
        }

        const roamCost = calculateRoamCost(
          player.currentAreaId,
          targetAreaId,
          targetLocationId,
          player.vehicle,
        );

        if (player.stamina < roamCost) {
          return {
            status: 400,
            body: {
              success: false,
              error: `Stamina tidak mencukupi untuk menjelajah ke ${location.name}. Butuh ${roamCost} Stamina, sisa staminamu ${player.stamina}.`,
            },
          };
        }

        const newStamina = Math.max(0, player.stamina - roamCost);

        await cacheManager.updateUserSurvival(player.userId, {
          stamina: newStamina,
          currentLocation: targetAreaId,
        });
        await cacheManager.mutateUserSurvivalJson(
          player.userId,
          "rpg_state",
          (state) => ({
            ...(state && typeof state === "object" ? state : {}),
            currentSubLocation: targetLocationId,
          }),
        );

        return { status: 200, body: { roamCost, newStamina, player } };
      });

      if (outcome.status !== 200) {
        return res.status(outcome.status).json(outcome.body);
      }

      const { roamCost, newStamina, player } = outcome.body;
      const isCrossRegion = player.currentAreaId !== targetAreaId;
      const vehicleBonusText = player.activeVehicle
        ? ` Mengendarai ${player.activeVehicle.name} (diskon stamina aktif).`
        : "";
      const message = isCrossRegion
        ? `Kamu menempuh perjalanan jauh dan tiba di ${location.name} (${area.name})! Terpakai ${roamCost} Stamina.${vehicleBonusText}`
        : `Kamu melangkah santai dan sampai di ${location.name}. Terpakai ${roamCost} Stamina.${vehicleBonusText}`;

      return res.json({
        success: true,
        message,
        roamCost,
        currentAreaId: targetAreaId,
        currentLocationId: targetLocationId,
        newStamina,
        location,
        vehicleUsed: player.activeVehicle?.name || null,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.4 Bekerja di Sub-Lokasi
  router.post("/world/work", requireApiLogin, async (req, res) => {
    try {
      const { areaId, locationId } = req.body || {};
      const area = ADISHA_REGIONS[areaId];
      if (!area)
        return res
          .status(404)
          .json({ success: false, error: "Wilayah tidak ditemukan." });

      const location = area.locations?.[locationId];
      if (!location || !location.workAvailable) {
        return res.status(400).json({
          success: false,
          error: "Tidak ada lowongan pekerjaan di tempat ini.",
        });
      }

      const outcome = await runPlayerMutation(req, async (player) => {
        // Cek kelayakan statistik
        const eligibility = evaluateWorkEligibility(location, player.stats);
        if (!eligibility.canWork) {
          return {
            status: 400,
            body: {
              success: false,
              error: `Syarat fisik belum terpenuhi untuk pekerjaan ini: ${eligibility.missing.join(", ")}.`,
              missing: eligibility.missing,
            },
          };
        }

        const workStaminaCost = 10;
        if (player.stamina < workStaminaCost) {
          return {
            status: 400,
            body: {
              success: false,
              error: `Stamina kamu terlalu lelah untuk bekerja. Butuh ${workStaminaCost} Stamina, sisa ${player.stamina}.`,
            },
          };
        }

        const reward = location.workReward || {
          currency: "SC",
          amount: 30,
          exp: 5,
        };
        const newStamina = Math.max(0, player.stamina - workStaminaCost);

        await cacheManager.updateUserSurvival(player.userId, {
          stamina: newStamina,
        });

        const config = currencyFieldOf(reward.currency);
        if (config) {
          const deltas = { [config.field]: reward.amount };
          if (config.owner === "profile") {
            await cacheManager.incrementUserProfile(player.userId, deltas);
          } else {
            await cacheManager.incrementUserSurvival(player.userId, deltas);
          }
        }

        try {
          const leveling = require("../../src/survival/engines/survivalLeveling");
          await leveling.addPlayerXP(player.userId, reward.exp || 5);
        } catch (_) {}

        const newBalance = await freshBalance(player.userId, reward.currency);
        return { status: 200, body: { reward, newStamina, newBalance } };
      });

      if (outcome.status !== 200) {
        return res.status(outcome.status).json(outcome.body);
      }

      const { reward, newStamina, newBalance } = outcome.body;
      return res.json({
        success: true,
        message: `Selesai bekerja sebagai "${location.jobTitle || "Pekerja"}"! Kamu menerima upah ${reward.amount} ${reward.currency} dan +${reward.exp} EXP.`,
        reward,
        newStamina,
        newBalance,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.5 Belanja di Toko / Warung
  router.post("/world/shop/buy", requireApiLogin, async (req, res) => {
    try {
      const { areaId, locationId, itemId } = req.body || {};
      const requestKey = strictKeyOf(req);
      const area = ADISHA_REGIONS[areaId];
      if (!area)
        return res
          .status(404)
          .json({ success: false, error: "Wilayah tidak ditemukan." });

      const location = area.locations?.[locationId];
      if (!location || !Array.isArray(location.shopItems)) {
        return res
          .status(400)
          .json({ success: false, error: "Bukan tempat berbelanja." });
      }

      const item = location.shopItems.find((it) => it.itemId === itemId);
      if (!item) {
        return res.status(404).json({
          success: false,
          error: "Barang tidak tersedia di toko ini.",
        });
      }

      const currencyType = item.currency || "SC";
      const outcome = await runPlayerMutation(req, async (player) => {
        const currentBal = balanceOf(player, currencyType);
        if (currentBal < item.price) {
          return {
            status: 400,
            body: {
              success: false,
              error: `Saldo tidak cukup! Butuh ${item.price} ${currencyType}, saldo kamu saat ini ${currentBal} ${currencyType}.`,
            },
          };
        }

        const restores = item.restores || {};
        const maxStamina = Number(player.maxStamina) || 100;
        const maxHp = Number(player.maxHp) || 100;
        const newStamina = Math.min(
          maxStamina,
          player.stamina + (restores.stamina || 0),
        );
        const newHunger = Math.min(100, player.hunger + (restores.hunger || 0));
        const newThirst = Math.min(100, player.thirst + (restores.thirst || 0));
        const newHp = Math.min(maxHp, player.hp + (restores.hp || 0));

        const payment = await runPaidMutation({
          player,
          currencyType,
          amount: item.price,
          reason: `dashboard_shop_${item.itemId}`,
          requestKey,
          action: async () => {
            const updated = await cacheManager.updateUserSurvival(
              player.userId,
              {
                stamina: newStamina,
                hunger: newHunger,
                thirst: newThirst,
                hp: newHp,
              },
            );
            if (!updated)
              throw new Error("Status penyimpanan vital belum pasti.");

            if (item.isTicket) {
              const {
                addItemsAtomic,
              } = require("../../src/survival/engines/inventoryHelper");
              const stored = await addItemsAtomic(player.userId, [
                { id: item.itemId, amount: 1, name: item.name },
              ]);
              if (!stored || stored.ok === false) {
                throw new Error("Gagal menyimpan tiket ke tas.");
              }
            }
          },
        });

        if (!payment.ok) {
          return paymentFailure(
            payment,
            `Saldo tidak cukup! Butuh ${item.price} ${currencyType}, saldo kamu saat ini ${currentBal} ${currencyType}.`,
          );
        }

        const newBal = await freshBalance(player.userId, currencyType);
        return {
          status: 200,
          body: {
            newBal,
            vitality: {
              hp: newHp,
              stamina: newStamina,
              hunger: newHunger,
              thirst: newThirst,
            },
          },
        };
      });

      if (outcome.status !== 200) {
        return res.status(outcome.status).json(outcome.body);
      }

      return res.json({
        success: true,
        message: item.isTicket
          ? `Berhasil membeli ${item.name}! Tiket disimpan di tas untuk kencan.`
          : `Berhasil membeli dan mengonsumsi ${item.name}! Vitalitasmu pulih.`,
        item,
        newBalance: outcome.body.newBal,
        vitality: outcome.body.vitality,
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.6 Pembelian Kendaraan Bermotor di Dealer
  router.post("/world/vehicle/buy", requireApiLogin, async (req, res) => {
    try {
      const { vehicleId } = req.body || {};
      const requestKey = strictKeyOf(req);
      const vehicle = getVehicleInfo(vehicleId);
      if (!vehicle) {
        return res.status(404).json({
          success: false,
          error: "Kendaraan tidak terdaftar di dealer Adisha.",
        });
      }

      const currencyType = vehicle.currency || "SC";
      const outcome = await runPlayerMutation(req, async (player) => {
        // Aturan: Hanya boleh memiliki 1 kendaraan aktif
        if (player.vehicle) {
          const currentV = getVehicleInfo(player.vehicle);
          const resale = calculateResaleValue(player.vehicle);
          return {
            status: 400,
            body: {
              success: false,
              error: `Kamu sudah memiliki ${currentV?.name || "kendaraan"}! User hanya bisa memiliki 1 kendaraan. Jual kendaraan lamamu terlebih dahulu seharga ${resale?.resalePrice} ${resale?.currency} (70% harga beli) sebelum membeli motor baru.`,
              hasActiveVehicle: true,
              currentVehicle: currentV,
              resaleInfo: resale,
            },
          };
        }

        const currentBal = balanceOf(player, currencyType);
        if (currentBal < vehicle.price) {
          return {
            status: 400,
            body: {
              success: false,
              error: `Saldo tidak mencukupi untuk membeli ${vehicle.name}! Butuh ${vehicle.price} ${currencyType}, saldo kamu ${currentBal} ${currencyType}.`,
            },
          };
        }

        const payment = await runPaidMutation({
          player,
          currencyType,
          amount: vehicle.price,
          reason: `dashboard_vehicle_buy_${vehicle.id}`,
          requestKey,
          action: async () => {
            const updated = await cacheManager.updateUserSurvival(
              player.userId,
              { vehicle: vehicle.id },
            );
            if (!updated)
              throw new Error("Status penyimpanan kendaraan belum pasti.");
          },
        });

        if (!payment.ok) {
          return paymentFailure(
            payment,
            `Saldo tidak mencukupi untuk membeli ${vehicle.name}! Butuh ${vehicle.price} ${currencyType}, saldo kamu ${currentBal} ${currencyType}.`,
          );
        }

        const newBal = await freshBalance(player.userId, currencyType);
        return {
          status: 200,
          body: {
            success: true,
            message: `Selamat! Kamu resmi memiliki ${vehicle.name} (${vehicle.vehicleType})! Diskon stamina roam aktif dan izin akses Kawasan Tambang Raksasa kini terbuka.`,
            vehicle,
            newBalance: newBal,
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.7 Penjualan Kendaraan Lama ke Dealer (Refund 70% dengan Currency yang Sama)
  router.post("/world/vehicle/sell", requireApiLogin, async (req, res) => {
    try {
      const outcome = await runPlayerMutation(req, async (player) => {
        if (!player.vehicle) {
          return {
            status: 400,
            body: {
              success: false,
              error: "Kamu tidak memiliki kendaraan untuk dijual.",
            },
          };
        }

        const resale = calculateResaleValue(player.vehicle);
        if (!resale) {
          return {
            status: 400,
            body: {
              success: false,
              error: "Data kendaraan tidak dapat diverifikasi.",
            },
          };
        }

        const currencyType = resale.currency;
        const reference = randomUUID();
        logger.info(
          `[VehicleSale] Penjualan dimulai ref=${reference} user=${player.userId} amount=${resale.resalePrice} currency=${currencyType}`,
        );
        try {
          const removed = await cacheManager.updateUserSurvival(player.userId, {
            vehicle: null,
          });
          if (!removed)
            throw new Error("Status pelepasan kendaraan belum pasti.");
          const credited = await refundCurrency(
            player.userId,
            currencyType,
            resale.resalePrice,
          );
          if (!credited)
            throw new Error("Status kredit penjualan belum pasti.");
        } catch (error) {
          logger.error(
            `[VehicleSale] Rekonsiliasi diperlukan ref=${reference} user=${player.userId} amount=${resale.resalePrice} currency=${currencyType}:`,
            error instanceof Error ? error.message : String(error),
          );
          return {
            status: 409,
            body: {
              success: false,
              code: "TRANSACTION_UNCONFIRMED",
              reference,
              error: `Status penjualan dan saldo belum dapat dipastikan. Jangan ulangi transaksi dan hubungi pengelola. Referensi: ${reference}`,
            },
          };
        }

        const newBal = await freshBalance(player.userId, currencyType);
        return {
          status: 200,
          body: {
            success: true,
            message: `Berhasil menjual ${resale.vehicleName} ke dealer! Kamu menerima refund sebesar ${resale.resalePrice} ${resale.currency} (70% dari harga asli). Sekarang kamu dapat membeli kendaraan baru.`,
            resale,
            newBalance: newBal,
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  registerAdishaNpcRoutes(router, {
    cacheManager,
    requireApiLogin,
    runPlayerMutation,
    runPaidMutation,
    paymentFailure,
    balanceOf,
    freshBalance,
    strictKeyOf,
  });

  return router;
};
