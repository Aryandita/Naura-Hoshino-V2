"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const EventEmitter = require("node:events");
const {
  startCloudflareTunnel,
  stopCloudflareTunnel,
  resolveCloudflaredDownloadUrl,
  sanitizeTunnelLog,
} = require("../src/services/cloudflareTunnelService");
const palette = require("../src/config/ui/palette");

describe("Cloudflare Tunnel Service & naurahoshino.cv Branding", () => {
  it("mengembalikan disabled saat CLOUDFLARE_TUNNEL_TOKEN kosong", async () => {
    const res = await startCloudflareTunnel({
      token: "",
      allowInTest: true,
    });
    assert.deepEqual(res, { started: false, reason: "disabled" });
  });

  it("meneruskan token lewat env.TUNNEL_TOKEN tanpa membocorkannya ke argumen CLI maupun log", async () => {
    let spawned = null;
    const fakeChild = new EventEmitter();
    fakeChild.killed = false;
    fakeChild.kill = () => {
      fakeChild.killed = true;
    };

    const res = await startCloudflareTunnel({
      token: "dummy-tunnel-token-secret",
      allowInTest: true,
      binaryPath: "cloudflared",
      disableReconnect: true,
      spawnImpl: (bin, args, options) => {
        spawned = { bin, args, options };
        return fakeChild;
      },
    });

    assert.equal(res.started, true);
    assert.equal(spawned.bin, "cloudflared");
    assert.deepEqual(spawned.args, ["tunnel", "--no-autoupdate", "run"]);
    assert.equal(
      spawned.args.join(" ").includes("dummy-tunnel-token-secret"),
      false,
    );
    assert.equal(spawned.options.env.TUNNEL_TOKEN, "dummy-tunnel-token-secret");
    assert.equal(
      sanitizeTunnelLog(
        "Connecting using dummy-tunnel-token-secret now",
        "dummy-tunnel-token-secret",
      ),
      "Connecting using [REDACTED_TUNNEL_TOKEN] now",
    );

    const stopped = stopCloudflareTunnel();
    assert.equal(stopped, true);
    assert.equal(fakeChild.killed, true);
  });

  it("resolveCloudflaredDownloadUrl mendukung linux x64 & arm64", () => {
    assert.match(
      resolveCloudflaredDownloadUrl("linux", "x64"),
      /cloudflared-linux-amd64$/,
    );
    assert.match(
      resolveCloudflaredDownloadUrl("linux", "arm64"),
      /cloudflared-linux-arm64$/,
    );
    assert.equal(resolveCloudflaredDownloadUrl("win32", "x64"), null);
  });

  it("palette.js mengarah ke domain resmi https://naurahoshino.cv", () => {
    assert.equal(palette.links.dashboards, "https://naurahoshino.cv");
    assert.equal(
      palette.links.support_server,
      "https://support.naurahoshino.cv",
    );
    assert.equal(palette.links.email, "support@naurahoshino.cv");
  });
});
