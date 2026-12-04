"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  FRAGMENT,
  COIN,
  COUPON,
  CURRENCIES,
  currencyKindFor,
} = require("../src/survival/engines/currency");
const { resolveShop, SHOPS } = require("../src/survival/data/shopkeepers");
const shopStock = require("../src/survival/data/shopStock");
const marketStock = require("../src/survival/helpers/marketStock");
const shopPurchase = require("../src/survival/helpers/shopPurchase");
const {
  evaluateMarketAccess,
} = require("../src/domain/decisions/marketDecisions");
const {
  normalizeSurvivalLocation,
  inspectPlayerProgression,
} = require("../src/survival/helpers/playerProgression");
const survivalUI = require("../src/utils/survivalUIHelper");
const {
  PREFIX_OPTION_DEFAULTS,
} = require("../src/survival/helpers/survivalContext");
const { ADISHA_VEHICLES } = require("../src/survival/data/adishaWorldData");

describe("Survival Regional Economy, Nusantara Pricing, & Context UI", () => {
  it("melengkapi deskripsi 3 mata uang perdagangan survival (SC, PD, VB)", () => {
    for (const kind of [FRAGMENT, COIN, COUPON]) {
      assert.ok(
        typeof CURRENCIES[kind].description === "string" &&
          CURRENCIES[kind].description.length > 10,
        `${kind} wajib memiliki description yang jelas`,
      );
    }
    assert.equal(currencyKindFor("balai_desa"), FRAGMENT);
    assert.equal(currencyKindFor("kota_pratama"), COIN);
    assert.equal(currencyKindFor("kampus_draken"), COUPON);
  });

  it("mengizinkan lokasi awal onboarding mengakses pasar desa namun tetap menolak hutan", () => {
    for (const loc of [
      "desa",
      "desa_sukamaju",
      "balai_desa",
      "tambang_gua",
      "hutan_pinus",
    ]) {
      assert.equal(
        evaluateMarketAccess({ currentLocation: loc }).isAllowed,
        true,
        `${loc} harus bisa mengakses pasar desa`,
      );
    }
    assert.equal(
      evaluateMarketAccess({ currentLocation: "hutan" }).isAllowed,
      false,
    );
    assert.equal(
      evaluateMarketAccess({ currentLocation: "prison" }).isAllowed,
      false,
    );
  });

  it("memisahkan katalog tiap toko wilayah dan membatasi maksimal 25 opsi per kategori", () => {
    for (const shopKey of Object.keys(SHOPS)) {
      const shop = SHOPS[shopKey];
      assert.ok(shop, `Shop ${shopKey} harus terdefinisi`);
      const cats = {
        ...shop.categories,
        ...shopStock.extraCategories(shop.key),
      };
      for (const cat of Object.keys(cats)) {
        const list = shopStock.stockForShop(shop.key, cat);
        assert.ok(
          list.length <= 25,
          `Kategori ${shopKey}.${cat} (${list.length}) melebihi batas 25 Select Menu`,
        );
      }
    }

    // Toko Desa (SC) hanya menjual barang harian/pemula dan tidak mencampur barang Kota
    const desaTools = shopStock.stockForShop("desa", "tools").map((x) => x.id);
    assert.ok(!desaTools.includes("plasma_blade"));
    assert.ok(!desaTools.includes("titanium_pickaxe"));
    assert.equal(shopStock.priceOverrideFor("desa", "nasi_bungkus"), 18);
    assert.equal(shopStock.priceOverrideFor("desa", "coconut_water"), 12);

    // Toko Kota (PD) menjual properti & kendaraan selaras gaji kerja kota (PD)
    assert.equal(shopStock.priceOverrideFor("kota", "prop_kos"), 1500);
    assert.equal(shopStock.priceOverrideFor("kota", "veh_motor"), 4500);
    assert.equal(shopStock.priceOverrideFor("kota", "prop_rumah"), 22000);
    assert.equal(shopStock.priceOverrideFor("kota", "prop_mansion"), 95000);
    assert.equal(shopStock.priceOverrideFor("kota", "boba_tea"), 25);

    // Pasar Desa menyediakan hunian & sepeda pemula dengan harga terjangkau
    const gudang = marketStock
      .poolFor("special")
      .find((i) => i.id === "prop_gudang");
    const sepeda = marketStock
      .poolFor("tools")
      .find((i) => i.id === "veh_bicycle");
    assert.equal(gudang.finalPrice, 1500);
    assert.equal(sepeda.finalPrice, 2000);

    // Harga motor dealer tidak boleh lebih murah dari sepeda harian
    assert.ok(
      ADISHA_VEHICLES.motor_bebek_sukamaju.price > sepeda.finalPrice,
      "Motor bebek trail desa harus lebih mahal dari sepeda harian",
    );
  });

  it("menolak pembelian lintas toko via verifyChoice", () => {
    const forgedKotaItemInDesa = shopPurchase.verifyChoice({
      value: "plasma_blade|5500|n",
      isCoupon: false,
      categories: SHOPS.desa.categories,
      shopKey: "desa",
      gastonOpen: false,
      priceOf: (item) => item.price,
    });
    assert.equal(forgedKotaItemInDesa, null);

    const validDesaItem = shopPurchase.verifyChoice({
      value: "nasi_bungkus|1|n",
      isCoupon: false,
      categories: SHOPS.desa.categories,
      shopKey: "desa",
      gastonOpen: false,
      priceOf: (item) => item.price,
    });
    assert.equal(validDesaItem.price, 18);

    assert.equal(resolveShop("kampus_draken").currency, COUPON);
    assert.equal(resolveShop("desa_khulkhas").key, "desa_khulkhas");
    assert.equal(resolveShop("balai_desa").key, "desa");
  });

  it("menyesuaikan tombol aksi & status progres dengan kondisi pemain", () => {
    const pemula = {
      inGameDay: 1,
      survival_level: 1,
      currentLocation: "balai_desa",
      propertyId: "jalanan",
      vehicle: null,
      hunger: 90,
      thirst: 90,
      stamina: 90,
      hp: 100,
    };
    const progPemula = inspectPlayerProgression(pemula);
    assert.equal(progPemula.isVillage, true);
    assert.equal(progPemula.canTravelOutsideVillage, false);
    assert.equal(progPemula.stage, "pemula");
    assert.match(progPemula.nextMilestoneHint, /Pasar|market/i);

    const rowPemula = survivalUI.buildSurvivalActionRow(
      "economy",
      "123456789012345678",
      {
        exclude: ["shop"],
        survival: pemula,
      },
    );
    const idsPemula = rowPemula.components.map((c) => c.data.custom_id);
    assert.ok(
      !idsPemula.some((id) => id.includes("_work:")),
      "Pemula di desa dilarang melihat tombol Kerja Kota",
    );
    assert.ok(
      !idsPemula.some((id) => id.includes("_bank:")),
      "Pemula di desa dilarang melihat tombol Bank Sentral",
    );
    assert.ok(idsPemula.some((id) => id.includes("_market:")));
    assert.ok(idsPemula.some((id) => id.includes("_collect:")));

    // Default tanpa snapshot survival juga tidak boleh memunculkan jebakan work/bank
    const defaultRow = survivalUI.buildSurvivalActionRow(
      "economy",
      "123456789012345678",
    );
    const defaultIds = defaultRow.components.map((c) => c.data.custom_id);
    assert.ok(!defaultIds.some((id) => id.includes("_work:")));
    assert.ok(!defaultIds.some((id) => id.includes("_bank:")));

    // Warga Kota Pratama baru melihat Kerja Kota & Bank Sentral
    const wargaKota = {
      inGameDay: 8,
      survival_level: 5,
      currentLocation: "kota_pratama",
      propertyId: "kos",
      vehicle: "bicycle",
      hunger: 80,
      thirst: 80,
      stamina: 80,
      hp: 100,
    };
    const progKota = inspectPlayerProgression(wargaKota);
    assert.equal(progKota.isCity, true);
    assert.equal(progKota.canTravelOutsideVillage, true);

    const rowKota = survivalUI.buildSurvivalActionRow(
      "economy",
      "123456789012345678",
      {
        survival: wargaKota,
      },
    );
    const idsKota = rowKota.components.map((c) => c.data.custom_id);
    assert.ok(idsKota.some((id) => id.includes("_work:")));
    assert.ok(idsKota.some((id) => id.includes("_bank:")));

    // Default travel tidak memicu self-travel error, default roam membuka explore
    assert.equal(PREFIX_OPTION_DEFAULTS.travel.lokasi, null);
    assert.equal(PREFIX_OPTION_DEFAULTS.roam.aksi, "explore");
    assert.equal(normalizeSurvivalLocation("tambang_gua").shopKey, "desa");
  });
});
