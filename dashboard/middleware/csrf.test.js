"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const {
  csrfProtection,
  hasSessionCookie,
  isSameHostOrigin,
  isVerifiedWebhookPath,
} = require("./csrf");

const COOKIE = "naura.sid=test-session";

function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function invoke(req) {
  const res = mockRes();
  let nextCalled = false;
  csrfProtection(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

test("CSRF: Origin asing ditolak untuk mutasi bercookie", () => {
  const { res, nextCalled } = invoke({
    method: "POST",
    path: "/api/me/language",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "https://evil.example.com",
    },
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "CSRF_REJECTED");
});

test("CSRF: Origin same-host lolos", () => {
  const req = {
    method: "POST",
    path: "/api/me/language",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "https://naura.example.com",
    },
  };
  const { res, nextCalled } = invoke(req);
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
  assert.equal(isSameHostOrigin(req), true);
});

test("CSRF: tanpa Origin, Sec-Fetch-Site same-origin lolos", () => {
  const { nextCalled } = invoke({
    method: "POST",
    path: "/api/me/language",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      "sec-fetch-site": "same-origin",
    },
  });
  assert.equal(nextCalled, true);
});

test("CSRF: tanpa Origin dan tanpa Fetch Metadata ditolak untuk request bercookie", () => {
  const { res, nextCalled } = invoke({
    method: "POST",
    path: "/api/me/language",
    headers: { host: "naura.example.com", cookie: COOKIE },
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test("CSRF: Sec-Fetch-Site cross-site ditolak meskipun Origin ada", () => {
  const { nextCalled } = invoke({
    method: "POST",
    path: "/api/me/language",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "https://evil.example.com",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(nextCalled, false);
});

test("CSRF: GET bercookie tidak disentuh", () => {
  const { nextCalled } = invoke({
    method: "GET",
    path: "/api/me",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "https://evil.example.com",
    },
  });
  assert.equal(nextCalled, true);
});

test("CSRF: mutasi tanpa cookie sesi tidak terhalang (webhook publik sah)", () => {
  const req = {
    method: "POST",
    path: "/api/webhook/vote",
    headers: { host: "naura.example.com" },
  };
  const { nextCalled } = invoke(req);
  assert.equal(nextCalled, true);
  assert.equal(hasSessionCookie(req), false);
});

test("CSRF: jalur webhook terautentikasi signature tidak pernah terblokir", () => {
  for (const path of [
    "/api/webhook/vote",
    "/api/webhook/saweria",
    "/api/webhook/trakteer",
    "/saweria",
    "/trakteer",
    "/api/discord/entitlements/webhook",
  ]) {
    const req = {
      method: "POST",
      path,
      headers: {
        host: "naura.example.com",
        cookie: COOKIE,
        origin: "https://evil.example.com",
      },
    };
    assert.equal(isVerifiedWebhookPath(req), true, path);
    assert.equal(invoke(req).nextCalled, true, path);
  }
});

test("CSRF: DELETE dan PUT bercookie asing ditolak, same-origin lolos", () => {
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    const foreign = invoke({
      method,
      path: "/api/owner/vouchers/x",
      headers: {
        host: "naura.example.com",
        cookie: COOKIE,
        origin: "https://evil.example.com",
      },
    });
    assert.equal(foreign.nextCalled, false, method);
    const same = invoke({
      method,
      path: "/api/owner/vouchers/x",
      headers: {
        host: "naura.example.com",
        cookie: COOKIE,
        origin: "https://naura.example.com",
      },
    });
    assert.equal(same.nextCalled, true, method);
  }
});

test("logout: GET tidak menghancurkan sesi, POST menghancurkan", async (t) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = {
      destroyed: false,
      destroy(cb) {
        this.destroyed = true;
        cb();
      },
    };
    req.logout = (cb) => cb();
    req.user = { id: "123456789012345678" };
    req.isAuthenticated = () => true;
    next();
  });
  const { csrfProtection: csrf } = require("./csrf");
  app.use(csrf);
  app.post("/auth/logout", (req, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.clearCookie("naura.sid", { path: "/" });
        res.redirect("/");
      });
    });
  });
  app.all("/auth/logout", (req, res) => {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, code: "METHOD_NOT_ALLOWED" });
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const host = new URL(base).host;

  const getRes = await fetch(base + "/auth/logout", {
    headers: { Host: host, Cookie: COOKIE },
    redirect: "manual",
  });
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get("allow"), "POST");

  const postRes = await fetch(base + "/auth/logout", {
    method: "POST",
    headers: { Host: host, Cookie: COOKIE, Origin: base },
    redirect: "manual",
  });
  assert.equal(postRes.status, 302);
  assert.equal(postRes.headers.get("location"), "/");

  const foreignPost = await fetch(base + "/auth/logout", {
    method: "POST",
    headers: {
      Host: host,
      Cookie: COOKIE,
      Origin: "https://evil.example.com",
    },
    redirect: "manual",
  });
  assert.equal(foreignPost.status, 403);
});

test("CSRF: req.sessionID anonim tanpa cookie naura.sid dan tanpa passport.user lolos", () => {
  const req = {
    method: "POST",
    path: "/api/public/ping",
    sessionID: "ephemeral-anon-session",
    session: {},
    headers: { host: "naura.example.com" },
  };
  const { nextCalled } = invoke(req);
  assert.equal(hasSessionCookie(req), false);
  assert.equal(nextCalled, true);
});

test("CSRF: Sec-Fetch-Site cross-site ditolak meski Origin same-host", () => {
  const { res, nextCalled } = invoke({
    method: "POST",
    path: "/api/me/language",
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "https://naura.example.com",
      "sec-fetch-site": "cross-site",
    },
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test("CSRF: Origin http:// pada request https ditolak", () => {
  const req = {
    method: "POST",
    path: "/api/me/language",
    secure: true,
    headers: {
      host: "naura.example.com",
      cookie: COOKIE,
      origin: "http://naura.example.com",
      "x-forwarded-proto": "https",
    },
  };
  const { res, nextCalled } = invoke(req);
  assert.equal(isSameHostOrigin(req), false);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});
