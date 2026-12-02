"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Collection } = require("discord.js");
const {
  MockAgent,
  getGlobalDispatcher,
  setGlobalDispatcher,
} = require("undici");
const { createTranscript } = require("discord-html-transcripts");
const {
  downloadImageToDataURL,
} = require("discord-html-transcripts/dist/utils/utils");

test("transkrip dan pengunduhan gambar kompatibel dengan undici 6", async (t) => {
  const previous = getGlobalDispatcher();
  const agent = new MockAgent();
  agent.disableNetConnect();
  agent
    .get("https://example.test")
    .intercept({ path: "/image.png", method: "GET" })
    .reply(200, "image-data", { headers: { "content-type": "image/png" } });
  setGlobalDispatcher(agent);
  t.after(async () => {
    setGlobalDispatcher(previous);
    await agent.close();
  });
  const channel = {
    id: "123",
    name: "ticket-test",
    isTextBased: () => true,
    isDMBased: () => false,
    isThread: () => false,
    isVoiceBased: () => false,
    guild: { name: "Example", iconURL: () => null },
    messages: { fetch: async () => new Collection() },
  };
  const html = await createTranscript(channel, { returnType: "string" });
  assert.match(html, /ticket-test/);
  assert.equal(
    await downloadImageToDataURL("https://example.test/image.png"),
    `data:image/png;base64,${Buffer.from("image-data").toString("base64")}`,
  );
});
