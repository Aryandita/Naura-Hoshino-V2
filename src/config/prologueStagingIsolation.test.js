"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Routes } = require("discord.js");
const { DataTypes } = require("sequelize");
const {
  CommandHandler,
  getStagingBackupFile,
  getLegacyStagingBackupFile,
  getStagingStateFile,
  getDeployCachePath,
  inspectDeployCache,
  inspectStagingStateFile,
  computeStagingBackupChecksum,
  validateStagingCommandBackupPayload,
  validateLegacyStagingCommandBackupPayload,
  validateStagingStatePayload,
  backupGuildCommandsBeforeStaging,
  restoreOrClearGuildCommands,
} = require("../managers/CommandHandler");
const {
  PRODUCTION_SUPABASE_PROJECT_ID,
  DEFAULT_STAGING_SUPABASE_PROJECT_ID,
  STAGING_REQUIRED_TABLES,
  resolveEffectivePostgresTarget,
  assertPrologueStagingSafety,
  verifyPrologueStagingDatabase,
  getSyntheticUserProfile,
  getSyntheticUserSurvival,
  resolveStagingGuildId,
  describePrologueStagingInteractionRejection,
  isAllowedPrologueStagingInteraction,
} = require("./prologueStagingIsolation");
const { remediateStagingTableGrants } = require("../managers/dbMigrator");
const {
  executeRemoteStagingSmokeWithDb,
} = require("../../scripts/run-isolated-story-tests");

test("assertPrologueStagingSafety tidak aktif saat PROLOGUE_STAGING_MODE false", () => {
  const res = assertPrologueStagingSafety({
    PROLOGUE_STAGING_MODE: false,
    STORY_STAGING_MODE: false,
    DATABASE_URL: `postgresql://postgres.${PRODUCTION_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
  });
  assert.deepStrictEqual(res, { staging: false });
});

test("assertPrologueStagingSafety menolak proyek produksi dan menerima staging valid", () => {
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${PRODUCTION_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        GUILD_ID: "123456789012345678",
      }),
    /produksi/i,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${DEFAULT_STAGING_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        SUPABASE_URL: `https://${PRODUCTION_SUPABASE_PROJECT_ID}.supabase.co`,
        GUILD_ID: "123456789012345678",
      }),
    /produksi/i,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${DEFAULT_STAGING_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        GUILD_ID: "",
      }),
    /GUILD_ID/i,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DB_DIALECT: "sqlite",
        GUILD_ID: "123456789012345678",
      }),
    /PostgreSQL/i,
  );

  const valid = assertPrologueStagingSafety({
    PROLOGUE_STAGING_MODE: true,
    STORY_STAGING_PROJECT_ID: DEFAULT_STAGING_SUPABASE_PROJECT_ID,
    DATABASE_URL: `postgresql://postgres.${DEFAULT_STAGING_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
    SUPABASE_URL: `https://${DEFAULT_STAGING_SUPABASE_PROJECT_ID}.supabase.co`,
    GUILD_ID: "123456789012345678",
  });
  assert.equal(valid.staging, true);
  assert.equal(valid.projectId, DEFAULT_STAGING_SUPABASE_PROJECT_ID);
  assert.equal(valid.guildId, "123456789012345678");
  assert.equal(valid.loopback, false);
});

test("assertPrologueStagingSafety mengatur target loopback dengan ALLOW_LOCAL_PROLOGUE_STAGING", () => {
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL:
          "postgresql://naura_story_test:pw@127.0.0.1:55439/postgres",
        GUILD_ID: "123456789012345678",
      }),
    /ALLOW_LOCAL_PROLOGUE_STAGING/,
  );

  const ok = assertPrologueStagingSafety({
    PROLOGUE_STAGING_MODE: true,
    ALLOW_LOCAL_PROLOGUE_STAGING: "true",
    DATABASE_URL: "postgresql://naura_story_test:pw@127.0.0.1:55439/postgres",
    GUILD_ID: "123456789012345678",
  });
  assert.equal(ok.loopback, true);
});

test("data sintetis read-only memenuhi kebutuhan starter /survival profile story", () => {
  const profile = getSyntheticUserProfile("987654321");
  const survival = getSyntheticUserSurvival("987654321");
  assert.equal(profile.userId, "987654321");
  assert.ok(
    profile.inventory.some((item) => item && item.id === "survival_started"),
  );
  assert.equal(profile.toJSON().stagingSynthetic, true);
  assert.equal(survival.userId, "987654321");
  assert.equal(survival.hp, 100);
  assert.equal(survival.toJSON().stagingSynthetic, true);
});

test("isAllowedPrologueStagingInteraction membatasi interaksi hanya ke jalur prolog dan GUILD_ID uji", () => {
  const stagingEnv = { GUILD_ID: "1453217350257082370" };

  assert.equal(resolveStagingGuildId(stagingEnv).valid, true);
  assert.equal(
    resolveStagingGuildId(stagingEnv).guildId,
    "1453217350257082370",
  );
  assert.equal(resolveStagingGuildId({ GUILD_ID: "" }).valid, false);
  assert.equal(
    resolveStagingGuildId({ GUILD_ID: "bukan-snowflake" }).valid,
    false,
  );

  // 1. Slash /survival profile story di server Discord uji -> diizinkan
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isChatInputCommand: () => true,
        commandName: "survival",
        options: {
          getSubcommandGroup: () => "profile",
          getSubcommand: () => "story",
        },
      },
      stagingEnv,
    ),
    true,
  );

  // 2. Autocomplete /survival profile story di server Discord uji -> diizinkan
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isAutocomplete: () => true,
        commandName: "survival",
        options: {
          getSubcommandGroup: () => "profile",
          getSubcommand: () => "story",
        },
      },
      stagingEnv,
    ),
    true,
  );

  // 3. Komponen cerita valid di server Discord uji -> diizinkan
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isMessageComponent: () => true,
        customId: "sol_deadbeef12345678_0",
      },
      stagingEnv,
    ),
    true,
  );
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isMessageComponent: () => true,
        customId: "vn_choice_0",
      },
      stagingEnv,
    ),
    true,
  );
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isMessageComponent: () => true,
        customId: "survival_story_next",
      },
      stagingEnv,
    ),
    true,
  );

  // 4. Server Discord lain ditolak walau command/komponen prolog valid
  const wrongGuildSlash = {
    guildId: "999999999999999999",
    isChatInputCommand: () => true,
    commandName: "survival",
    options: {
      getSubcommandGroup: () => "profile",
      getSubcommand: () => "story",
    },
  };
  assert.equal(
    isAllowedPrologueStagingInteraction(wrongGuildSlash, stagingEnv),
    false,
  );
  assert.equal(
    describePrologueStagingInteractionRejection(wrongGuildSlash, stagingEnv),
    "wrong_guild",
  );

  const wrongGuildComponent = {
    guildId: "999999999999999999",
    isMessageComponent: () => true,
    customId: "sol_deadbeef12345678_0",
  };
  assert.equal(
    isAllowedPrologueStagingInteraction(wrongGuildComponent, stagingEnv),
    false,
  );
  assert.equal(
    describePrologueStagingInteractionRejection(
      wrongGuildComponent,
      stagingEnv,
    ),
    "wrong_guild",
  );

  // 5. DM / tanpa guildId ditolak fail-closed walau customId valid (forged custom ID)
  for (const guildId of [null, undefined, ""]) {
    const dmSlash = {
      guildId,
      isChatInputCommand: () => true,
      commandName: "survival",
      options: {
        getSubcommandGroup: () => "profile",
        getSubcommand: () => "story",
      },
    };
    assert.equal(
      isAllowedPrologueStagingInteraction(dmSlash, stagingEnv),
      false,
    );
    assert.equal(
      describePrologueStagingInteractionRejection(dmSlash, stagingEnv),
      "dm_not_allowed",
    );

    const dmComponent = {
      guildId,
      isMessageComponent: () => true,
      customId: "sol_deadbeef12345678_0",
    };
    assert.equal(
      isAllowedPrologueStagingInteraction(dmComponent, stagingEnv),
      false,
    );
    assert.equal(
      describePrologueStagingInteractionRejection(dmComponent, stagingEnv),
      "dm_not_allowed",
    );

    const dmAutocomplete = {
      guildId,
      isAutocomplete: () => true,
      commandName: "survival",
      options: {
        getSubcommandGroup: () => "profile",
        getSubcommand: () => "story",
      },
    };
    assert.equal(
      isAllowedPrologueStagingInteraction(dmAutocomplete, stagingEnv),
      false,
    );
  }

  // 6. Konfigurasi GUILD_ID staging invalid -> fail-closed
  assert.equal(
    describePrologueStagingInteractionRejection(
      {
        guildId: "1453217350257082370",
        isChatInputCommand: () => true,
        commandName: "survival",
        options: {
          getSubcommandGroup: () => "profile",
          getSubcommand: () => "story",
        },
      },
      { GUILD_ID: "invalid-id" },
    ),
    "invalid_staging_guild_config",
  );

  // 7. Subcommand / command / komponen non-prolog di server uji tetap ditolak
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isChatInputCommand: () => true,
        commandName: "survival",
        options: {
          getSubcommandGroup: () => "economy",
          getSubcommand: () => "market",
        },
      },
      stagingEnv,
    ),
    false,
  );
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isChatInputCommand: () => true,
        commandName: "play",
        options: {
          getSubcommandGroup: () => null,
          getSubcommand: () => null,
        },
      },
      stagingEnv,
    ),
    false,
  );
  assert.equal(
    isAllowedPrologueStagingInteraction(
      {
        guildId: "1453217350257082370",
        isMessageComponent: () => true,
        customId: "music_pause_btn",
      },
      stagingEnv,
    ),
    false,
  );
});

test("verifyPrologueStagingDatabase menolak tabel hilang dan memeriksa keutuhan 5 tabel", async () => {
  const runtimeEnv = {
    PROLOGUE_STAGING_MODE: true,
    DATABASE_URL: `postgresql://postgres.${DEFAULT_STAGING_SUPABASE_PROJECT_ID}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
    GUILD_ID: "123456789012345678",
  };
  const incompleteDb = {
    options: { dialect: "postgres" },
    async query() {
      return [
        [
          {
            cache_write_journal: "cache_write_journal",
            business_operations: "business_operations",
            economy_transfer_taxes: null,
            economy_event_outbox: "economy_event_outbox",
            slice_of_life_progress_v1: null,
          },
        ],
      ];
    },
  };
  await assert.rejects(
    verifyPrologueStagingDatabase(incompleteDb, runtimeEnv),
    /economy_transfer_taxes, slice_of_life_progress_v1/,
  );

  assert.equal(STAGING_REQUIRED_TABLES.length, 5);
});

test("remediateStagingTableGrants mengeksekusi pencabutan PUBLIC/anon/authenticated pada Postgres", async () => {
  const executedSql = [];
  const fakePg = {
    options: { dialect: "postgres" },
    async query(sql) {
      executedSql.push(sql);
      return [[]];
    },
  };
  const res = await remediateStagingTableGrants(fakePg);
  assert.equal(res.remediated, true);
  assert.equal(executedSql.length, 1);
  assert.match(executedSql[0], /REVOKE ALL ON TABLE public\.%I FROM anon/);
  assert.match(
    executedSql[0],
    /REVOKE ALL ON TABLE public\.%I FROM authenticated/,
  );
  assert.match(executedSql[0], /slice_of_life_progress_v1/);

  const skipped = await remediateStagingTableGrants({
    options: { dialect: "sqlite" },
  });
  assert.equal(skipped.remediated, false);
});

test("assertPrologueStagingSafety menolak seluruh konfigurasi target campuran dan spoofing host/user", () => {
  const ref = DEFAULT_STAGING_SUPABASE_PROJECT_ID;
  const guildId = "123456789012345678";

  // 1. Repro persis temuan Codex: DATABASE_URL ke host sintetis lain, DB_USER tidak terpakai membawa ref staging
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL:
          "postgresql://user:pw@synthetic.example.com:5432/postgres",
        DB_USER: `postgres.${ref}`,
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 2. DATABASE_URL membawa username ref staging tetapi host bukan endpoint Supabase
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${ref}:pw@synthetic.example.com:5432/postgres`,
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 3. Pooler host bersifat multi-tenant: menolak user tanpa ref staging walau DB_USER membawa ref staging
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL:
          "postgresql://postgres:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
        DB_USER: `postgres.${ref}`,
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL:
          "postgresql://postgres:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 4. DATABASE_URL valid staging tetapi DB_HOST / DB_USER bertentangan
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        DB_HOST: "synthetic.example.com",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        DB_USER: "postgres.otherproject123456",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 5. Endpoint SDK Supabase menunjuk host sintetis / proyek lain
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        SUPABASE_URL: "https://synthetic.example.com",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
        SUPABASE_PROJECT_ID: "otherproject123456",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 6. Mode diskret harus memvalidasi DB_HOST dan DB_USER yang sebenarnya dipakai koneksi
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        DB_HOST: "synthetic.example.com",
        DB_USER: `postgres.${ref}`,
        DB_NAME: "postgres",
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  const validDiscrete = assertPrologueStagingSafety({
    PROLOGUE_STAGING_MODE: true,
    DB_HOST: `db.${ref}.supabase.co`,
    DB_USER: "postgres",
    DB_NAME: "postgres",
    GUILD_ID: guildId,
  });
  assert.equal(validDiscrete.connectionMode, "discrete");
  assert.equal(validDiscrete.pgHost, `db.${ref}.supabase.co`);
  assert.equal(validDiscrete.pgUser, "postgres");

  // 7. Mode loopback lokal menolak pencampuran kredensial pooler remote
  assert.throws(
    () =>
      assertPrologueStagingSafety({
        PROLOGUE_STAGING_MODE: true,
        ALLOW_LOCAL_PROLOGUE_STAGING: "true",
        DATABASE_URL: `postgresql://postgres.${ref}:pw@127.0.0.1:55439/postgres`,
        GUILD_ID: guildId,
      }),
    /MIXED_TARGET_REJECTED/,
  );

  // 8. Query parameter host/user di DATABASE_URL juga ditolak
  assert.throws(
    () =>
      resolveEffectivePostgresTarget({
        DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?host=synthetic.example.com`,
      }),
    /override|host|URL/i,
  );
});

test("verifyPrologueStagingDatabase menolak instance Sequelize yang host/usernamenya menyimpang dari safety target", async () => {
  const ref = DEFAULT_STAGING_SUPABASE_PROJECT_ID;
  const runtimeEnv = {
    PROLOGUE_STAGING_MODE: true,
    DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
    GUILD_ID: "123456789012345678",
  };
  const mismatchedSequelize = {
    options: { dialect: "postgres" },
    config: {
      host: "synthetic.example.com",
      username: `postgres.${ref}`,
    },
    async query() {
      return [[]];
    },
  };
  await assert.rejects(
    verifyPrologueStagingDatabase(mismatchedSequelize, runtimeEnv),
    /MIXED_TARGET_REJECTED/,
  );
});

test("executeRemoteStagingSmokeWithDb melaporkan lulus hanya setelah DROP TABLE dan to_regclass bersih terverifikasi", async () => {
  const ref = DEFAULT_STAGING_SUPABASE_PROJECT_ID;
  const runtimeEnv = {
    STORY_REMOTE_STAGING_TEST: "true",
    STORY_STAGING_PROJECT_ID: ref,
    DATABASE_URL: `postgresql://postgres.${ref}:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
  };

  function createFakeSequelize({
    failDrop = false,
    leftoverTable = false,
  } = {}) {
    let row = null;
    const events = [];
    return {
      events,
      options: { dialect: "postgres" },
      config: {
        host: "aws-0-ap-southeast-1.pooler.supabase.com",
        username: `postgres.${ref}`,
      },
      async authenticate() {
        events.push("authenticate");
      },
      define() {
        return {
          async findByPk() {
            return row ? { get: () => ({ ...row }) } : null;
          },
          async findOrCreate({ defaults }) {
            if (!row) row = { ...defaults };
            return [{ get: () => ({ ...row }) }];
          },
          async update(values, { where }) {
            if (
              row &&
              !row.completed &&
              row.scene === where.scene &&
              row.revision === where.revision
            ) {
              row = { ...values };
              return [1];
            }
            return [0];
          },
        };
      },
      async query(sql, opts) {
        events.push(sql);
        if (sql.startsWith("DROP TABLE")) {
          if (failDrop) {
            throw new Error("simulated drop failure");
          }
          return [[]];
        }
        if (sql.includes("to_regclass")) {
          return [
            [{ reg: leftoverTable ? opts?.replacements?.qualifiedName : null }],
          ];
        }
        return [[]];
      },
      async close() {
        events.push("close");
      },
    };
  }

  const okLogs = [];
  const okErrLogs = [];
  const okSeq = createFakeSequelize();
  const okRes = await executeRemoteStagingSmokeWithDb({
    sequelize: okSeq,
    DataTypes,
    runtimeEnv,
    verifyDbFn: async () => ({ ok: true }),
    log: (msg) => {
      okSeq.events.push(`LOG:${msg}`);
      okLogs.push(msg);
    },
    errorLog: (msg) => okErrLogs.push(msg),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.cleanupVerified, true);
  assert.equal(okErrLogs.length, 0);
  assert.equal(okLogs.length, 1);
  assert.match(okLogs[0], new RegExp(okRes.smokeTable));
  const dropIdx = okSeq.events.findIndex((e) => e.startsWith("DROP TABLE"));
  const regIdx = okSeq.events.findIndex((e) => e.includes("to_regclass"));
  const closeIdx = okSeq.events.indexOf("close");
  const logIdx = okSeq.events.findIndex((e) => e.startsWith("LOG:"));
  assert.ok(
    dropIdx > 0 && regIdx > dropIdx && closeIdx > regIdx && logIdx > closeIdx,
  );

  const dropFailLogs = [];
  const dropFailErrLogs = [];
  await assert.rejects(
    executeRemoteStagingSmokeWithDb({
      sequelize: createFakeSequelize({ failDrop: true }),
      DataTypes,
      runtimeEnv,
      verifyDbFn: async () => ({ ok: true }),
      log: (msg) => dropFailLogs.push(msg),
      errorLog: (msg) => dropFailErrLogs.push(msg),
    }),
    /slice_of_life_progress_v1_smoke_.*simulated drop failure/,
  );
  assert.equal(dropFailLogs.length, 0);
  assert.equal(dropFailErrLogs.length, 1);
  assert.match(dropFailErrLogs[0], /slice_of_life_progress_v1_smoke_/);

  const leftoverLogs = [];
  await assert.rejects(
    executeRemoteStagingSmokeWithDb({
      sequelize: createFakeSequelize({ leftoverTable: true }),
      DataTypes,
      runtimeEnv,
      verifyDbFn: async () => ({ ok: true }),
      log: (msg) => leftoverLogs.push(msg),
      errorLog: () => {},
    }),
    /masih ada menurut to_regclass/i,
  );
  assert.equal(leftoverLogs.length, 0);
});

test("isolasi layanan P1: presenceRotation, cacheManager write-behind, dan cronManager tidak aktif pada PROLOGUE_STAGING_MODE", async () => {
  const env = require("./env");
  const prevStaging = env.PROLOGUE_STAGING_MODE;
  env.PROLOGUE_STAGING_MODE = true;

  try {
    const presenceRotation = require("../events/ready/presenceRotation");
    const cacheManager = require("../managers/cacheManager");
    const cronManager = require("../managers/cronManager");

    let presenceCalls = 0;
    let musicAccessed = false;
    const mockClient = {
      user: {
        setPresence(payload) {
          presenceCalls++;
          assert.equal(payload.status, "online");
          assert.match(payload.activities[0].name, /Prologue Staging/);
        },
      },
      get musicManager() {
        musicAccessed = true;
        return {};
      },
    };

    presenceRotation.execute(mockClient);
    assert.equal(presenceCalls, 1);
    assert.equal(musicAccessed, false);

    const queueBefore = cacheManager.writeQueue.size;
    cacheManager._enqueue(cacheManager.writeQueue, "123456789", {
      set: { balance: 999 },
    });
    assert.equal(cacheManager.writeQueue.size, queueBefore);
    assert.equal(cacheManager.flushTimer, null);
    await cacheManager.flushAll();
    assert.equal(cacheManager.isFlushing, false);

    // Tidak menjadwalkan cron maupun melempar error walau client minimal
    assert.doesNotThrow(() =>
      cronManager.init({ guilds: { cache: new Map() } }),
    );
  } finally {
    env.PROLOGUE_STAGING_MODE = prevStaging;
  }
});

test("P0 backup command guild: deploy staging berhenti fail-closed saat REST GET gagal atau penulisan backup gagal", async () => {
  const clientId = "111111111111111111";
  const guildId = "1453217350257082370";
  const sampleStagingCmd = [{ name: "survival", description: "Main survival" }];

  // 1. Kegagalan REST GET menghentikan backup dan deploy staging sebelum rest.put
  const tmpDirGetFail = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-cmd-getfail-"),
  );
  try {
    let putCalls = 0;
    const failingGetRest = {
      async get() {
        throw new Error("Discord 503 Service Unavailable");
      },
      async put() {
        putCalls++;
        return [];
      },
    };

    await assert.rejects(
      backupGuildCommandsBeforeStaging(failingGetRest, clientId, guildId, {
        cacheDir: tmpDirGetFail,
      }),
      /503 Service Unavailable/,
    );
    assert.equal(putCalls, 0);
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, tmpDirGetFail)),
      false,
    );

    const handler = new CommandHandler({}, path.join(tmpDirGetFail, "plugin"), {
      cacheDir: tmpDirGetFail,
      rest: failingGetRest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });
    const deployed = await handler.deploy(sampleStagingCmd, { force: true });
    assert.equal(deployed, false);
    assert.equal(
      putCalls,
      0,
      "rest.put tidak boleh dijalankan bila backup REST GET gagal",
    );
    assert.equal(
      fs.existsSync(path.join(tmpDirGetFail, "commands-deploy.json")),
      false,
    );
  } finally {
    fs.rmSync(tmpDirGetFail, { recursive: true, force: true });
  }

  // 2. Kegagalan penulisan file backup (cacheDir berupa file reguler) membatalkan deploy staging sebelum rest.put
  const tmpDirWriteFail = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-cmd-writefail-"),
  );
  try {
    const blockedCachePath = path.join(tmpDirWriteFail, "not-a-directory");
    fs.writeFileSync(blockedCachePath, "blocker", "utf8");

    let getCalls = 0;
    let putCalls = 0;
    const restMock = {
      async get() {
        getCalls++;
        return [{ name: "ping", description: "Pong", type: 1 }];
      },
      async put() {
        putCalls++;
        return [];
      },
    };

    await assert.rejects(
      backupGuildCommandsBeforeStaging(restMock, clientId, guildId, {
        cacheDir: blockedCachePath,
      }),
      /Gagal menulis atau memverifikasi berkas backup/,
    );
    assert.equal(getCalls, 1);
    assert.equal(putCalls, 0);

    const handler = new CommandHandler(
      {},
      path.join(tmpDirWriteFail, "plugin"),
      {
        cacheDir: blockedCachePath,
        rest: restMock,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "true",
          DEPLOY_GUILD_ONLY: true,
        },
      },
    );
    const deployed = await handler.deploy(sampleStagingCmd, { force: true });
    assert.equal(deployed, false);
    assert.equal(
      putCalls,
      0,
      "rest.put tidak boleh dijalankan bila penulisan backup gagal",
    );
  } finally {
    fs.rmSync(tmpDirWriteFail, { recursive: true, force: true });
  }
});

test("P0 integritas backup command guild: mempertahankan lokalisasi/metadata, mengisolasi dua aplikasi pada guild sama, dan menolak backup rusak/salah aplikasi", async () => {
  const clientA = "111111111111111111";
  const clientB = "222222222222222222";
  const guildId = "1453217350257082370";
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-cmd-integrity-"));

  try {
    const richApiCommandA = {
      id: "999999999999999991",
      application_id: clientA,
      guild_id: guildId,
      version: "123456",
      name: "setup",
      name_localizations: { id: "atur", ja: "設定" },
      name_localized: "atur",
      description: "Configure server",
      description_localizations: { id: "Atur server" },
      description_localized: "Atur server",
      type: 1,
      default_member_permissions: "8",
      dm_permission: false,
      nsfw: false,
      integration_types: [0],
      contexts: [0],
      options: [
        {
          type: 1,
          name: "mode",
          name_localizations: { id: "mode_id" },
          description: "Choose mode",
          description_localizations: { id: "Pilih mode" },
          required: true,
          choices: [
            {
              name: "Strict",
              name_localizations: { id: "Ketat" },
              value: "strict",
            },
          ],
          autocomplete: false,
        },
      ],
    };

    const richApiCommandB = {
      id: "999999999999999992",
      application_id: clientB,
      guild_id: guildId,
      version: "654321",
      name: "otherapp",
      description: "Command aplikasi lain",
      type: 1,
    };

    const recordedCalls = [];
    const rest = {
      async get(route, opts) {
        recordedCalls.push({
          method: "GET",
          route,
          query: opts?.query?.toString() || "",
        });
        if (route === Routes.applicationGuildCommands(clientA, guildId)) {
          return [richApiCommandA];
        }
        if (route === Routes.applicationGuildCommands(clientB, guildId)) {
          return [richApiCommandB];
        }
        throw new Error(`Unexpected route: ${route}`);
      },
      async put(route, payload) {
        recordedCalls.push({ method: "PUT", route, body: payload.body });
        return payload.body;
      },
    };

    // Dua aplikasi di guild yang sama menyimpan snapshot terpisah tanpa bentrok
    const backA = await backupGuildCommandsBeforeStaging(
      rest,
      clientA,
      guildId,
      {
        cacheDir: tmpDir,
      },
    );
    const backB = await backupGuildCommandsBeforeStaging(
      rest,
      clientB,
      guildId,
      {
        cacheDir: tmpDir,
      },
    );
    assert.equal(backA.backedUp, true);
    assert.equal(backB.backedUp, true);
    assert.notEqual(backA.backupFile, backB.backupFile);
    assert.equal(recordedCalls[0].query, "with_localizations=true");

    // Verifikasi struktur & lokalisasi tersimpan lengkap sementara field read-only dibersihkan
    const rawSavedA = JSON.parse(fs.readFileSync(backA.backupFile, "utf8"));
    const validatedA = validateStagingCommandBackupPayload(rawSavedA, {
      expectedClientId: clientA,
      expectedGuildId: guildId,
    });
    assert.equal(validatedA.commands[0].name_localizations.ja, "設定");
    assert.equal(
      validatedA.commands[0].description_localizations.id,
      "Atur server",
    );
    assert.equal(
      validatedA.commands[0].options[0].choices[0].name_localizations.id,
      "Ketat",
    );
    assert.equal(validatedA.commands[0].default_member_permissions, "8");
    assert.deepStrictEqual(validatedA.commands[0].integration_types, [0]);
    assert.deepStrictEqual(validatedA.commands[0].contexts, [0]);
    assert.equal(validatedA.commands[0].id, undefined);
    assert.equal(validatedA.commands[0].name_localized, undefined);

    // Restore aplikasi A memulihkan metadata penuh dan hanya menghapus file milik A
    const resRestoreA = await restoreOrClearGuildCommands(
      rest,
      clientA,
      guildId,
      {
        cacheDir: tmpDir,
      },
    );
    assert.equal(resRestoreA.restored, true);
    assert.equal(resRestoreA.count, 1);
    assert.equal(fs.existsSync(backA.backupFile), false);
    assert.equal(fs.existsSync(backB.backupFile), true);

    const putA = recordedCalls.find(
      (c) =>
        c.method === "PUT" &&
        c.route === Routes.applicationGuildCommands(clientA, guildId),
    );
    assert.equal(putA.body[0].name_localizations.ja, "設定");
    assert.equal(
      putA.body[0].options[0].choices[0].name_localizations.id,
      "Ketat",
    );

    // Kegagalan REST PUT saat restore mempertahankan file backup B di disk
    const failingPutRest = {
      async put() {
        throw new Error("Discord 500 during restore");
      },
    };
    await assert.rejects(
      restoreOrClearGuildCommands(failingPutRest, clientB, guildId, {
        cacheDir: tmpDir,
      }),
      /Discord 500 during restore/,
    );
    assert.equal(
      fs.existsSync(backB.backupFile),
      true,
      "File backup wajib tetap dipertahankan bila restore PUT gagal",
    );

    // Restore berhasil pada retry setelah PUT pulih
    const resRestoreB = await restoreOrClearGuildCommands(
      rest,
      clientB,
      guildId,
      {
        cacheDir: tmpDir,
      },
    );
    assert.equal(resRestoreB.restored, true);
    assert.equal(fs.existsSync(backB.backupFile), false);

    // Skenario backup rusak (commands bukan array / JSON corrupt) ditolak fail-closed pada backup dan restore
    const fileA = getStagingBackupFile(clientA, guildId, tmpDir);
    fs.writeFileSync(
      fileA,
      JSON.stringify({
        version: 2,
        savedAt: new Date().toISOString(),
        clientId: clientA,
        guildId,
        commands: { corrupted: true },
      }),
      "utf8",
    );
    const putCountBeforeCorrupt = recordedCalls.filter(
      (c) => c.method === "PUT",
    ).length;
    await assert.rejects(
      backupGuildCommandsBeforeStaging(rest, clientA, guildId, {
        cacheDir: tmpDir,
      }),
      /wajib berupa array/,
    );
    await assert.rejects(
      restoreOrClearGuildCommands(rest, clientA, guildId, { cacheDir: tmpDir }),
      /wajib berupa array/,
    );
    assert.equal(
      recordedCalls.filter((c) => c.method === "PUT").length,
      putCountBeforeCorrupt,
      "Restore tidak boleh mengubah backup rusak menjadi body: []",
    );
    assert.equal(fs.existsSync(fileA), true);

    // Skenario JSON rusak total juga membatalkan deploy staging
    fs.writeFileSync(fileA, "{broken-json", "utf8");
    const corruptDeployHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: tmpDir,
        rest,
        env: {
          CLIENT_ID: clientA,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "true",
          DEPLOY_GUILD_ONLY: true,
        },
      },
    );
    assert.equal(
      await corruptDeployHandler.deploy(
        [{ name: "survival", description: "Story" }],
        { force: true },
      ),
      false,
    );
    assert.equal(
      recordedCalls.filter((c) => c.method === "PUT").length,
      putCountBeforeCorrupt,
    );
    fs.unlinkSync(fileA);

    // Skenario file legacy tanpa allowLegacy=true maupun file legacy v2/salah aplikasi ditolak fail-closed
    const legacyFile = getLegacyStagingBackupFile(guildId, tmpDir);
    fs.writeFileSync(
      legacyFile,
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        clientId: clientB,
        guildId,
        commands: [richApiCommandB],
      }),
      "utf8",
    );
    await assert.rejects(
      backupGuildCommandsBeforeStaging(rest, clientA, guildId, {
        cacheDir: tmpDir,
      }),
      /tanpa opsi allowLegacy=true/,
    );
    await assert.rejects(
      restoreOrClearGuildCommands(rest, clientA, guildId, { cacheDir: tmpDir }),
      /tanpa opsi allowLegacy=true/,
    );
    await assert.rejects(
      backupGuildCommandsBeforeStaging(rest, clientA, guildId, {
        cacheDir: tmpDir,
        allowLegacy: true,
      }),
      /tidak cocok dengan CLIENT_ID aktif/,
    );
    await assert.rejects(
      restoreOrClearGuildCommands(rest, clientA, guildId, {
        cacheDir: tmpDir,
        allowLegacy: true,
      }),
      /tidak cocok dengan CLIENT_ID aktif/,
    );
    assert.equal(
      recordedCalls.filter((c) => c.method === "PUT").length,
      putCountBeforeCorrupt,
    );
    assert.equal(fs.existsSync(legacyFile), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function createIsolatedRestMock(initialGuildCommandsByGuild = {}) {
  const calls = [];
  let failGuildPut = false;

  const rest = {
    async get(route, reqOptions = {}) {
      calls.push({
        method: "GET",
        route,
        query: reqOptions.query?.toString() || "",
      });
      const guildMatch = String(route).match(/\/guilds\/(\d+)\/commands$/);
      if (guildMatch) {
        const gid = guildMatch[1];
        return JSON.parse(
          JSON.stringify(initialGuildCommandsByGuild[gid] || []),
        );
      }
      return [];
    },
    async put(route, reqOptions = {}) {
      const bodyCopy = JSON.parse(JSON.stringify(reqOptions.body || []));
      calls.push({ method: "PUT", route, body: bodyCopy });
      const isGuildRoute = /\/guilds\/\d+\/commands$/.test(String(route));
      if (isGuildRoute && failGuildPut) {
        throw new Error("Simulated guild PUT failure");
      }
      return bodyCopy;
    },
  };

  return {
    rest,
    calls,
    setFailGuildPut(val) {
      failGuildPut = Boolean(val);
    },
  };
}

test("snapshot v2 mewajibkan count dan checksum serta menolak hilangnya field, downgrade versi, atau mutasi metadata", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-v2-integrity-"));
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";
  const richCmd = {
    name: "naura-guild",
    description: "Perintah guild awal",
    name_localizations: { id: "naura-id", "en-US": "naura-en" },
    description_localizations: {
      id: "Deskripsi ID",
      "en-US": "Description EN",
    },
    options: [
      {
        type: 3,
        name: "mode",
        description: "Pilih mode",
        choices: [
          {
            name: "cepat",
            name_localizations: { "en-US": "fast" },
            value: "fast",
          },
        ],
      },
    ],
  };

  try {
    const mock = createIsolatedRestMock({ [guildId]: [richCmd] });
    const backRes = await backupGuildCommandsBeforeStaging(
      mock.rest,
      clientId,
      guildId,
      {
        cacheDir: tmpDir,
      },
    );
    assert.equal(backRes.backedUp, true);
    assert.equal(backRes.count, 1);

    const baseline = JSON.parse(fs.readFileSync(backRes.backupFile, "utf8"));
    assert.equal(baseline.version, 2);
    assert.equal(baseline.count, 1);
    assert.match(baseline.checksum, /^[a-f0-9]{64}$/);

    const validParsed = validateStagingCommandBackupPayload(baseline, {
      expectedClientId: clientId,
      expectedGuildId: guildId,
    });
    assert.equal(validParsed.version, 2);
    assert.equal(validParsed.count, 1);
    assert.equal(validParsed.checksum, baseline.checksum);

    const clonePayload = () => JSON.parse(JSON.stringify(baseline));
    const mutations = [
      {
        label: "count hilang",
        mutate: (p) => {
          delete p.count;
        },
        pattern: /count valid/,
      },
      {
        label: "count berubah",
        mutate: (p) => {
          p.count = 99;
        },
        pattern: /count valid/,
      },
      {
        label: "checksum hilang",
        mutate: (p) => {
          delete p.checksum;
        },
        pattern: /checksum SHA-256 yang valid dan cocok/,
      },
      {
        label: "checksum rusak",
        mutate: (p) => {
          p.checksum = "0".repeat(64);
        },
        pattern: /checksum SHA-256 yang valid dan cocok/,
      },
      {
        label: "version dihilangkan",
        mutate: (p) => {
          delete p.version;
        },
        pattern: /wajib berversi 2/,
      },
      {
        label: "version didowngrade ke 1",
        mutate: (p) => {
          p.version = 1;
        },
        pattern: /wajib berversi 2/,
      },
      {
        label:
          "version 1 dengan checksum dihitung ulang tetap ditolak oleh validator v2",
        mutate: (p) => {
          p.version = 1;
          p.checksum = computeStagingBackupChecksum(p);
        },
        pattern: /wajib berversi 2/,
      },
      {
        label: "metadata savedAt diubah",
        mutate: (p) => {
          p.savedAt = new Date(
            Date.parse(baseline.savedAt) + 1000,
          ).toISOString();
        },
        pattern: /checksum SHA-256 yang valid dan cocok/,
      },
      {
        label: "metadata description command diubah",
        mutate: (p) => {
          p.commands[0].description = "Deskripsi diubah";
        },
        pattern: /checksum SHA-256 yang valid dan cocok/,
      },
      {
        label: "metadata lokalisasi diubah",
        mutate: (p) => {
          p.commands[0].name_localizations["en-US"] = "tampered-en";
        },
        pattern: /checksum SHA-256 yang valid dan cocok/,
      },
    ];

    for (const item of mutations) {
      const tampered = clonePayload();
      item.mutate(tampered);
      assert.throws(
        () =>
          validateStagingCommandBackupPayload(tampered, {
            expectedClientId: clientId,
            expectedGuildId: guildId,
          }),
        item.pattern,
        `Mutasi "${item.label}" harus ditolak validator v2`,
      );
    }

    const stagingHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });
    const rollbackHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: tmpDir,
        rest: mock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );

    for (const item of mutations.slice(0, 8)) {
      const tampered = clonePayload();
      item.mutate(tampered);
      fs.writeFileSync(backRes.backupFile, JSON.stringify(tampered), "utf8");
      const putCountBefore = mock.calls.filter(
        (c) => c.method === "PUT",
      ).length;

      await assert.rejects(
        backupGuildCommandsBeforeStaging(mock.rest, clientId, guildId, {
          cacheDir: tmpDir,
        }),
        item.pattern,
      );
      await assert.rejects(
        restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
          cacheDir: tmpDir,
        }),
        item.pattern,
      );
      assert.equal(
        await stagingHandler.deploy(
          [{ name: "story", description: "Prolog" }],
          { force: true },
        ),
        false,
        `Deploy staging harus gagal untuk mutasi "${item.label}"`,
      );
      assert.equal(
        await rollbackHandler.deploy([{ name: "help", description: "Help" }], {
          force: true,
          rollbackStaging: true,
        }),
        false,
        `Rollback staging harus gagal untuk mutasi "${item.label}"`,
      );
      assert.equal(
        mock.calls.filter((c) => c.method === "PUT").length,
        putCountBefore,
        `Tidak boleh ada PUT pada mutasi "${item.label}"`,
      );
      assert.equal(fs.existsSync(backRes.backupFile), true);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("snapshot legacy v1 dipisahkan secara eksplisit dan tidak menurunkan validasi snapshot v2", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-legacy-sep-"));
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";
  const legacyCmd = { name: "oldcmd", description: "Legacy guild cmd" };

  try {
    const validUnversioned = {
      savedAt: new Date().toISOString(),
      clientId,
      guildId,
      commands: [legacyCmd],
    };
    const legacyParsed = validateLegacyStagingCommandBackupPayload(
      validUnversioned,
      {
        expectedClientId: clientId,
        expectedGuildId: guildId,
      },
    );
    assert.equal(legacyParsed.isLegacy, true);
    assert.equal(legacyParsed.version, 1);
    assert.equal(legacyParsed.count, 1);

    assert.throws(
      () =>
        validateLegacyStagingCommandBackupPayload(
          { ...validUnversioned, version: 2 },
          { expectedClientId: clientId, expectedGuildId: guildId },
        ),
      /hanya menerima v1 atau tanpa versi/,
    );
    assert.throws(
      () =>
        validateLegacyStagingCommandBackupPayload(
          { ...validUnversioned, version: 1, count: 3 },
          { expectedClientId: clientId, expectedGuildId: guildId },
        ),
      /count snapshot legacy/,
    );
    assert.throws(
      () =>
        validateLegacyStagingCommandBackupPayload(
          { ...validUnversioned, version: 1, checksum: "f".repeat(64) },
          { expectedClientId: clientId, expectedGuildId: guildId },
        ),
      /Checksum pada snapshot backup legacy tidak cocok/,
    );

    const mock = createIsolatedRestMock();
    const legacyFile = getLegacyStagingBackupFile(guildId, tmpDir);
    fs.writeFileSync(legacyFile, JSON.stringify(validUnversioned), "utf8");

    await assert.rejects(
      restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
      }),
      /tanpa opsi allowLegacy=true/,
    );
    assert.equal(mock.calls.filter((c) => c.method === "PUT").length, 0);
    assert.equal(fs.existsSync(legacyFile), true);

    const restoredLegacy = await restoreOrClearGuildCommands(
      mock.rest,
      clientId,
      guildId,
      {
        cacheDir: tmpDir,
        allowLegacy: true,
      },
    );
    assert.equal(restoredLegacy.restored, true);
    assert.equal(restoredLegacy.isLegacy, true);
    assert.equal(fs.existsSync(legacyFile), false);
    assert.deepEqual(mock.calls.filter((c) => c.method === "PUT").pop().body, [
      legacyCmd,
    ]);

    // Primary v2 file tidak boleh memakai validasi legacy meskipun allowLegacy=true
    const primaryFile = getStagingBackupFile(clientId, guildId, tmpDir);
    fs.writeFileSync(primaryFile, JSON.stringify(validUnversioned), "utf8");
    const putBefore = mock.calls.filter((c) => c.method === "PUT").length;
    await assert.rejects(
      restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
        allowLegacy: true,
      }),
      /wajib berversi 2/,
    );
    await assert.rejects(
      backupGuildCommandsBeforeStaging(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
        allowLegacy: true,
      }),
      /wajib berversi 2/,
    );
    assert.equal(
      mock.calls.filter((c) => c.method === "PUT").length,
      putBefore,
    );
    assert.equal(fs.existsSync(primaryFile), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("rollback staging gagal tertutup tanpa mengirim PUT bila backup hilang, sementara jalur non-staging aman", async () => {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-missing-backup-"),
  );
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";

  try {
    const mock = createIsolatedRestMock({
      [guildId]: [{ name: "existing", description: "Existing guild cmd" }],
    });

    // Tanpa backup & tanpa izin allowEmptyClear -> fail-closed tanpa PUT []
    await assert.rejects(
      restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
      }),
      /pembersihan kosong dibatalkan fail-closed tanpa mengirim PUT/,
    );
    // rollbackStaging=true selalu fail-closed meski allowEmptyClear=true
    await assert.rejects(
      restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
        rollbackStaging: true,
        allowEmptyClear: true,
      }),
      /pembersihan kosong dibatalkan fail-closed tanpa mengirim PUT/,
    );
    assert.equal(mock.calls.filter((c) => c.method === "PUT").length, 0);

    // Jalur penuh staging -> backup dihapus -> rollback production deploy harus batal sebelum PUT global maupun PUT []
    const stagingHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });
    assert.equal(
      await stagingHandler.deploy([{ name: "story", description: "Prolog" }], {
        force: true,
      }),
      true,
    );

    const backupFile = getStagingBackupFile(clientId, guildId, tmpDir);
    assert.equal(fs.existsSync(backupFile), true);
    fs.unlinkSync(backupFile);

    const putBeforeRollback = mock.calls.filter(
      (c) => c.method === "PUT",
    ).length;
    // Jejak staging di cache tetap menolak allowEmptyClear=true
    await assert.rejects(
      restoreOrClearGuildCommands(mock.rest, clientId, guildId, {
        cacheDir: tmpDir,
        allowEmptyClear: true,
      }),
      /pembersihan kosong dibatalkan fail-closed tanpa mengirim PUT/,
    );

    const prodHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    assert.equal(
      await prodHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
      }),
      false,
    );
    assert.equal(
      mock.calls.filter((c) => c.method === "PUT").length,
      putBeforeRollback,
      "Rollback staging dengan backup hilang tidak boleh mengirim PUT global ataupun PUT []",
    );

    // Cache kosong + rollbackStaging=true -> fail-closed tanpa PUT
    const emptyCacheDir = path.join(tmpDir, "empty-cache");
    const wipedProdHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: emptyCacheDir,
        rest: mock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );
    assert.equal(
      await wipedProdHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
        rollbackStaging: true,
      }),
      false,
    );
    assert.equal(
      mock.calls.filter((c) => c.method === "PUT").length,
      putBeforeRollback,
    );

    // Cache kosong tanpa rollbackStaging -> global PUT jalan, guild tidak dikosongkan diam-diam
    assert.equal(
      await wipedProdHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
      }),
      true,
    );
    const nonRollbackPuts = mock.calls
      .filter((c) => c.method === "PUT")
      .slice(putBeforeRollback);
    assert.equal(nonRollbackPuts.length, 1);
    assert.equal(
      nonRollbackPuts[0].route,
      Routes.applicationCommands(clientId),
    );

    // Jalur normal dev -> production: jejak guild dev membersihkan guild commands secara aman
    const devCacheDir = path.join(tmpDir, "dev-cache");
    const devMock = createIsolatedRestMock();
    const devHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: devCacheDir,
      rest: devMock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "development",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    assert.equal(
      await devHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
      }),
      true,
    );
    const prodAfterDevHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: devCacheDir,
        rest: devMock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );
    assert.equal(
      await prodAfterDevHandler.deploy(
        [{ name: "help", description: "Help" }],
        { force: true },
      ),
      true,
    );
    const devProdPuts = devMock.calls.filter((c) => c.method === "PUT");
    assert.equal(devProdPuts.length, 3);
    assert.equal(devProdPuts[1].route, Routes.applicationCommands(clientId));
    assert.equal(
      devProdPuts[2].route,
      Routes.applicationGuildCommands(clientId, guildId),
    );
    assert.deepEqual(devProdPuts[2].body, []);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("deploy rollback mempertahankan backup dan status staging bila PUT restore guild gagal lalu pulih saat retry", async () => {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-restore-fail-deploy-"),
  );
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";
  const originalCmd = {
    name: "orig",
    description: "Perintah guild pra-staging",
    name_localizations: { id: "awal", "en-US": "orig" },
  };

  try {
    const mock = createIsolatedRestMock({ [guildId]: [originalCmd] });
    const stagingHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });
    assert.equal(
      await stagingHandler.deploy([{ name: "story", description: "Prolog" }], {
        force: true,
      }),
      true,
    );

    const backupFile = getStagingBackupFile(clientId, guildId, tmpDir);
    assert.equal(fs.existsSync(backupFile), true);
    const backupSnapshotBeforeFail = fs.readFileSync(backupFile, "utf8");

    mock.setFailGuildPut(true);
    const prodHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    assert.equal(
      await prodHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
      }),
      false,
    );
    assert.equal(fs.existsSync(backupFile), true);
    assert.equal(fs.readFileSync(backupFile, "utf8"), backupSnapshotBeforeFail);

    mock.setFailGuildPut(false);
    assert.equal(
      await prodHandler.deploy([{ name: "help", description: "Help" }], {
        force: true,
      }),
      true,
    );
    assert.equal(fs.existsSync(backupFile), false);
    const lastGuildRestorePut = mock.calls
      .filter(
        (c) =>
          c.method === "PUT" &&
          c.route === Routes.applicationGuildCommands(clientId, guildId),
      )
      .pop();
    assert.deepEqual(lastGuildRestorePut.body, [originalCmd]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("ketahanan deploy cache write failure sebelum/sesudah PUT staging dan sesudah PUT restore menjaga bukti staging serta backup", async () => {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-cache-writefail-"),
  );
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";
  const originalCmd = { name: "orig", description: "Command guild asli" };
  const stagingCmds = [{ name: "survival", description: "Staging prolog" }];
  const prodCmds = [{ name: "help", description: "Help" }];

  try {
    // 1. Pre-PUT cache write failure: blocker direktori di commands-deploy.json membatalkan sebelum rest.put
    const preFailDir = path.join(tmpDir, "pre-put-fail");
    fs.mkdirSync(preFailDir, { recursive: true });
    fs.mkdirSync(getDeployCachePath(preFailDir));
    const preMock = createIsolatedRestMock({ [guildId]: [originalCmd] });
    const preStagingHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: preFailDir,
        rest: preMock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "true",
          DEPLOY_GUILD_ONLY: true,
        },
      },
    );
    assert.equal(
      await preStagingHandler.deploy(stagingCmds, { force: true }),
      false,
    );
    assert.equal(
      preMock.calls.filter((c) => c.method === "PUT").length,
      0,
      "Pre-PUT deploy cache write failure tidak boleh mengirim PUT",
    );

    // 2. Post-PUT staging cache write failure: REST staging PUT berhasil, lalu deploy cache gagal ditulis -> state "active" + backup tetap ada
    const postStagingDir = path.join(tmpDir, "post-staging-fail");
    fs.mkdirSync(postStagingDir, { recursive: true });
    const deployCachePath = getDeployCachePath(postStagingDir);
    const stagingMockCalls = [];
    const postStagingRest = {
      async get() {
        return [originalCmd];
      },
      async put(route, reqOptions = {}) {
        stagingMockCalls.push({ route, body: reqOptions.body });
        if (
          route === Routes.applicationGuildCommands(clientId, guildId) &&
          Array.isArray(reqOptions.body) &&
          reqOptions.body[0]?.name === "survival"
        ) {
          fs.rmSync(deployCachePath, { force: true });
          fs.mkdirSync(deployCachePath);
        }
        return reqOptions.body;
      },
    };
    const postStagingHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: postStagingDir,
        rest: postStagingRest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "true",
          DEPLOY_GUILD_ONLY: true,
        },
      },
    );
    assert.equal(
      await postStagingHandler.deploy(stagingCmds, { force: true }),
      false,
      "Post-PUT deploy cache failure wajib gagal deterministik dan tidak boleh mengembalikan true",
    );
    const stateAfterPostFail = inspectStagingStateFile(clientId, guildId, {
      cacheDir: postStagingDir,
    });
    assert.equal(stateAfterPostFail.status, "ok");
    assert.equal(stateAfterPostFail.state.stage, "active");
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, postStagingDir)),
      true,
    );

    // Pulihkan cache path -> rollback tanpa force tetap berjalan dan memulihkan guild
    fs.rmSync(deployCachePath, { recursive: true, force: true });
    const prodHandlerPostStaging = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: postStagingDir,
        rest: postStagingRest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );
    assert.equal(await prodHandlerPostStaging.deploy(prodCmds), true);
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, postStagingDir)),
      false,
    );
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, postStagingDir)),
      false,
    );
    assert.deepEqual(stagingMockCalls[stagingMockCalls.length - 1].body, [
      originalCmd,
    ]);

    // 3. Post-restore cache write failure saat rollback: backup + status staging wajib tetap ada sampai deploy cache sukses diperbarui
    const postRestoreDir = path.join(tmpDir, "post-restore-fail");
    fs.mkdirSync(postRestoreDir, { recursive: true });
    const restoreCachePath = getDeployCachePath(postRestoreDir);
    let blockCacheOnNextGuildPut = false;
    const postRestoreCalls = [];
    const postRestoreRest = {
      async get() {
        return [originalCmd];
      },
      async put(route, reqOptions = {}) {
        postRestoreCalls.push({ route, body: reqOptions.body });
        if (
          blockCacheOnNextGuildPut &&
          route === Routes.applicationGuildCommands(clientId, guildId)
        ) {
          fs.rmSync(restoreCachePath, { force: true });
          fs.mkdirSync(restoreCachePath);
          blockCacheOnNextGuildPut = false;
        }
        return reqOptions.body;
      },
    };
    const stagingForRestore = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: postRestoreDir,
        rest: postRestoreRest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "true",
          DEPLOY_GUILD_ONLY: true,
        },
      },
    );
    assert.equal(
      await stagingForRestore.deploy(stagingCmds, { force: true }),
      true,
    );

    blockCacheOnNextGuildPut = true;
    const prodForRestore = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: postRestoreDir,
      rest: postRestoreRest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    assert.equal(await prodForRestore.deploy(prodCmds), false);
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, postRestoreDir)),
      true,
      "Backup tidak boleh dihapus sebelum deploy cache global selesai ditulis",
    );
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, postRestoreDir)),
      true,
    );

    fs.rmSync(restoreCachePath, { recursive: true, force: true });
    assert.equal(await prodForRestore.deploy(prodCmds), true);
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, postRestoreDir)),
      false,
    );
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, postRestoreDir)),
      false,
    );
    assert.equal(inspectDeployCache(postRestoreDir).status, "ok");
    assert.equal(inspectDeployCache(postRestoreDir).data.stagingActive, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("cache corrupt, cache hilang, dan cache stale dev-guild tidak pernah memicu PUT body: [] serta menolak state+backup hilang bersamaan", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-stale-corrupt-"));
  const clientId = "111222333444555666";
  const otherClientId = "999888777666555444";
  const guildId = "777888999000111222";
  const otherGuildId = "888777666555444333";
  const prodCmds = [{ name: "help", description: "Help" }];

  try {
    // 1. Deploy cache JSON rusak -> bukan missing/dev-guild, global PUT jalan tanpa PUT [] ke guild
    const corruptDir = path.join(tmpDir, "corrupt");
    fs.mkdirSync(corruptDir, { recursive: true });
    fs.writeFileSync(getDeployCachePath(corruptDir), "{broken-json", "utf8");
    assert.equal(inspectDeployCache(corruptDir).status, "corrupt");

    const corruptMock = createIsolatedRestMock();
    await assert.rejects(
      restoreOrClearGuildCommands(corruptMock.rest, clientId, guildId, {
        cacheDir: corruptDir,
        allowEmptyClear: true,
      }),
      /pembersihan kosong dibatalkan fail-closed tanpa mengirim PUT/,
    );
    const prodCorruptHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: corruptDir,
        rest: corruptMock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );
    assert.equal(await prodCorruptHandler.deploy(prodCmds), true);
    const corruptGuildPuts = corruptMock.calls.filter(
      (c) =>
        c.method === "PUT" &&
        c.route === Routes.applicationGuildCommands(clientId, guildId),
    );
    assert.equal(corruptGuildPuts.length, 0);
    assert.equal(inspectDeployCache(corruptDir).status, "ok");

    // 2. Cache stale dev-guild dari guildId lain atau clientId lain -> dilarang mengirim PUT [] ke guild target
    for (const [label, staleCache] of [
      [
        "different-guild",
        {
          signature: "stale-sig",
          clientId,
          guildId: otherGuildId,
          scope: `guild:${otherGuildId}`,
          stagingActive: false,
        },
      ],
      [
        "different-client",
        {
          signature: "stale-sig",
          clientId: otherClientId,
          guildId,
          scope: `guild:${guildId}`,
          stagingActive: false,
        },
      ],
    ]) {
      const staleDir = path.join(tmpDir, label);
      fs.mkdirSync(staleDir, { recursive: true });
      fs.writeFileSync(
        getDeployCachePath(staleDir),
        JSON.stringify(staleCache),
        "utf8",
      );
      const staleMock = createIsolatedRestMock();
      const staleHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
        cacheDir: staleDir,
        rest: staleMock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      });
      assert.equal(await staleHandler.deploy(prodCmds, { force: true }), true);
      const guildPuts = staleMock.calls.filter(
        (c) =>
          c.method === "PUT" &&
          c.route === Routes.applicationGuildCommands(clientId, guildId),
      );
      assert.equal(
        guildPuts.length,
        0,
        `Cache stale dev-guild (${label}) tidak boleh membersihkan guild target dengan PUT []`,
      );
    }

    // 3. Penanda status staging rusak + backup hilang -> gagal fail-closed sebelum global PUT maupun guild PUT
    const brokenStateDir = path.join(tmpDir, "broken-state");
    fs.mkdirSync(brokenStateDir, { recursive: true });
    fs.writeFileSync(
      getStagingStateFile(clientId, guildId, brokenStateDir),
      "{corrupt-state",
      "utf8",
    );
    const brokenStateMock = createIsolatedRestMock();
    const brokenStateHandler = new CommandHandler(
      {},
      path.join(tmpDir, "plugin"),
      {
        cacheDir: brokenStateDir,
        rest: brokenStateMock.rest,
        env: {
          CLIENT_ID: clientId,
          GUILD_ID: guildId,
          TOKEN: "fake-token",
          NODE_ENV: "production",
          PROLOGUE_STAGING_MODE: "false",
          DEPLOY_GUILD_ONLY: false,
        },
      },
    );
    assert.equal(await brokenStateHandler.deploy(prodCmds), false);
    assert.equal(
      brokenStateMock.calls.filter((c) => c.method === "PUT").length,
      0,
    );
    await assert.rejects(
      restoreOrClearGuildCommands(brokenStateMock.rest, clientId, guildId, {
        cacheDir: brokenStateDir,
        allowEmptyClear: true,
      }),
      /penanda status staging rusak\/tidak cocok dan snapshot backup hilang/,
    );

    // 4. Hilang bersamaan (status + backup tidak ada) dengan rollbackStaging: true -> pesan manual recovery tanpa PUT
    const bothMissingDir = path.join(tmpDir, "both-missing");
    await assert.rejects(
      restoreOrClearGuildCommands(brokenStateMock.rest, clientId, guildId, {
        cacheDir: bothMissingDir,
        rollbackStaging: true,
      }),
      /keadaan historis guild command pra-staging tidak dapat direkonstruksi otomatis/,
    );
    assert.equal(
      brokenStateMock.calls.filter((c) => c.method === "PUT").length,
      0,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("jaringan uncertain pada PUT staging/global/restore terpulihkan dan boot ulang normal (tanpa force) tidak melewati rollback lewat signature", async () => {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "naura-uncertain-retry-"),
  );
  const clientId = "111222333444555666";
  const guildId = "777888999000111222";
  const originalCmd = {
    name: "orig",
    description: "Perintah guild pra-staging",
    description_localizations: { id: "Perintah asli" },
  };
  const stagingCmds = [{ name: "survival", description: "Staging prolog" }];
  const prodCmds = [{ name: "help", description: "Help" }];

  try {
    let failMode = "none"; // "staging_guild_put" | "global_put" | "restore_guild_put"
    const calls = [];
    const networkMock = {
      async get(route) {
        calls.push({ method: "GET", route });
        return [originalCmd];
      },
      async put(route, reqOptions = {}) {
        const bodyCopy = JSON.parse(JSON.stringify(reqOptions.body || []));
        calls.push({ method: "PUT", route, body: bodyCopy });
        const isGlobal = route === Routes.applicationCommands(clientId);
        const isGuild =
          route === Routes.applicationGuildCommands(clientId, guildId);
        if (isGuild && failMode === "staging_guild_put") {
          throw new Error("ETIMEDOUT uncertain staging guild PUT");
        }
        if (isGlobal && failMode === "global_put") {
          throw new Error("ETIMEDOUT uncertain global PUT");
        }
        if (isGuild && failMode === "restore_guild_put") {
          throw new Error("ETIMEDOUT uncertain restore guild PUT");
        }
        return bodyCopy;
      },
    };

    const prodHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: networkMock,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    const stagingHandler = new CommandHandler({}, path.join(tmpDir, "plugin"), {
      cacheDir: tmpDir,
      rest: networkMock,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });

    // Awali dengan deploy production normal untuk mengisi commands-deploy.json dengan signature global bersih
    assert.equal(await prodHandler.deploy(prodCmds), true);
    const prodDeployCacheSnapshot = fs.readFileSync(
      getDeployCachePath(tmpDir),
      "utf8",
    );

    // 1. PUT staging mengalami network timeout uncertain -> backup & staging_put_uncertain tersimpan
    failMode = "staging_guild_put";
    assert.equal(await stagingHandler.deploy(stagingCmds), false);
    const backupFile = getStagingBackupFile(clientId, guildId, tmpDir);
    assert.equal(fs.existsSync(backupFile), true);
    const stateAfterPutErr = inspectStagingStateFile(clientId, guildId, {
      cacheDir: tmpDir,
    });
    assert.equal(stateAfterPutErr.status, "ok");
    assert.equal(stateAfterPutErr.state.stage, "staging_put_uncertain");
    assert.match(stateAfterPutErr.state.lastError, /ETIMEDOUT/);
    assert.equal(
      validateStagingStatePayload(stateAfterPutErr.state, {
        expectedClientId: clientId,
        expectedGuildId: guildId,
      }).stage,
      "staging_put_uncertain",
    );

    // Retry staging TANPA force -> wajib mengulang PUT staging memakai backup yang sama (tanpa GET ulang)
    const getCountBeforeRetry = calls.filter((c) => c.method === "GET").length;
    failMode = "none";
    assert.equal(await stagingHandler.deploy(stagingCmds), true);
    assert.equal(
      calls.filter((c) => c.method === "GET").length,
      getCountBeforeRetry,
    );
    assert.equal(
      inspectStagingStateFile(clientId, guildId, { cacheDir: tmpDir }).state
        .stage,
      "active",
    );

    // 2. Crash simulasi: andaikan commands-deploy.json tertinggal signature global lama padahal staging state + backup masih aktif!
    fs.writeFileSync(
      getDeployCachePath(tmpDir),
      prodDeployCacheSnapshot,
      "utf8",
    );

    // Rollback dengan global PUT uncertain -> tetap aman & backup masih utuh
    failMode = "global_put";
    assert.equal(
      await prodHandler.deploy(prodCmds),
      false,
      "Meski signature commands-deploy.json cocok dengan global lama, adanya penanda staging wajib menolak skip dan mencoba rollback",
    );
    assert.equal(fs.existsSync(backupFile), true);
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, tmpDir)),
      true,
    );

    // 3. Global PUT berhasil lalu guild restore PUT uncertain -> stage = restore_uncertain, backup tetap utuh
    failMode = "restore_guild_put";
    assert.equal(await prodHandler.deploy(prodCmds), false);
    assert.equal(fs.existsSync(backupFile), true);
    const stateAfterRestoreErr = inspectStagingStateFile(clientId, guildId, {
      cacheDir: tmpDir,
    });
    assert.equal(stateAfterRestoreErr.status, "ok");
    assert.equal(stateAfterRestoreErr.state.stage, "restore_uncertain");

    // 4. Boot ulang normal TANPA --deploy (force: false) setelah restore pulih -> wajib menuntaskan restore & cleanup
    failMode = "none";
    assert.equal(await prodHandler.deploy(prodCmds), true);
    assert.equal(fs.existsSync(backupFile), false);
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, tmpDir)),
      false,
    );
    const finalGuildPut = calls
      .filter(
        (c) =>
          c.method === "PUT" &&
          c.route === Routes.applicationGuildCommands(clientId, guildId),
      )
      .pop();
    assert.deepEqual(finalGuildPut.body, [originalCmd]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CommandHandler.load(true) pada PROLOGUE_STAGING_MODE hanya memuat survival, bebas global PUT, dan aman di-rollback", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-load-staging-"));
  const clientId = "111222333444555666";
  const guildId = "1453217350257082370";
  const pluginDir = path.join(tmpDir, "plugin");
  const cacheDir = path.join(tmpDir, "cache");
  const originalCmd = { name: "music", description: "Putar musik" };

  try {
    fs.mkdirSync(path.join(pluginDir, "survival"), { recursive: true });
    fs.mkdirSync(path.join(pluginDir, "fun"), { recursive: true });
    fs.writeFileSync(
      path.join(pluginDir, "survival", "survival.js"),
      [
        "module.exports = {",
        "  data: { name: 'survival', toJSON() { return { name: 'survival', description: 'Survival command' }; } },",
        "  async execute() {},",
        "};",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(pluginDir, "fun", "ping.js"),
      [
        "module.exports = {",
        "  data: { name: 'ping', toJSON() { return { name: 'ping', description: 'Ping command' }; } },",
        "  async execute() {},",
        "};",
      ].join("\n"),
      "utf8",
    );

    const mock = createIsolatedRestMock({ [guildId]: [originalCmd] });
    const mockClient = {};
    const handler = new CommandHandler(mockClient, pluginDir, {
      cacheDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "true",
        DEPLOY_GUILD_ONLY: true,
      },
    });

    const loadedAndDeployed = await handler.load(true);
    assert.equal(loadedAndDeployed, true);
    assert.equal(mockClient.commands.has("survival"), true);
    assert.equal(mockClient.commands.has("ping"), false);

    const globalPuts = mock.calls.filter(
      (c) =>
        c.method === "PUT" && c.route === Routes.applicationCommands(clientId),
    );
    assert.equal(
      globalPuts.length,
      0,
      "Staging load(true) dilarang keras memanggil PUT global",
    );
    const guildPuts = mock.calls.filter(
      (c) =>
        c.method === "PUT" &&
        c.route === Routes.applicationGuildCommands(clientId, guildId),
    );
    assert.equal(guildPuts.length, 1);
    assert.deepEqual(
      guildPuts[0].body.map((c) => c.name),
      ["survival"],
    );
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, cacheDir)),
      true,
    );
    assert.equal(
      inspectStagingStateFile(clientId, guildId, { cacheDir }).state.stage,
      "active",
    );

    // Rollback dengan CommandHandler production memulihkan guild command sebelum staging
    const prodClient = {};
    const prodHandler = new CommandHandler(prodClient, pluginDir, {
      cacheDir,
      rest: mock.rest,
      env: {
        CLIENT_ID: clientId,
        GUILD_ID: guildId,
        TOKEN: "fake-token",
        NODE_ENV: "production",
        PROLOGUE_STAGING_MODE: "false",
        DEPLOY_GUILD_ONLY: false,
      },
    });
    assert.equal(await prodHandler.load(true), true);
    assert.equal(prodClient.commands.has("survival"), true);
    assert.equal(prodClient.commands.has("ping"), true);
    const restoredGuildPut = mock.calls
      .filter(
        (c) =>
          c.method === "PUT" &&
          c.route === Routes.applicationGuildCommands(clientId, guildId),
      )
      .pop();
    assert.deepEqual(restoredGuildPut.body, [originalCmd]);
    assert.equal(
      fs.existsSync(getStagingBackupFile(clientId, guildId, cacheDir)),
      false,
    );
    assert.equal(
      fs.existsSync(getStagingStateFile(clientId, guildId, cacheDir)),
      false,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("guard fitur, languageManager, dan struktur slash /survival aman untuk batas Discord pada mode staging", async () => {
  const prevStaging = process.env.PROLOGUE_STAGING_MODE;
  const prevGuild = process.env.GUILD_ID;
  const prevDbUrl = process.env.DATABASE_URL;
  process.env.PROLOGUE_STAGING_MODE = "true";
  process.env.GUILD_ID = "1453217350257082370";
  process.env.DATABASE_URL =
    "postgresql://postgres.pzwuextkmfqphxzckvfz:secret@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres";

  try {
    const languageManager = require("../managers/languageManager");
    const features = require("./features");
    assert.equal(
      await languageManager.getUserLanguage(
        "999999999999999999",
        "1453217350257082370",
      ),
      "id",
    );
    assert.equal(
      await features.isFeatureEnabled("1453217350257082370", "survival"),
      true,
    );
    assert.equal(
      await features.isFeatureEnabled("1453217350257082370", "dashboard"),
      false,
    );

    const survivalCmd = require("../../plugin/survival/survival");
    const json = survivalCmd.data.toJSON();
    assert.equal(json.name, "survival");
    assert.ok(Array.isArray(json.options) && json.options.length <= 25);
    const profileGroup = json.options.find((opt) => opt.name === "profile");
    assert.ok(profileGroup && Array.isArray(profileGroup.options));
    assert.ok(profileGroup.options.some((sub) => sub.name === "story"));
  } finally {
    if (prevStaging === undefined) delete process.env.PROLOGUE_STAGING_MODE;
    else process.env.PROLOGUE_STAGING_MODE = prevStaging;
    if (prevGuild === undefined) delete process.env.GUILD_ID;
    else process.env.GUILD_ID = prevGuild;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  }
});
