"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const { updateLockedGuildSetting } = require("./guildSettingsService");

test("pengaturan guild bersamaan tidak saling menimpa", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-settings-"));
  const filename = path.join(dir, "settings.sqlite");
  const create = () => {
    const sequelize = new Sequelize({
      dialect: "sqlite",
      storage: filename,
      logging: false,
    });
    const Model = sequelize.define("GuildSettings", {
      guildId: { type: DataTypes.STRING, primaryKey: true },
      settings: { type: DataTypes.JSON, defaultValue: {} },
    });
    return { sequelize, Model };
  };
  const a = create();
  const b = create();
  t.after(async () => {
    await a.sequelize.close();
    await b.sequelize.close();
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await a.sequelize.sync();
  await a.Model.create({ guildId: "guild", settings: {} });
  const result = await Promise.allSettled([
    updateLockedGuildSetting({
      ...a,
      guildId: "guild",
      mutator: (settings) => {
        settings.first = true;
      },
    }),
    updateLockedGuildSetting({
      ...b,
      guildId: "guild",
      mutator: (settings) => {
        settings.second = true;
      },
    }),
  ]);
  for (const item of result)
    assert.equal(item.status, "fulfilled", item.reason?.message);
  assert.deepEqual((await a.Model.findByPk("guild")).settings, {
    first: true,
    second: true,
  });
  await assert.rejects(
    updateLockedGuildSetting({
      ...a,
      guildId: "guild",
      mutator: () => {
        throw new Error("failed");
      },
    }),
    /failed/,
  );
  assert.deepEqual((await a.Model.findByPk("guild")).settings, {
    first: true,
    second: true,
  });
});
