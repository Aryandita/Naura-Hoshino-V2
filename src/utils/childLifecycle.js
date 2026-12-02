"use strict";

/** Anggap worker selesai hanya setelah ada bukti proses atau thread keluar. */
function hasChildExited(child, deadChildren) {
  if (deadChildren.has(child.id)) return true;
  const process = child.thread?.process || child.process || child.worker;
  if (!process) return false;
  return (
    typeof process.exitCode === "number" ||
    (typeof process.signalCode === "string" && process.signalCode.length > 0) ||
    process.threadId === -1
  );
}

module.exports = { hasChildExited };
