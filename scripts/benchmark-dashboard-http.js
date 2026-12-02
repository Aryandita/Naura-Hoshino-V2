"use strict";

// Benchmark lokal read-only; Fastify dipasang di direktori terpisah.
const http = require("node:http");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const express = require("express");
const telemetry = require("../dashboard/routes/api/telemetry");

async function main() {
  const prefix = process.env.NAURA_FASTIFY_PREFIX;
  if (!prefix || !path.isAbsolute(prefix))
    throw new Error(
      "NAURA_FASTIFY_PREFIX harus menunjuk direktori instalasi Fastify terisolasi",
    );
  const fastify = require(path.join(prefix, "node_modules", "fastify"));
  const fastifyExpress = require(
    path.join(prefix, "node_modules", "@fastify", "express"),
  );
  const client = {
    uptime: 0,
    isReady: () => false,
    guilds: { cache: { size: 0 } },
    ws: { ping: 0 },
  };
  const router = telemetry.createRouter(client);
  const health = router.stack.find((layer) => layer.route?.path === "/health")
    .route.stack[0].handle;
  const app = express();
  app.use("/api", router);
  const expressServer = http.createServer(app);
  const compat = fastify({ logger: false });
  await compat.register(fastifyExpress);
  compat.use("/api", router);
  const native = fastify({ logger: false });
  native.get("/api/health", async (request, reply) => {
    let status = 200;
    let body;
    await health(request.raw, {
      status(code) {
        status = code;
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    });
    return reply.code(status).send(body);
  });
  try {
    await new Promise((resolve, reject) => {
      expressServer.once("error", reject);
      expressServer.listen(0, "127.0.0.1", resolve);
    });
    await compat.listen({ port: 0, host: "127.0.0.1" });
    await native.listen({ port: 0, host: "127.0.0.1" });
    const variants = [
      [
        "Express",
        `http://127.0.0.1:${expressServer.address().port}/api/health`,
      ],
      [
        "Fastify + Express adapter",
        `http://127.0.0.1:${compat.server.address().port}/api/health`,
      ],
      [
        "Fastify + existing handler shim",
        `http://127.0.0.1:${native.server.address().port}/api/health`,
      ],
    ];
    for (const [name, url] of variants) {
      const check = await fetch(url);
      const body = await check.json();
      if (!check.ok || body.status !== "ok" || !body.bot || !body.services)
        throw new Error(`Respons health ${name} tidak sesuai`);
      for (let i = 0; i < 30; i++) await (await fetch(url)).arrayBuffer();
      const latencies = [];
      const started = performance.now();
      await Promise.all(
        Array.from({ length: 10 }, async () => {
          for (let i = 0; i < 50; i++) {
            const begin = performance.now();
            const response = await fetch(url);
            if (!response.ok)
              throw new Error(`${name}: HTTP ${response.status}`);
            await response.arrayBuffer();
            latencies.push(performance.now() - begin);
          }
        }),
      );
      const elapsed = performance.now() - started;
      latencies.sort((a, b) => a - b);
      console.log(
        `${name}: ${latencies.length} request, ${((latencies.length * 1000) / elapsed).toFixed(0)} req/s, p50 ${latencies[249].toFixed(2)} ms, p95 ${latencies[474].toFixed(2)} ms`,
      );
    }
  } finally {
    await Promise.allSettled([
      new Promise((resolve) => expressServer.close(resolve)),
      compat.close(),
      native.close(),
    ]);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
