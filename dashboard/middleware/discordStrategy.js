"use strict";

const {
  Strategy: OAuth2Strategy,
  InternalOAuthError,
} = require("passport-oauth2");

function sanitizeProfile(profile) {
  if (!profile || typeof profile !== "object") return false;
  const safeProfile = { ...profile };
  delete safeProfile.accessToken;
  delete safeProfile.refreshToken;
  return safeProfile;
}

class DiscordStrategy extends OAuth2Strategy {
  constructor(options, verify) {
    super(
      {
        authorizationURL: "https://discord.com/api/oauth2/authorize",
        tokenURL: "https://discord.com/api/oauth2/token",
        scopeSeparator: " ",
        ...options,
      },
      verify,
    );
    this.name = "discord";
    this._oauth2.useAuthorizationHeaderforGET(true);
  }

  userProfile(accessToken, done) {
    const get = (resource) =>
      new Promise((resolve, reject) => {
        this._oauth2.get(
          `https://discord.com/api/v10${resource}`,
          accessToken,
          (error, body) => {
            if (error)
              return reject(
                new InternalOAuthError("Gagal mengambil profil Discord", error),
              );
            try {
              resolve(JSON.parse(body));
            } catch (parseError) {
              reject(parseError);
            }
          },
        );
      });
    (async () => {
      const profile = await get("/users/@me");
      if (
        !profile ||
        typeof profile !== "object" ||
        Array.isArray(profile) ||
        !profile.id
      ) {
        throw new Error("Profil Discord tidak valid");
      }
      delete profile.accessToken;
      delete profile.refreshToken;
      if (this._scope?.includes("guilds")) {
        const guilds = await get("/users/@me/guilds");
        if (!Array.isArray(guilds))
          throw new Error("Daftar guild Discord tidak valid");
        profile.guilds = guilds;
      }
      profile.provider = "discord";
      profile.fetchedAt = new Date();
      return profile;
    })().then((profile) => done(null, profile), done);
  }
}

module.exports = DiscordStrategy;
module.exports.sanitizeProfile = sanitizeProfile;
