"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  testOpenRouter,
  countActiveOpenRouterCooldowns,
} = require("../scripts/test-services");
const { checkAiProviders } = require("../dashboard/routes/api");
const { TASK_TYPES } = require("../src/ai/aiEnsembleRouter");

const ROOT_DIR = path.resolve(__dirname, "..");

describe("Wave 5 Live Service Probes & Self-Hosted Dashboard Assets", () => {
  describe("scripts/test-services.js - testOpenRouter()", () => {
    it("skips cleanly when OPENROUTER_API_KEY is not configured", async () => {
      const fakeRouter = {
        openRouterModelCooldowns: new Map([
          ["expired/model:free", Date.now() - 5000],
        ]),
        async _callOpenRouter() {
          throw new Error("should not be called when key is missing");
        },
      };

      const res = await testOpenRouter({
        env: { OPENROUTER_API_KEY: "" },
        aiEnsembleRouter: fakeRouter,
      });

      assert.equal(res.ok, false);
      assert.equal(res.skipped, true);
      assert.equal(res.activeCooldowns, 0);
      assert.match(res.reason, /OPENROUTER_API_KEY/);
    });

    it("probes OpenRouter with FAST_RESPONSE and reports model, latency, and active cooldowns", async () => {
      let capturedArgs = null;
      const fakeKey = "sk-or-v1-secret-test-token-123456";
      const fakeRouter = {
        openRouterModelCooldowns: new Map([
          ["retired/model:free", Date.now() + 60000],
          ["expired/model:free", Date.now() - 1000],
        ]),
        async _callOpenRouter(args) {
          capturedArgs = args;
          return {
            text: "SIAP",
            provider: "openrouter",
            model: "google/gemma-4-26b-a4b-it:free",
          };
        },
      };

      const res = await testOpenRouter({
        env: { OPENROUTER_API_KEY: fakeKey },
        aiEnsembleRouter: fakeRouter,
        timeoutMs: 8000,
      });

      assert.equal(res.ok, true);
      assert.equal(res.provider, "openrouter");
      assert.equal(res.model, "google/gemma-4-26b-a4b-it:free");
      assert.equal(res.activeCooldowns, 1);
      assert.equal(typeof res.latency, "number");
      assert.equal(capturedArgs.taskType, TASK_TYPES.FAST_RESPONSE);
      assert.equal(capturedArgs.config.providerTimeoutMs, 8000);
      assert.equal(countActiveOpenRouterCooldowns(fakeRouter), 1);

      const serialized = JSON.stringify(res);
      assert.equal(serialized.includes(fakeKey), false);
    });

    it("redacts API keys if upstream error message leaks them", async () => {
      const fakeKey = "sk-or-v1-secret-leak-987654";
      const fakeRouter = {
        openRouterModelCooldowns: new Map(),
        async _callOpenRouter() {
          throw new Error(`Request failed for Bearer ${fakeKey}`);
        },
      };

      const res = await testOpenRouter({
        env: { OPENROUTER_API_KEY: fakeKey },
        aiEnsembleRouter: fakeRouter,
      });

      assert.equal(res.ok, false);
      assert.equal(res.skipped, undefined);
      assert.equal(res.error.includes(fakeKey), false);
      assert.match(res.error, /\[REDACTED/);
    });
  });

  describe("dashboard/routes/api.js - checkAiProviders() OpenRouter status", () => {
    it("reports unconfigured OpenRouter without failing healthy primary providers", async () => {
      const result = await checkAiProviders({
        env: {
          GEMINI_API: "fake-gemini-key",
          GROQ_API_KEY: "fake-groq-key",
          OPENROUTER_API_KEY: "",
          OLLAMA_ENABLED: false,
        },
        fetch: async () => ({ ok: true, status: 200 }),
        aiEnsembleRouter: {
          openRouterModelCooldowns: new Map(),
          getTelemetry: () => ({
            providers: { openrouter: { state: "CLOSED" } },
          }),
        },
      });

      assert.equal(result.status, "healthy");
      const orEntry = result.providers.find((p) => p.name === "openrouter");
      assert.ok(orEntry);
      assert.equal(orEntry.configured, false);
      assert.equal(orEntry.status, "unconfigured");
      assert.equal(orEntry.circuitBreakerState, "CLOSED");
      assert.equal(orEntry.cooldownModelCount, 0);
    });

    it("reports configured OpenRouter breaker state and cooldown count without leaking secrets", async () => {
      const secretOr = "sk-or-v1-do-not-expose-this-key";
      const secretGemini = "AIzaSyFakeSecretGeminiKeyValue123456";
      const secretGroq = "gsk_fake_groq_secret_key_value_123456";

      const result = await checkAiProviders({
        env: {
          GEMINI_API: secretGemini,
          GROQ_API_KEY: secretGroq,
          OPENROUTER_API_KEY: secretOr,
          OLLAMA_ENABLED: false,
        },
        fetch: async () => ({ ok: true, status: 200 }),
        aiEnsembleRouter: {
          openRouterModelCooldowns: new Map([
            ["model/a:free", Date.now() + 30000],
            ["model/b:free", Date.now() + 60000],
            ["model/expired:free", Date.now() - 500],
          ]),
          getTelemetry: () => ({
            providers: { openrouter: { state: "OPEN" } },
          }),
        },
      });

      assert.equal(result.status, "degraded");
      const orEntry = result.providers.find((p) => p.name === "openrouter");
      assert.ok(orEntry);
      assert.equal(orEntry.configured, true);
      assert.equal(orEntry.status, "degraded");
      assert.equal(orEntry.circuitBreakerState, "OPEN");
      assert.equal(orEntry.cooldownModelCount, 2);

      const serialized = JSON.stringify(result);
      assert.equal(serialized.includes(secretOr), false);
      assert.equal(serialized.includes(secretGemini), false);
      assert.equal(serialized.includes(secretGroq), false);
    });
  });

  describe("Dashboard HTML Font Awesome self-hosting & CSP", () => {
    it("removes cdnjs Font Awesome links from all dashboard/src/pages/*.html and uses existing local vendor bundle", () => {
      const pagesDir = path.join(ROOT_DIR, "dashboard", "src", "pages");
      const htmlFiles = fs
        .readdirSync(pagesDir)
        .filter((file) => file.endsWith(".html"));

      assert.ok(htmlFiles.length >= 30);

      let vendorLinkCount = 0;
      for (const file of htmlFiles) {
        const content = fs.readFileSync(path.join(pagesDir, file), "utf8");
        assert.equal(
          content.includes("cdnjs.cloudflare.com"),
          false,
          `${file} still references cdnjs.cloudflare.com`,
        );
        if (content.includes("/vendor/fontawesome.min.css")) {
          vendorLinkCount += 1;
        }
      }

      assert.equal(vendorLinkCount, 32);

      const vendorCss = path.join(
        ROOT_DIR,
        "dashboard",
        "public",
        "vendor",
        "fontawesome.min.css",
      );
      assert.equal(fs.existsSync(vendorCss), true);

      const requiredWebfonts = [
        "fa-solid-900.woff2",
        "fa-regular-400.woff2",
        "fa-brands-400.woff2",
      ];
      for (const fontFile of requiredWebfonts) {
        const fontPath = path.join(
          ROOT_DIR,
          "dashboard",
          "public",
          "webfonts",
          fontFile,
        );
        assert.equal(fs.existsSync(fontPath), true, `Missing ${fontFile}`);
      }
    });

    it("removes cdnjs.cloudflare.com from dashboard/server.js CSP while keeping self", () => {
      const serverSource = fs.readFileSync(
        path.join(ROOT_DIR, "dashboard", "server.js"),
        "utf8",
      );
      assert.equal(serverSource.includes("cdnjs.cloudflare.com"), false);
      assert.match(serverSource, /styleSrc:\s*\[[\s\S]*?"'self'"/);
      assert.match(serverSource, /fontSrc:\s*\[[\s\S]*?"'self'"/);
    });
  });
});
