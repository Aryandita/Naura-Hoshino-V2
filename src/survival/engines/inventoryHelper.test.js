"use strict";

const test = require("node:test");
const assert = require("node:assert");

const {
  safeParseInventory,
  addOrStackItem,
  countStack,
  takeStack,
} = require("./inventoryHelper");

test("safeParseInventory memulihkan array dari string JSON", () => {
  assert.deepStrictEqual(safeParseInventory('[{"id":"wood"}]'), [
    { id: "wood" },
  ]);
  assert.deepStrictEqual(safeParseInventory("bukan json"), []);
  assert.deepStrictEqual(safeParseInventory(null), []);
  assert.deepStrictEqual(safeParseInventory({ id: "wood" }), []);
});

test("countStack menjumlahkan amount, bukan jumlah entri", () => {
  const inv = [
    { id: "pass", amount: 3 },
    { id: "wood" },
    { id: "pass", amount: 2 },
  ];
  assert.strictEqual(countStack(inv, "pass"), 5);
  // Entri tanpa amount dihitung satu, sesuai perilaku addOrStackItem.
  assert.strictEqual(countStack(inv, "wood"), 1);
  assert.strictEqual(countStack(inv, "tidak_ada"), 0);
});

test("takeStack mengurangi tumpukan dan menghapus entri yang habis", () => {
  const inv = [
    { id: "pass", amount: 2 },
    { id: "wood", amount: 1 },
  ];
  const afterOne = takeStack(inv, "pass", 1);
  assert.deepStrictEqual(afterOne, [
    { id: "pass", amount: 1 },
    { id: "wood", amount: 1 },
  ]);

  const afterAll = takeStack(inv, "pass", 2);
  assert.deepStrictEqual(afterAll, [{ id: "wood", amount: 1 }]);

  // Inventory asli tidak boleh berubah; mutator harus bekerja pada salinan.
  assert.deepStrictEqual(inv, [
    { id: "pass", amount: 2 },
    { id: "wood", amount: 1 },
  ]);
});

test("takeStack mengembalikan null bila jumlahnya tidak cukup", () => {
  const inv = [{ id: "pass", amount: 1 }];
  assert.strictEqual(takeStack(inv, "pass", 2), null);
  assert.strictEqual(takeStack(inv, "tidak_ada", 1), null);
});

test("takeStack bisa mengambil dari beberapa tumpukan sekaligus", () => {
  const inv = [
    { id: "pass", amount: 1 },
    { id: "pass", amount: 4 },
  ];
  assert.deepStrictEqual(takeStack(inv, "pass", 3), [
    { id: "pass", amount: 2 },
  ]);
});

test("addOrStackItem menumpuk item yang sudah ada", () => {
  const inv = addOrStackItem([{ id: "wood", amount: 1 }], {
    id: "wood",
    name: "Kayu",
    amount: 2,
  });
  assert.strictEqual(countStack(inv, "wood"), 3);
  assert.strictEqual(inv.length, 1);

  const added = addOrStackItem([], { id: "stone", name: "Batu", amount: 1 });
  assert.strictEqual(added.length, 1);
});

// DO_NOT_DUPLICATE_WAVE_1D_TESTS
test("parseInventoryStrict membedakan kosong sah dan JSON korup", () => {
  const { parseInventoryStrict } = require("./inventoryHelper");
  assert.deepStrictEqual(parseInventoryStrict(null), {
    ok: true,
    inventory: [],
  });
  assert.deepStrictEqual(parseInventoryStrict(""), {
    ok: true,
    inventory: [],
  });
  assert.deepStrictEqual(parseInventoryStrict('[{"id":"wood"}]'), {
    ok: true,
    inventory: [{ id: "wood" }],
  });
  assert.deepStrictEqual(parseInventoryStrict("bukan json"), {
    ok: false,
    reason: "corrupt_json",
  });
  assert.deepStrictEqual(parseInventoryStrict('{"id":"wood"}'), {
    ok: false,
    reason: "corrupt_json",
  });
});

test("addItemsAtomic dan takeItemsAtomic gagal corrupt_json tanpa menulis", async (t) => {
  const cacheManager = require("../../managers/cacheManager");
  const { addItemsAtomic, takeItemsAtomic } = require("./inventoryHelper");
  let storedRaw = "bukan json";
  let writes = 0;
  t.mock.method(
    cacheManager,
    "mutateUserProfileJson",
    async (userId, field, mutator) => {
      try {
        const next = await mutator(storedRaw);
        if (next === null || next === undefined)
          return { ok: false, reason: "aborted" };
        storedRaw = next;
        writes += 1;
        return { ok: true, value: next };
      } catch (error) {
        if (error && error.corruptJson === true)
          return { ok: false, reason: "corrupt_json" };
        return { ok: false, reason: "error" };
      }
    },
  );
  const addRes = await addItemsAtomic("user-corrupt", {
    id: "wood",
    name: "Kayu",
    amount: 1,
  });
  assert.equal(addRes.ok, false);
  assert.equal(addRes.reason, "corrupt_json");
  assert.equal(writes, 0, "tidak boleh ada penulisan saat korup");
  assert.equal(storedRaw, "bukan json");
  const takeRes = await takeItemsAtomic("user-corrupt", {
    id: "wood",
    amount: 1,
  });
  assert.equal(takeRes.ok, false);
  assert.equal(takeRes.reason, "corrupt_json");
  assert.equal(writes, 0);
  assert.equal(storedRaw, "bukan json");

  storedRaw = '[{"id":"wood","amount":2}]';
  const okAdd = await addItemsAtomic("user-corrupt", {
    id: "stone",
    name: "Batu",
    amount: 1,
  });
  assert.equal(okAdd.ok, true, "JSON valid tetap bekerja");
  assert.equal(writes, 1);
  const okTake = await takeItemsAtomic("user-corrupt", {
    id: "wood",
    amount: 1,
  });
  assert.equal(okTake.ok, true);
  assert.equal(writes, 2);
});

test("cloneJson tidak mengembalikan referensi asli saat kedua jalur gagal", () => {
  const cacheManager = require("../../managers/cacheManager");
  // Fungsi membuat structuredClone gagal; toJSON yang melempar membuat
  // jalur JSON cadangan ikut gagal. cloneJson harus gagal aman.
  const unclonable = { fn: () => {} };
  Object.defineProperty(unclonable, "toJSON", {
    value: () => {
      throw new Error("boom-json");
    },
  });
  assert.throws(
    () => cacheManager.cloneJson(unclonable),
    /cloneJson/,
    "nilai yang tidak bisa disalin harus gagal aman, bukan referensi asli",
  );
  assert.throws(() => cacheManager.cloneJson(unclonable), /Gagal menyalin/);
  const plain = [{ id: "wood", amount: 1 }];
  const copy = cacheManager.cloneJson(plain);
  assert.notStrictEqual(copy, plain);
  assert.deepStrictEqual(copy, plain);
  copy[0].amount = 99;
  assert.equal(plain[0].amount, 1, "mutasi salinan tidak menyentuh asli");
});
