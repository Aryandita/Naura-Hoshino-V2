"use strict";

/** Event guild tanpa identitas tujuan tidak boleh disiarkan ke semua pengguna. */
function emitGuildEvent(io, event, data) {
  if (
    !data ||
    typeof data.guildId !== "string" ||
    !/^\d{17,20}$/.test(data.guildId)
  )
    return false;
  io.to(data.guildId).emit(event, data);
  return true;
}

module.exports = { emitGuildEvent };
