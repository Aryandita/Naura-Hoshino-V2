"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const supabaseManager = require("./supabaseManager");

test("SupabaseManager - Instance & Functions", () => {
  assert.ok(supabaseManager, "supabaseManager harus terdefinisi");
  assert.equal(typeof supabaseManager.initSupabase, "function");
  assert.equal(typeof supabaseManager.getSupabaseClient, "function");
  assert.equal(typeof supabaseManager.isSupabaseAvailable, "function");
});

test("SupabaseManager aktif hanya jika URL dan key dikonfigurasi", () => {
  const script = `
    const assert = require('node:assert/strict');
    const manager = require(require('node:path').join(process.cwd(), 'src/managers/supabaseManager'));
    const client = manager.getSupabaseClient();
    const expected = process.env.NAURA_TEST_EXPECT_CLIENT === 'yes';
    assert.equal(manager.isSupabaseAvailable(), expected);
    if (expected) { assert.equal(typeof client.from, 'function'); assert.ok(client.auth); }
    else assert.equal(client, null);
  `;
  const baseEnv = {
    ...process.env,
    SUPABASE_URL: "",
    SUPABASE_KEY: "",
    SUPABASE_ANON_KEY: "",
    SUPABASE_PUBLISHABLE_KEY: "",
  };
  for (const configured of [false, true]) {
    const env = {
      ...baseEnv,
      NAURA_TEST_EXPECT_CLIENT: configured ? "yes" : "no",
    };
    if (configured) {
      env.SUPABASE_URL = "https://example.supabase.co";
      env.SUPABASE_KEY = "test-publishable-key";
    }
    const result = spawnSync(process.execPath, ["-e", script], {
      cwd: path.resolve(__dirname, "../.."),
      env,
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  }
});
