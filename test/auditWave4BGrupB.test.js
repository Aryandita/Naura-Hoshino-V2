"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const cacheManager = require("../src/managers/cacheManager");
const xpCalls = [];
cacheManager.incrementUserSurvival = async (userId, field, amount) => {
  xpCalls.push({ userId, field, amount });
};

const pomodoro = require("../plugin/utility/pomodoro");
const weather = require("../plugin/utility/weather");
const {
  wrapMessageWithCollectorRegistry,
  stopMessageCollector,
} = require("../src/survival/helpers/survivalContext");
const { createManagedCollector } = require("../src/utils/interactionPipeline");
const axios = require("axios");
const canvasWorkerPool = require("../src/canvas/canvasWorkerPool");

class FakeCollector {
  constructor() {
    this.handlers = {};
    this.stopReasons = [];
  }
  on(event, handler) {
    this.handlers[event] = handler;
    return this;
  }
  stop(reason) {
    this.stopReasons.push(reason);
  }
  async collect(interaction) {
    return this.handlers.collect(interaction);
  }
  async end(reason) {
    return this.handlers.end(new Map(), reason);
  }
}

function walkComponents(payload, visit) {
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    visit(node);
    if (Array.isArray(node.components)) node.components.forEach(walk);
    if (node.accessory && typeof node.accessory === "object")
      walk(node.accessory);
  };
  walk({ components: payload.components || [] });
}

function collectButtons(payload) {
  const buttons = [];
  walkComponents(payload, (node) => {
    if (node.type === 2) buttons.push(node);
  });
  return buttons;
}

function collectTexts(payload) {
  const texts = [];
  walkComponents(payload, (node) => {
    if (typeof node.content === "string") texts.push(node.content);
  });
  return texts;
}

function makePomodoroMessage() {
  const message = {
    edits: [],
    collector: null,
    edit: async (payload) => {
      message.edits.push(payload);
      return message;
    },
    createMessageComponentCollector: () => {
      message.collector = new FakeCollector();
      return message.collector;
    },
  };
  return message;
}

function makeStartInteraction(userId) {
  const message = makePomodoroMessage();
  const interaction = {
    user: { id: userId, displayName: "Tester", username: "tester" },
    member: { voice: { channel: null } },
    options: {
      getSubcommand: () => "start",
      getInteger: (name) => (name === "fokus" ? 25 : 5),
      getBoolean: () => false,
    },
    reply: async () => message,
    followUp: async () => {},
  };
  return { interaction, message };
}

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function xpFor(userId) {
  return xpCalls.filter((call) => call.userId === userId);
}

test("pomodoro end time: clears interval, deletes session, disables buttons", async () => {
  const userId = "pomo-end-user";
  const first = makeStartInteraction(userId);
  await pomodoro.execute(first.interaction);
  assert.ok(first.message.collector, "collector must be created on start");

  await first.message.collector.end("time");

  assert.equal(
    first.message.edits.length,
    1,
    "timeout must edit last message once",
  );
  const buttons = collectButtons(first.message.edits[0]);
  assert.equal(buttons.length, 3, "pomodoro payload must keep 3 buttons");
  assert.ok(
    buttons.every((button) => button.disabled === true),
    "all pomodoro buttons must be disabled after timeout",
  );

  const second = makeStartInteraction(userId);
  await pomodoro.execute(second.interaction);
  assert.ok(
    second.message.collector,
    "same user must be able to start again after timeout cleanup",
  );
  await second.message.collector.end("time");
});

test("pomodoro stop: XP awarded once, collector stopped, stranger gets container", async () => {
  const userId = "pomo-stop-user";
  const started = makeStartInteraction(userId);
  await pomodoro.execute(started.interaction);
  const collector = started.message.collector;
  assert.ok(collector, "collector must be created on start");

  let strangerReply = null;
  await collector.collect({
    user: { id: "orang-lain" },
    customId: "pomodoro_pause",
    reply: async (payload) => {
      strangerReply = payload;
    },
    update: async () => {
      throw new Error("stranger must not update the pomodoro message");
    },
  });
  assert.ok(strangerReply, "stranger click must be answered");
  assert.ok(
    Array.isArray(strangerReply.components),
    "stranger rejection must use a Components V2 container",
  );
  assert.equal(
    strangerReply.content,
    undefined,
    "rejection must not use raw content",
  );

  const makeStopClick = (capture) => ({
    user: { id: userId },
    customId: "pomodoro_stop",
    update: async (payload) => {
      capture.updated = payload;
    },
    deferUpdate: async () => {
      capture.deferred = true;
    },
    reply: async () => {},
  });

  const firstCapture = {};
  await collector.collect(makeStopClick(firstCapture));
  assert.ok(
    firstCapture.updated,
    "first stop must update with final container",
  );
  assert.equal(
    xpFor(userId).length,
    1,
    "XP must be awarded exactly once on stop",
  );
  assert.equal(xpFor(userId)[0].field, "survival_xp");
  assert.ok(
    collector.stopReasons.includes("pomodoro-stopped"),
    "button stop must stop collector with pomodoro-stopped",
  );

  const secondCapture = {};
  await collector.collect(makeStopClick(secondCapture));
  assert.equal(
    secondCapture.deferred,
    true,
    "repeat stop must deferUpdate via guard",
  );
  assert.equal(
    secondCapture.updated,
    undefined,
    "repeat stop must not update again",
  );
  assert.equal(
    xpFor(userId).length,
    1,
    "XP must stay at one after repeat stop",
  );

  const stopInteraction = {
    user: { id: userId, displayName: "Tester", username: "tester" },
    options: { getSubcommand: () => "stop" },
    reply: async () => {},
  };
  await pomodoro.execute(stopInteraction);
  assert.equal(
    xpFor(userId).length,
    1,
    "slash stop after button stop must not award XP again",
  );
});

test("pomodoro start race: session registered before reply resolves, reply failure cleans up", async () => {
  const userId = "pomo-race-user";
  const first = makeStartInteraction(userId);
  let resolveReply;
  const gate = new Promise((resolve) => {
    resolveReply = resolve;
  });
  first.interaction.reply = () => gate;

  const pending = pomodoro.execute(first.interaction);
  await flush();

  let secondPayload = null;
  const second = makeStartInteraction(userId);
  second.interaction.reply = async (payload) => {
    secondPayload = payload;
    return second.message;
  };
  await pomodoro.execute(second.interaction);
  assert.ok(
    secondPayload,
    "concurrent start must be rejected while first reply is pending",
  );
  assert.ok(
    (Number(secondPayload.flags) || 0) & 64,
    "concurrent start rejection must be ephemeral",
  );
  assert.ok(
    collectTexts(secondPayload).join(" ").includes("Sesi Sedang Berjalan"),
    "concurrent start rejection must explain the running session",
  );

  resolveReply(first.message);
  await pending;
  assert.ok(
    first.message.collector,
    "first start must create collector after reply resolves",
  );
  await first.message.collector.end("time");

  const failUserId = "pomo-fail-user";
  const failing = makeStartInteraction(failUserId);
  failing.interaction.reply = async () => {
    const err = new Error("Unknown interaction");
    err.code = 10062;
    throw err;
  };
  await assert.rejects(
    pomodoro.execute(failing.interaction),
    /Unknown interaction/,
    "reply failure must propagate to the caller",
  );

  const retry = makeStartInteraction(failUserId);
  await pomodoro.execute(retry.interaction);
  assert.ok(
    retry.message.collector,
    "failed reply must clean the session so the user can start again",
  );
  await retry.message.collector.end("time");
});

test("weather timeout: keeps day 3 payload and disables all buttons", async () => {
  const originalGet = axios.get;
  const originalCanvasExecute = canvasWorkerPool.execute;
  const originalGetProfile = cacheManager.getUserProfile;
  axios.get = async (url) => {
    if (String(url).includes("geocoding")) {
      return {
        data: {
          results: [
            {
              latitude: -6.2,
              longitude: 106.8,
              name: "Jakarta",
              admin1: "DKI Jakarta",
              country: "Indonesia",
            },
          ],
        },
      };
    }
    return {
      data: {
        current: {
          temperature_2m: 29,
          apparent_temperature: 31,
          relative_humidity_2m: 70,
          wind_speed_10m: 10,
          precipitation: 0,
          weather_code: 0,
          is_day: 1,
        },
        daily: {
          time: ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"],
          weather_code: [0, 1, 2, 3],
          temperature_2m_max: [30, 31, 29, 28],
          temperature_2m_min: [24, 25, 24, 23],
          precipitation_sum: [0, 0, 1, 2],
          precipitation_probability_max: [0, 10, 20, 30],
          uv_index_max: [5, 5, 5, 5],
        },
      },
    };
  };
  canvasWorkerPool.execute = async () => Buffer.from("fake-png");
  cacheManager.getUserProfile = async () => ({ isPremium: false });

  try {
    const editPayloads = [];
    const weatherMessage = {
      id: "weather-msg-1",
      guildId: "guild-1",
      collector: null,
      createMessageComponentCollector: () => {
        weatherMessage.collector = new FakeCollector();
        return weatherMessage.collector;
      },
    };
    const interaction = {
      user: { id: "weather-user" },
      guild: { preferredLocale: "id-ID" },
      locale: "id-ID",
      options: { getString: () => "Jakarta" },
      deferReply: async () => {},
      editReply: async (payload) => {
        editPayloads.push(payload);
        return weatherMessage;
      },
    };

    await weather.execute(interaction);
    assert.ok(weatherMessage.collector, "weather collector must be created");

    let day3Payload = null;
    await weatherMessage.collector.collect({
      user: { id: "weather-user" },
      customId: "weather_day_3",
      update: async (payload) => {
        day3Payload = payload;
      },
    });
    assert.ok(day3Payload, "day 3 click must update the message");
    assert.ok(
      collectTexts(day3Payload).some((text) =>
        text.includes("Prakiraan Hari ke-3"),
      ),
      "day 3 payload must show the day 3 forecast title",
    );

    await weatherMessage.collector.end("time");

    const disabledPayload = editPayloads[editPayloads.length - 1];
    assert.ok(disabledPayload, "timeout must edit the weather message");
    assert.ok(
      collectTexts(disabledPayload).some((text) =>
        text.includes("Prakiraan Hari ke-3"),
      ),
      "timeout payload must keep the day 3 forecast, not reset to current weather",
    );
    const buttons = collectButtons(disabledPayload);
    assert.equal(buttons.length, 4, "weather payload must keep 4 buttons");
    assert.ok(
      buttons.every((button) => button.disabled === true),
      "all weather buttons must be disabled after timeout",
    );
  } finally {
    axios.get = originalGet;
    canvasWorkerPool.execute = originalCanvasExecute;
    cacheManager.getUserProfile = originalGetProfile;
  }
});

class FakeSurvivalCollector {
  constructor() {
    this.onHandlers = [];
    this.onceHandlers = [];
    this.stopped = [];
  }
  on(event, handler) {
    this.onHandlers.push({ event, handler });
    return this;
  }
  once(event, handler) {
    this.onceHandlers.push({ event, handler });
    return this;
  }
  stop(reason) {
    this.stopped.push(reason);
  }
  async emitEnd(reason) {
    for (const entry of [...this.onHandlers]) {
      if (entry.event === "end") await entry.handler(new Map(), reason);
    }
    for (const entry of [...this.onceHandlers]) {
      if (entry.event === "end") await entry.handler(new Map(), reason);
    }
    this.onceHandlers = this.onceHandlers.filter(
      (entry) => entry.event !== "end",
    );
  }
}

function makeSurvivalMessage(id, collectors) {
  return {
    id,
    createMessageComponentCollector: () => {
      const collector = new FakeSurvivalCollector();
      collectors.push(collector);
      return collector;
    },
  };
}

test("survivalContext: end time deletes entry and stale end keeps the new entry", async () => {
  const collectors = [];
  const message = wrapMessageWithCollectorRegistry(
    makeSurvivalMessage("surv-msg-1", collectors),
  );
  const oldCollector = message.createMessageComponentCollector({});
  let oldEndCalls = 0;
  oldCollector.on("end", () => {
    oldEndCalls += 1;
  });
  const newCollector = message.createMessageComponentCollector({});
  assert.ok(
    oldCollector.stopped.includes("navigated"),
    "registering a new collector must stop the old one as navigated",
  );

  await oldCollector.emitEnd("time");
  assert.equal(
    oldEndCalls,
    1,
    "old collector end listener must still run for time",
  );
  stopMessageCollector("surv-msg-1");
  assert.equal(
    newCollector.stopped.length,
    1,
    "stale end must not delete the new collector entry",
  );

  await oldCollector.emitEnd("navigated");
  assert.equal(
    oldEndCalls,
    1,
    "navigated end must stay suppressed for user listeners",
  );

  const collectors2 = [];
  const message2 = wrapMessageWithCollectorRegistry(
    makeSurvivalMessage("surv-msg-2", collectors2),
  );
  const timedCollector = message2.createMessageComponentCollector({});
  let timedEndCalls = 0;
  timedCollector.on("end", () => {
    timedEndCalls += 1;
  });
  await timedCollector.emitEnd("time");
  assert.equal(timedEndCalls, 1, "time end listener must run once");
  stopMessageCollector("surv-msg-2");
  assert.equal(
    timedCollector.stopped.length,
    0,
    "time end must already delete its own registry entry",
  );
});

function makePipelineMessage(id) {
  const message = {
    id,
    deleted: false,
    delete: async () => {
      message.deleted = true;
    },
    edit: async () => {},
    createMessageComponentCollector: () => {
      const emitter = {
        handlers: {},
        on(event, handler) {
          this.handlers[event] = handler;
        },
        async trigger(event, ...args) {
          if (this.handlers[event]) await this.handlers[event](...args);
        },
      };
      return emitter;
    },
  };
  return message;
}

test("interactionPipeline: navigated end does not delete, time end deletes with deleteOnEnd", async () => {
  const navigatedMessage = makePipelineMessage("pipe-nav-msg");
  const navigatedCollector = createManagedCollector(navigatedMessage, null, {
    deleteOnEnd: true,
    autoDisableOnEnd: true,
  });
  await navigatedCollector.trigger("end", new Map(), "navigated");
  assert.equal(
    navigatedMessage.deleted,
    false,
    "navigated end must not delete the message",
  );

  const timeMessage = makePipelineMessage("pipe-time-msg");
  const timeCollector = createManagedCollector(timeMessage, null, {
    deleteOnEnd: true,
  });
  await timeCollector.trigger("end", new Map(), "time");
  assert.equal(
    timeMessage.deleted,
    true,
    "time end with deleteOnEnd must delete the message",
  );
});
