"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  parseAttributesObject,
  extractConsumableEffects,
  hasConsumableVitalEffects,
} = require("./itemEffects");
const { resolveItemEmoji, ITEM_VISUAL_MAP } = require("./itemEmojiResolver");
const {
  resolveNpcPortraitSpec,
  createFreshPortraitAttachment,
  formatItemStatSummary,
  paginateCatalog,
  resolveTypedSelection,
  formatCatalogPageBody,
  formatConsumeCatalogBody,
  buildQuantityRow,
  buildPurchaseConfirmPayload,
  buildConsumeConfirmPayload,
} = require("./shopCatalogView");
const { SHOPS } = require("../data/shopkeepers");
const { COUPON_SHOP } = require("./shopCoupon");
const npcs = require("../data/npcs");
const extraItems = require("../data/items_extra");
const { CATALOG_BY_ID } = require("../data/items_catalog");
const shopStock = require("../data/shopStock");
const marketStock = require("./marketStock");

describe("Survival Consumables, DB Attributes & Shop Overhaul", () => {
  it("mem-parsing atribut DB terserialisasi ganda tanpa mengosongkan efek vital", () => {
    const doubleEncoded = JSON.stringify(
      JSON.stringify({
        tier: 1,
        emoji: "🍎",
        effects: { hunger: 15, stamina: 5 },
      }),
    );
    const parsed = parseAttributesObject(doubleEncoded);
    assert.equal(parsed.tier, 1);
    assert.deepEqual(parsed.effects, { hunger: 15, stamina: 5 });

    // Item dengan campuran format Restore dan effects harus terbaca penuh
    const wildHoney = CATALOG_BY_ID.get("wild_honeycomb");
    const swallowNest = CATALOG_BY_ID.get("swallow_nest");
    assert.deepEqual(extractConsumableEffects(wildHoney), {
      hp: 10,
      hunger: 35,
      thirst: 0,
      stamina: 20,
    });
    assert.deepEqual(extractConsumableEffects(swallowNest), {
      hp: 100,
      hunger: 30,
      thirst: 30,
      stamina: 100,
    });

    // Item hasil tangkapan/ekstra yang sebelumnya bernilai 0 kini punya efek vital jelas
    const checkIds = [
      "ketupat",
      "daging_beruang_salju",
      "teh_hangat_kayu_manis_khulkhas",
      "salep_anti_radang_dingin",
      "resep_sup_hangat_khulkhas",
      "madu_lebah_raksasa",
      "eliksir_embun_rimba",
      "resep_teh_akar_rimba",
      "ikan_naga_abyssal",
      "ikan_bakar_rempah_mbok_darmi",
    ];
    for (const id of checkIds) {
      const it = extraItems.find((x) => x.id === id);
      assert.ok(it, `Item ekstra ${id} harus ditemukan`);
      assert.equal(
        hasConsumableVitalEffects(it),
        true,
        `Item ${id} harus memiliki efek vital non-nol`,
      );
    }
  });

  it("menyelesaikan potret asli NPC untuk semua 7 toko wilayah + kios Gaston (zero player avatar fallback)", () => {
    const shopkeeperPortraitFiles = [];
    for (const shop of [...Object.values(SHOPS), COUPON_SHOP]) {
      const npc = npcs[shop.npcId];
      assert.ok(
        npc,
        `NPC ${shop.npcId} untuk toko ${shop.key} wajib terdaftar di npcs.js`,
      );
      const spec = resolveNpcPortraitSpec(npc);
      assert.ok(
        spec.filePath && fs.existsSync(spec.filePath),
        `File potret untuk ${shop.npcId} (${spec.filePath}) wajib ada di disk`,
      );
      const art = createFreshPortraitAttachment(npc);
      assert.equal(art.files.length, 1);
      assert.match(art.iconURL, /^attachment:\/\/shopkeeper\./);
      shopkeeperPortraitFiles.push({
        shop: shop.key,
        npcId: shop.npcId,
        file: path.basename(spec.filePath),
      });
    }
    const draken = shopkeeperPortraitFiles.find(
      (x) => x.shop === "kampus_draken",
    );
    assert.equal(draken.file, "koperasi_draken.png");
  });

  it("memetakan seluruh item toko & pasar ke emoji objek non-generik (tidak jatuh ke kotak polos)", () => {
    const ids = new Set();
    for (const region of Object.values(shopStock.REGIONAL_STOCK || {})) {
      for (const list of Object.values(region)) {
        if (Array.isArray(list)) {
          list.forEach((e) => ids.add(typeof e === "string" ? e : e.id));
        }
      }
    }
    shopStock.PROPERTIES.forEach((p) => ids.add(p.id));
    marketStock.ALLOWED_IDS.forEach((id) => ids.add(id));

    for (const id of ids) {
      const item =
        shopStock.findItem(id) ||
        shopStock.propertyById(id) ||
        marketStock.findItem(id);
      const emoji = resolveItemEmoji(item || id);
      assert.ok(
        emoji && emoji !== "📦",
        `Item ${id} masih fallback ke kotak generik`,
      );
    }

    // Pastikan tidak ada key baru memakai naura_* ekspresi wajah pada pemetaan item
    for (const [id, spec] of Object.entries(ITEM_VISUAL_MAP)) {
      assert.ok(
        !String(spec.custom).startsWith("naura_happy") &&
          !String(spec.custom).startsWith("naura_eat") &&
          !String(spec.custom).startsWith("naura_cry"),
        `Pemetaan item ${id} tidak boleh memakai emoji wajah Naura`,
      );
    }
  });

  it("paginasi katalog toko menampilkan deskripsi lengkap tanpa pemotongan dan mendukung beli lewat ketik angka + konfirmasi", () => {
    const longDesc =
      "Hidangan khas Nusantara beraroma rempah lengkuas, daun salam, dan sambal terasi yang memulihkan lapar sekaligus menjaga stamina seharian penuh.";
    const entries = Array.from({ length: 8 }, (_, idx) => ({
      id: idx === 0 ? "nasi_bungkus" : `item_${idx + 1}`,
      name: `Barang Uji ${idx + 1}`,
      description: longDesc,
      price: (idx + 1) * 25,
      category: "consumable",
      effects: { hunger: 45, stamina: 15 },
    }));

    const page1 = paginateCatalog(entries, 0, 6);
    const page2 = paginateCatalog(entries, 1, 6);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.items.length, 6);
    assert.equal(page2.items.length, 2);

    const body = formatCatalogPageBody({
      pageItems: page1.items,
      currencyShort: "SC",
      getPrice: (it) => it.price,
      page: page1.page,
      totalPages: page1.totalPages,
    });
    assert.ok(
      body.includes(longDesc),
      "Deskripsi lengkap tidak boleh terpotong",
    );
    assert.ok(body.includes("+45 Lapar"), "Ringkasan statistik wajib tampil");
    assert.ok(body.includes("[1]") && body.includes("[6]"));

    const invalid = resolveTypedSelection("7", page1.items);
    assert.equal(invalid.ok, false);
    const picked = resolveTypedSelection("2", page1.items);
    assert.equal(picked.ok, true);
    assert.equal(picked.item.id, "item_2");

    const statSummary = formatItemStatSummary(entries[0]);
    assert.match(statSummary, /\+45 Lapar/);

    const confirmPayload = buildPurchaseConfirmPayload({
      accentColorHex: "#10B981",
      npc: npcs.pak_damar,
      authorLabel: "Pak Damar - Pedagang Pasar Adisha",
      shopName: "Warung Kelontong Desa Adisha",
      item: entries[0],
      price: 25,
      currency: { name: "Sukamaju Koin", short: "SC" },
      balance: 200,
      confirmCustomId: "shop_confirm_buy",
      backCustomId: "shop_confirm_back",
      closeCustomId: "shop_close",
    });
    assert.equal(confirmPayload.files.length, 1);
    const serialized = JSON.stringify(confirmPayload.components);
    assert.ok(serialized.includes("Konfirmasi Beli"));
    assert.ok(serialized.includes("Sisa Saldo Setelah Beli"));
    assert.ok(serialized.includes(longDesc));
    assert.ok(serialized.includes("attachment://shopkeeper."));
  });

  it("mendukung input angka+jumlah (2 5 / 2x5), preset baris jumlah, dan konfirmasi massal shop & consume", () => {
    const entries = [
      {
        id: "nasi_bungkus",
        name: "Nasi Bungkus",
        description: "Makanan desa.",
        price: 18,
        count: 7,
        category: "consumable",
        effects: { hunger: 40, stamina: 10 },
      },
      {
        id: "roasted_meat",
        name: "Daging Bakar",
        description: "Makanan mantap.",
        price: 35,
        count: 5,
        category: "consumable",
        effects: { hunger: 45, stamina: 15 },
      },
    ];

    assert.deepEqual(resolveTypedSelection("2 5", entries), {
      ok: true,
      index: 2,
      item: entries[1],
      quantity: 5,
    });
    assert.deepEqual(resolveTypedSelection("2x3", entries), {
      ok: true,
      index: 2,
      item: entries[1],
      quantity: 3,
    });
    assert.equal(resolveTypedSelection("2", entries).quantity, 1);

    const shopQtyRow = buildQuantityRow({
      prefix: "shop",
      currentQty: 5,
      presets: [1, 5, 10],
      maxQty: 99,
    });
    assert.equal(shopQtyRow.components.length, 4);

    const bulkConfirm = buildPurchaseConfirmPayload({
      accentColorHex: "#10B981",
      npc: npcs.pak_damar,
      authorLabel: "Pak Damar",
      shopName: "Warung Desa",
      item: entries[0],
      price: 18,
      quantity: 5,
      qtyRow: shopQtyRow,
      currency: { name: "Sukamaju Koin", short: "SC" },
      balance: 500,
      confirmCustomId: "shop_confirm_buy",
      backCustomId: "shop_confirm_back",
      closeCustomId: "shop_close",
    });
    const bulkJson = JSON.stringify(bulkConfirm.components);
    assert.ok(bulkJson.includes("5x"));
    assert.ok(bulkJson.includes("90 Sukamaju Koin"));
    assert.ok(bulkJson.includes("Atur Jumlah"));

    const consumeBody = formatConsumeCatalogBody({
      pageItems: entries,
      page: 0,
      totalPages: 1,
    });
    assert.ok(
      consumeBody.includes("x7") && consumeBody.includes("Nasi Bungkus"),
    );

    const consumeQtyRow = buildQuantityRow({
      prefix: "consume",
      currentQty: 3,
      presets: [1, 3],
      maxQty: 7,
      allowAll: true,
    });
    const consumeConfirm = buildConsumeConfirmPayload({
      accentColorHex: "#22C55E",
      iconURL: "https://cdn.discordapp.com/embed/avatars/0.png",
      item: entries[0],
      ownedCount: 7,
      quantity: 3,
      unitEffects: { hunger: 40, thirst: 0, stamina: 15, hp: 0 },
      qtyRow: consumeQtyRow,
      confirmCustomId: "consume_confirm_use",
      backCustomId: "consume_confirm_back",
      closeCustomId: "consume_close",
    });
    const consumeJson = JSON.stringify(consumeConfirm.components);
    assert.ok(consumeJson.includes("Konfirmasi Pakai (3x)"));
    assert.ok(consumeJson.includes("+120"));
    assert.ok(consumeJson.includes("Semua (x7)"));
  });
});
