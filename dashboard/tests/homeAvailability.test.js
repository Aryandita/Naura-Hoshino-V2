"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

test("dashboard utama mengikuti shell Bot Console PRD v2.5 tanpa statistik contoh", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../src/pages/index.html"),
    "utf8",
  );
  assert.doesNotMatch(
    html,
    /Koneksi Supabase & Redis stabil|Node Lavalink v4 siap|Music 24%/,
  );
  assert.match(html, /\/src\/css\/bot-console\.css/);
  assert.match(
    html,
    /<script type="module" src="\/src\/js\/pages\/index\.js"><\/script>/,
  );
  assert.match(html, /id="themeDarkLightToggle"/);
  assert.match(html, /href="\/lounge"/);
  assert.match(html, /href="\/soundboard"/);
  assert.match(html, /href="\/overview"/);
  assert.match(html, /id="archDbStatus">-</);
  assert.match(html, /id="vitalHpVal">-</);
  assert.doesNotMatch(html, /\u2014/);
});

test("telemetri beranda mempertahankan nol dan menampilkan tanda kosong untuk data hilang", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/index.js"),
    "utf8",
  );
  const transformed = esbuild.transformSync(source, {
    format: "cjs",
    loader: "js",
  }).code;

  const nodes = Object.fromEntries(
    [
      "statPing",
      "statUptime",
      "statUsers",
      "statServers",
      "statCpu",
      "vitalHpVal",
      "vitalHp",
      "vitalHydrationVal",
      "vitalHydration",
      "vitalSatiationVal",
      "vitalSatiation",
      "vitalEnergyVal",
      "vitalEnergy",
    ].map((id) => [id, { textContent: "", style: {} }]),
  );

  const module = { exports: {} };
  vm.runInNewContext(transformed, {
    module,
    exports: module.exports,
    window: {},
    require: () => ({
      iconSvg: () => "<svg></svg>",
      animateStatNumber: (el, val, formatter) => {
        if (el) {
          el.textContent =
            typeof formatter === "function" ? formatter(val) : String(val);
        }
      },
      animateProgressBar: () => {},
      initMotionEngine: () => {},
    }),
    document: {
      readyState: "loading",
      documentElement: { setAttribute() {} },
      querySelectorAll: () => [],
      addEventListener() {},
      getElementById: (id) => nodes[id] || null,
    },
    Intl,
    URL,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
  });

  const { IndexPage } = module.exports;
  const page = Object.create(IndexPage.prototype);
  page.state = { chartMode: "plugins", samples: [] };
  page.renderChart = () => {};

  page.updateTelemetry({ ping: 0, uptime: 0, users: 0, guilds: 0 });
  assert.equal(nodes.statPing.textContent, 0);
  assert.equal(nodes.statUsers.textContent, "0");
  assert.equal(nodes.statServers.textContent, "0");
  assert.equal(nodes.statUptime.textContent, "0m");

  page.updateTelemetry({});
  assert.equal(nodes.statPing.textContent, "-");
  assert.equal(nodes.statUptime.textContent, "-");
  assert.equal(nodes.statUsers.textContent, "-");
  assert.equal(nodes.statServers.textContent, "-");

  page.updateVitals({ hp: 85, hydration: 120, satiation: -5, energy: 64 });
  assert.equal(nodes.vitalHpVal.textContent, "85%");
  assert.equal(nodes.vitalHydrationVal.textContent, "100%");
  assert.equal(nodes.vitalSatiationVal.textContent, "0%");
  assert.equal(nodes.vitalEnergyVal.textContent, "64%");

  assert.doesNotThrow(() => page.connectSocket());
});

test("pencarian Beranda mengikuti akses menu dan mempertahankan guild tujuan", async () => {
  const { findDashboardPages } = await import("../src/js/homeSearch.js");
  const origin = "http://localhost:3000";
  const links = [
    makeLink("/music", "Musik & Radio", "lagu audio", "Studio"),
    makeLink("/tickets", "Tiket Saya", "bantuan", "Akun"),
    makeLink(
      "/moderation/tickets?guildId=123456789012345678",
      "Tiket Server",
      "modmail",
      "Kelola Server",
      true,
    ),
    makeLink("/admin", "Panel Owner", "admin", "Owner", true),
  ];
  function makeLink(path, textContent, search, category, hidden = false) {
    const role = { hidden };
    return {
      href: origin + path,
      textContent,
      dataset: { search },
      style: { display: "" },
      role,
      closest(selector) {
        if (selector === "[data-dashboard-role]") return role;
        return { querySelector: () => ({ textContent: category }) };
      },
    };
  }
  const find = (query) =>
    findDashboardPages(links, query, origin).map(({ href }) => href);
  assert.deepEqual(find("LáGu"), ["/music"]);
  assert.deepEqual(find("tiket"), ["/tickets"]);
  assert.deepEqual(find("admin"), []);
  assert.deepEqual(find("  "), []);
  links[2].role.hidden = false;
  assert.deepEqual(find("modmail"), [
    "/moderation/tickets?guildId=123456789012345678",
  ]);
  assert.deepEqual(find("tiket saya"), ["/tickets"]);
  links[2].style.display = "none";
  assert.deepEqual(find("modmail"), []);
});
