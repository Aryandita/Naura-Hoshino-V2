"use strict";

const {
  canManageGuild,
  guildManagerStatus,
  isLoggedIn,
  isOwner,
  requireLiveGuildManager,
  requireOwner,
  guildAccessError,
} = require("./auth");

const moderatorPages = {
  "/settings": "settings.html",
  "/automod": "automod.html",
  "/welcomer": "welcomer.html",
  "/automations": "automations.html",
  "/moderation/tickets": "tickets.html",
};

const ownerPages = {
  "/admin": "admin.html",
  "/owner": "admin.html",
  "/overview": "overview.html",
  "/topology": "topology.html",
};

// tickets.html also renders self-service for signed-in members at /tickets.
const protectedDocuments = new Set([
  ...Object.values(moderatorPages),
  ...Object.values(ownerPages),
]);

function protectDashboardDocuments(req, res, next) {
  let segments;
  try {
    segments = decodeURIComponent(req.path)
      .replaceAll("\\", "/")
      .toLowerCase()
      .split("/");
  } catch {
    return res.sendStatus(400);
  }
  const normalized = segments.map((segment) =>
    segment.split(":")[0].replace(/[. ]+$/, ""),
  );
  if (normalized.some((segment) => protectedDocuments.has(segment)))
    return res.sendStatus(404);
  if (normalized.includes("transcripts")) {
    if (!/^\/transcripts\/[a-zA-Z0-9_-]+\.html$/.test(req.path))
      return res.sendStatus(404);
    req.isProtectedTranscript = true;
  }
  return next();
}

function guildCandidates(user) {
  const guilds = Array.isArray(user?.guilds) ? user.guilds : [];
  return guilds.filter(
    (guild) =>
      /^\d{17,20}$/.test(guild?.id) &&
      (guild.owner === true || canManageGuild({ guilds: [guild] }, guild.id)),
  );
}

async function firstManagedGuild(client, user) {
  // Menentukan satu titik masuk. Setiap akses halaman/API memeriksa guild target lagi.
  for (const guild of guildCandidates(user)) {
    if ((await guildManagerStatus(client, user, guild.id)) === 200)
      return guild.id;
  }
  return null;
}

async function getDashboardAccess(req, res) {
  res.set("Cache-Control", "private, no-store");
  if (!isLoggedIn(req)) return res.json({ owner: false, guildId: null });
  const client = req.app.locals.discordClient;
  const selected = req.query?.guildId;
  const guildId =
    selected === undefined
      ? await firstManagedGuild(client, req.user)
      : (await guildManagerStatus(client, req.user, selected)) === 200
        ? selected
        : null;
  return res.json({ owner: isOwner(req.user.id), guildId });
}

function privateDashboardPage(_req, res, next) {
  res.set("Cache-Control", "private, no-store");
  next();
}

async function requireModeratorPage(req, res, next) {
  if (!isLoggedIn(req)) return guildAccessError(res, 401);
  if (req.query?.guildId !== undefined)
    return requireLiveGuildManager(req, res, next);

  const guildId = await firstManagedGuild(
    req.app.locals.discordClient,
    req.user,
  );
  if (!guildId) return guildAccessError(res, 403);
  return res.redirect(req.path + "?guildId=" + encodeURIComponent(guildId));
}

function registerPrivilegedPages(app, view) {
  for (const [route, name] of Object.entries(moderatorPages)) {
    app.get(route, privateDashboardPage, requireModeratorPage, view(name));
  }
  for (const [route, name] of Object.entries(ownerPages)) {
    app.get(route, privateDashboardPage, requireOwner, view(name));
  }
}

module.exports = {
  getDashboardAccess,
  protectDashboardDocuments,
  registerPrivilegedPages,
  guildCandidates,
};
