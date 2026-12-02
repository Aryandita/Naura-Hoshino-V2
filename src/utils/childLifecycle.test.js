"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { hasChildExited } = require("./childLifecycle");

test("shutdown menunggu proses hybrid dan shard benar-benar keluar", () => {
  const dead = new Set();
  assert.equal(
    hasChildExited(
      {
        id: 1,
        thread: { process: { exitCode: null, signalCode: null, killed: true } },
      },
      dead,
    ),
    false,
  );
  assert.equal(
    hasChildExited({ id: 2, thread: { process: { threadId: 42 } } }, dead),
    false,
  );
  assert.equal(hasChildExited({ id: 3 }, dead), false);
  assert.equal(
    hasChildExited({ id: 4, thread: { process: { exitCode: 0 } } }, dead),
    true,
  );
  assert.equal(
    hasChildExited(
      { id: 5, process: { exitCode: null, signalCode: "SIGTERM" } },
      dead,
    ),
    true,
  );
  assert.equal(
    hasChildExited({ id: 6, thread: { process: { threadId: -1 } } }, dead),
    true,
  );
  dead.add(3);
  assert.equal(hasChildExited({ id: 3 }, dead), true);
});
