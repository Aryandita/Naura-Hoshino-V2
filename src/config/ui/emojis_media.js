"use strict";

// Emoji downloader, utilitas (anime, film, cuaca), kontrol musik, pencapaian,
// minigame lokasi, clan, gacha, dan cerita.

const { getCustomEmoji, resolveSlot } = require("./customEmojis");

module.exports = {
  // --- Downloader & Platform Third-Party (Tema Naura) ---
  tiktok: getCustomEmoji("brand_tiktok"),
  instagram: getCustomEmoji("brand_instagram"),
  twitter: getCustomEmoji("brand_x"),
  facebook: getCustomEmoji("brand_facebook"),
  threads: getCustomEmoji("brand_threads"),
  download: getCustomEmoji("dl_cobalt"),
  camera_with_flash: resolveSlot("media_camera", "📸"),
  clapper: getCustomEmoji("media_movie"),
  music_note: getCustomEmoji("naura_music"),
  bird: resolveSlot("media_bird", "🐦"),
  pushpin: resolveSlot("ui_pin", "📌"),
  robot: resolveSlot("ai_robot", "🤖"),
  thread: resolveSlot("media_thread", "🧵"),
  globe_with_meridians: getCustomEmoji("naura_lang"),
  tv: resolveSlot("media_tv", "📺"),
  ui_link: resolveSlot("ui_link", "🔗"),
  link: resolveSlot("ui_link", "🔗"),

  // --- Utility Commands (Anime, Movie, Weather) ---
  anime_search: resolveSlot("ui_search", "🔍"),
  anime_rating: getCustomEmoji("ui_star"),
  anime_type: getCustomEmoji("edu_word"),
  anime_episodes: getCustomEmoji("ui_alarm"),
  anime_status: getCustomEmoji("ui_info"),
  anime_genres: getCustomEmoji("media_movie"),
  anime_age_rating: getCustomEmoji("naura_lang"),
  movie_genres: getCustomEmoji("media_movie"),
  movie_search: resolveSlot("ui_search", "🔍"),
  movie_director: getCustomEmoji("media_movie"),
  movie_actors: getCustomEmoji("media_movie"),
  movie_rating: getCustomEmoji("ui_star"),
  movie_runtime: getCustomEmoji("ui_alarm"),
  movie_awards: getCustomEmoji("ui_trophy"),
  weather_temp: getCustomEmoji("weather_temp"),
  weather_humidity: resolveSlot("rpg_droplet", "💧"),
  weather_wind: getCustomEmoji("weather_wind"),
  weather_temp_max: getCustomEmoji("weather_temp"),
  weather_temp_min: getCustomEmoji("weather_temp"),
  weather_sunny: getCustomEmoji("weather_sun"),
  weather_mainly_clear: getCustomEmoji("weather_sun"),
  weather_cloudy: getCustomEmoji("season_winter"),
  weather_overcast: getCustomEmoji("season_winter"),
  weather_fog: getCustomEmoji("weather_wind"),
  weather_rain: getCustomEmoji("weather_rain"),
  weather_drizzle: getCustomEmoji("weather_rain"),
  weather_heat: getCustomEmoji("ui_fire"),
  weather_snow: getCustomEmoji("weather_snow"),
  weather_thunder: getCustomEmoji("weather_thunder"),
  weather_storm: getCustomEmoji("weather_thunder"),

  // --- Music Controls & Info ---
  nowplaying: getCustomEmoji("music_disc"),
  progressDot: getCustomEmoji("ui_bar_dot"),
  progressLineBefore: getCustomEmoji("ui_bar_filled"),
  progressLineAfter: getCustomEmoji("ui_bar_empty"),
  favorite: getCustomEmoji("ui_heart"),
  filter: resolveSlot("music_filter", "🎛️"),
  musicListener: resolveSlot("music_headphones", getCustomEmoji("ai_voice")),
  musicArtist: resolveSlot("voice_stage", getCustomEmoji("ai_voice")),
  musicPlayPause: resolveSlot("music_playpause", getCustomEmoji("music_play")),
  musicSkip: getCustomEmoji("music_skip"),
  musicStop: resolveSlot("music_stop", getCustomEmoji("music_pause")),
  musicLoop: resolveSlot("music_loop", getCustomEmoji("ui_refresh")),
  musicVolDown: resolveSlot("music_vol_down", "🔉"),
  musicVolUp: resolveSlot("music_vol_up", "🔊"),
  musicAutoplay: resolveSlot("music_autoplay", "♾️"),
  musicLyrics: resolveSlot("music_lyrics", "🎤"),
  musicShuffle: resolveSlot("music_shuffle", "🔀"),
  music247: getCustomEmoji("time_moon"),
  radio: getCustomEmoji("music_disc"),
  speaker: resolveSlot("music_bass", "🔊"),
  mute: getCustomEmoji("mod_mute"),
  mic: getCustomEmoji("ai_voice"),
  soundboard: resolveSlot("music_lyrics", "🎤"),
  music_hq: resolveSlot("music_lyrics", "🎤"),
  audio_wave: getCustomEmoji("music_disc"),
  music_filter: resolveSlot("music_filter", "🎛️"),
  music_equalizer: resolveSlot("music_filter", "🎛️"),
  music_record: getCustomEmoji("music_disc"),
  audio_stereo: resolveSlot("music_headphones", getCustomEmoji("ai_voice")),
  sound_bell: resolveSlot("ui_bell", "🔔"),

  // --- Music Filters (DSP) ---
  normal: getCustomEmoji("music_disc"),
  bassboost: getCustomEmoji("music_bass"),
  nightcore: getCustomEmoji("dsp_nightcore"),
  vaporwave: getCustomEmoji("dsp_vaporwave"),

  // --- Music Sources (Third-Party Brands Tema Naura) ---
  spotify: getCustomEmoji("brand_spotify"),
  youtube: getCustomEmoji("brand_youtube"),
  soundcloud: getCustomEmoji("brand_soundcloud"),

  // --- Quest ---
  quest_star: getCustomEmoji("ui_star"),
  quest_clock: getCustomEmoji("ui_alarm"),

  // --- Achievements & Titles ---
  achievement_badge: getCustomEmoji("ui_medal_gold"),
  achievement_locked: getCustomEmoji("mod_lock"),
  achievement_unlocked: resolveSlot("ui_medal_gold", "🥇"),

  // --- Location Minigames ---
  fishing_net: resolveSlot("rpg_fishing_net", "🎣"),
  fish_rare: resolveSlot("rpg_fish_rare", "🐡"),
  fish_legendary: resolveSlot("rpg_fish_legendary", "🦈"),
  wood_oak: getCustomEmoji("rpg_log"),
  wood_mahogany: resolveSlot("rpg_pine", "🌲"),
  ore_gold: resolveSlot("tier_gold_dot", "🟡"),
  ore_ruby: resolveSlot("tier_red_dot", "🔴"),

  // --- Guild & Co-op ---
  guild_banner: resolveSlot("rpg_guild_banner", "🎌"),
  guild_shield: getCustomEmoji("mod_shield"),

  // --- Gacha ---
  gacha_pull: getCustomEmoji("arcade_hub"),
  gacha_legendary: getCustomEmoji("ai_sparkle"),

  // --- Story Quest ---
  story_scroll: getCustomEmoji("rpg_scroll"),
  story_book: getCustomEmoji("edu_word"),
};
