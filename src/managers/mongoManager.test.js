"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoManager = require("./mongoManager");
const TicketTranscript = require("../models/mongo/TicketTranscript");
const AiChatHistory = require("../models/mongo/AiChatHistory");
const CommandAuditLog = require("../models/mongo/CommandAuditLog");

test("MongoManager - Instance & Model Registration", () => {
  assert.ok(mongoManager, "MongoManager harus terdefinisi");
  assert.ok(mongoManager.models, "models object harus ada");
  assert.equal(mongoManager.models.TicketTranscript, TicketTranscript);
  assert.equal(mongoManager.models.AiChatHistory, AiChatHistory);
  assert.equal(mongoManager.models.CommandAuditLog, CommandAuditLog);
});

test("MongoManager - getStatus format", () => {
  const status = mongoManager.getStatus();
  assert.ok(status, "getStatus harus mengembalikan objek");
  assert.ok(typeof status.state === "string");
  assert.ok(typeof status.readyState === "number");
  assert.ok(Array.isArray(status.models));
  assert.ok(status.models.includes("TicketTranscript"));
  assert.ok(status.models.includes("AiChatHistory"));
  assert.ok(status.models.includes("CommandAuditLog"));
});

test("MongoManager - Safe fallback when not connected", async () => {
  // Bila offline, helper harus mengembalikan fallback tanpa melempar error
  if (!mongoManager.isReady) {
    const transcript = await mongoManager.getTicketTranscript("non-existent");
    assert.equal(transcript, null);

    const history = await mongoManager.getAiHistory("user1", "chan1");
    assert.deepEqual(history, []);

    const logs = await mongoManager.getCommandAuditLogs({});
    assert.deepEqual(logs, []);

    const clearRes = await mongoManager.clearAiHistory("user1", "chan1");
    assert.equal(clearRes, false);
  }
});

test("Mongo Models - Schema Validation", () => {
  const sampleTranscript = new TicketTranscript({
    ticketId: "ticket-123",
    channelId: "channel-123",
    guildId: "guild-123",
    userId: "user-123",
    creatorId: "user-123",
  });
  assert.equal(sampleTranscript.ticketId, "ticket-123");
  assert.equal(sampleTranscript.category, "support");

  const sampleAiHistory = new AiChatHistory({
    userId: "user-123",
    channelId: "chan-123",
    role: "user",
    content: "Halo Naura",
  });
  assert.equal(sampleAiHistory.role, "user");
  assert.equal(sampleAiHistory.content, "Halo Naura");

  const sampleAudit = new CommandAuditLog({
    commandName: "ping",
    userId: "user-123",
    status: "SUCCESS",
  });
  assert.equal(sampleAudit.commandName, "ping");
  assert.equal(sampleAudit.status, "SUCCESS");
});

test("MongoManager - isSrvDnsError mengenali kegagalan lookup SRV/TXT", () => {
  assert.equal(
    mongoManager.isSrvDnsError(
      new Error("queryTxt ETIMEOUT naura.zxq1zxb.mongodb.net"),
    ),
    true,
  );
  assert.equal(
    mongoManager.isSrvDnsError(
      new Error(
        "querySrv ECONNREFUSED _mongodb._tcp.naura.zxq1zxb.mongodb.net",
      ),
    ),
    true,
  );
  assert.equal(
    mongoManager.isSrvDnsError({
      code: "ETIMEOUT",
      message: "connect timeout naura.zxq1zxb.mongodb.net",
    }),
    true,
  );
  assert.equal(
    mongoManager.isSrvDnsError(new Error("Authentication failed.")),
    false,
  );
});

test("MongoManager - buildStandardMongoUriFromRecords menggabungkan shard, TXT, dan opsi URI asli", () => {
  const srvUri =
    "mongodb+srv://user%40naura:p%40ss@naura.zxq1zxb.mongodb.net/naura_db?retryWrites=true&authSource=custom";
  const result = mongoManager.buildStandardMongoUriFromRecords(
    srvUri,
    [
      { name: "ac-rqrsz61-shard-00-00.zxq1zxb.mongodb.net.", port: 27017 },
      { name: "ac-rqrsz61-shard-00-01.zxq1zxb.mongodb.net", port: 27017 },
    ],
    ['"authSource=admin&replicaSet=atlas-10dk66-shard-0"'],
  );

  assert.ok(result.startsWith("mongodb://user%40naura:p%40ss@"));
  assert.match(
    result,
    /ac-rqrsz61-shard-00-00\.zxq1zxb\.mongodb\.net:27017,ac-rqrsz61-shard-00-01\.zxq1zxb\.mongodb\.net:27017\/naura_db\?/,
  );
  const queryParams = new URLSearchParams(result.split("?")[1]);
  assert.equal(queryParams.get("replicaSet"), "atlas-10dk66-shard-0");
  assert.equal(queryParams.get("authSource"), "custom");
  assert.equal(queryParams.get("retryWrites"), "true");
  assert.equal(queryParams.get("tls"), "true");
});

test("MongoManager - resolveMongoSrvViaDoh memakai DoH SRV dan TXT tanpa menyentuh jaringan asli", async () => {
  const requested = [];
  const fakeFetch = async (url) => {
    requested.push(url);
    if (url.includes("type=SRV")) {
      return {
        ok: true,
        async json() {
          return {
            Status: 0,
            Answer: [
              {
                type: 33,
                data: "0 0 27017 shard0.zxq1zxb.mongodb.net.",
              },
              {
                type: 33,
                data: "0 0 27017 shard1.zxq1zxb.mongodb.net.",
              },
            ],
          };
        },
      };
    }
    return {
      ok: true,
      async json() {
        return {
          Status: 0,
          Answer: [
            {
              type: 16,
              data: '"authSource=admin&replicaSet=atlas-test-0"',
            },
          ],
        };
      },
    };
  };

  const resolved = await mongoManager.resolveMongoSrvViaDoh(
    "mongodb+srv://alice:secret@cluster0.zxq1zxb.mongodb.net/?retryWrites=true",
    fakeFetch,
  );
  assert.equal(requested.length, 2);
  assert.match(
    resolved,
    /^mongodb:\/\/alice:secret@shard0\.zxq1zxb\.mongodb\.net:27017,shard1\.zxq1zxb\.mongodb\.net:27017\/\?/,
  );
  const queryParams = new URLSearchParams(resolved.split("?")[1]);
  assert.equal(queryParams.get("replicaSet"), "atlas-test-0");
  assert.equal(queryParams.get("authSource"), "admin");
  assert.equal(queryParams.get("retryWrites"), "true");
  assert.equal(queryParams.get("tls"), "true");
});
