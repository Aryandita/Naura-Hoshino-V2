"use strict";

// Emoji downloader, utilitas (anime, film, cuaca), kontrol musik, pencapaian,
// minigame lokasi, clan, gacha, dan cerita.

const { getCustomEmoji, resolveSlot } = require("./customEmojis");

module.exports = {
  // --- Downloader ---
  tiktok: "<:TikTok:1532358959460253890>",
  instagram: "<:Instagram:1532358955165024256>",
  twitter: "<:X_:1532358957048401950>",
  facebook: "<:Facebook:1532358953344700437>",
  threads: "<:Threads:1532358951528562860>",
  download: "<a:download:1525035127611064431>",
  camera_with_flash: resolveSlot("media_camera", "📸"),
  clapper: getCustomEmoji("media_movie"),
  music_note: "<:NauraMusic:1569828741473902755>",
  bird: resolveSlot("media_bird", "🐦"),
  pushpin: resolveSlot("ui_pin", "📌"),
  robot: resolveSlot("ai_robot", "🤖"),
  thread: resolveSlot("media_thread", "🧵"),
  globe_with_meridians: "<:web:1492712301986447511>",
  tv: resolveSlot("media_tv", "📺"),
  ui_link: resolveSlot("ui_link", "🔗"),
  link: resolveSlot("ui_link", "🔗"),

  // --- Utility Commands (Anime, Movie, Weather) ---
  anime_search: resolveSlot("ui_search", "🔍"),
  anime_rating: "<a:rate:1525032352793890896>",
  anime_type: "<a:SpinningBook:1492696903069208627>",
  anime_episodes: "<a:clock:1492712296697298954>",
  anime_status: "<a:information:1499384250221199360>",
  anime_genres: getCustomEmoji("media_movie"),
  anime_age_rating: "<:web:1492712301986447511>",
  movie_search: resolveSlot("ui_search", "🔍"),
  movie_director: getCustomEmoji("media_movie"),
  movie_actors: getCustomEmoji("media_movie"),
  movie_rating: "<a:rate:1525032352793890896>",
  movie_runtime: "<a:clock:1492712296697298954>",
  movie_awards: "<a:gold:1492731787137519666>",
  weather_temp: "<:temp:1525032365229998080>",
  weather_humidity: "<a:humidity:1525033136323301376>",
  weather_wind: "<a:wind:1525032360322535484>",
  weather_temp_max: "<:temp:1525032365229998080>",
  weather_temp_min: "<:temp:1525032365229998080>",
  weather_sunny: "<a:sunmove:1500705371134889995>",
  weather_mainly_clear: "<a:sunmove:1500705371134889995>",
  weather_cloudy: "<a:summer:1500721239054876802>",
  weather_overcast: "<a:summer:1500721239054876802>",
  weather_fog: "<a:wind:1525032360322535484>",
  weather_rain: "<a:255591blueumbrella:1523226263844556882>",
  weather_snow: "<a:6960snowfall:1523226262183612436>",
  weather_thunder: "<a:thunder:1525032363225125046>",

  // --- Music Controls & Info ---
  nowplaying: "<a:DiscSpinner1:1492696912145678488>",
  progressDot: "<:DotMusic:1488166056768835596>",
  progressLineBefore: "<:AfterDot:1488166236004159509>",
  progressLineAfter: "<:BeforeDot:1488166108081950882>",
  favorite: "<a:SpinHeart:1492696848643915796>",
  filter: resolveSlot("music_filter", "🎛️"),
  musicListener: resolveSlot("music_headphones", getCustomEmoji("ai_voice")),
  musicArtist: resolveSlot("voice_stage", getCustomEmoji("naura_chirping")),
  musicPlayPause: resolveSlot("music_playpause", getCustomEmoji("music_play")),
  musicSkip: getCustomEmoji("music_skip"),
  musicStop: resolveSlot("music_stop", getCustomEmoji("music_pause")),
  musicLoop: resolveSlot("music_loop", getCustomEmoji("ui_refresh")),
  musicVolDown: resolveSlot("music_vol_down", "🔉"),
  musicVolUp: resolveSlot("music_vol_up", "🔊"),
  musicAutoplay: resolveSlot("music_autoplay", "♾️"),
  musicLyrics: resolveSlot("music_lyrics", "🎤"),
  musicShuffle: resolveSlot("music_shuffle", "🔀"),
  music247: "<a:Moon:1492696850602524682>",
  radio: getCustomEmoji("music_disc"),
  speaker: resolveSlot("music_bass", "🔊"),
  mute: getCustomEmoji("mod_mute"),
  mic: getCustomEmoji("ai_voice"),
  soundboard: resolveSlot("music_lyrics", "🎤"),
  music_hq: resolveSlot("music_lyrics", "🎤"),
  audio_wave: "<a:DiscSpinner1:1492696912145678488>",
  music_filter: resolveSlot("music_filter", "🎛️"),
  music_equalizer: resolveSlot("music_filter", "🎛️"),
  music_record: getCustomEmoji("music_disc"),
  audio_stereo: resolveSlot("music_headphones", getCustomEmoji("ai_voice")),
  sound_bell: resolveSlot("ui_bell", "🔔"),

  // --- Music Filters (DSP) ---
  normal: getCustomEmoji("music_disc"),
  bassboost: getCustomEmoji("music_bass"),
  nightcore: "<:NightCore:1493476329658515497>",
  vaporwave: "<:vaporwave:1493478233448910878>",

  // --- Music Sources ---
  spotify: "<:Spotify:1500311186736939008>",
  youtube: "<a:Youtube:1500310258709434448>",
  soundcloud: "<:SoundCloud:1500310263247671347>",

  // --- Quest ---
  quest_star: "<a:gold:1492731787137519666>",
  quest_clock: "<a:clock:1492712296697298954>",

  // --- Achievements & Titles ---
  achievement_badge: "<:1000460336:1492712280650158290>",
  achievement_locked: "<a:1000460273:1492696909486362674>",
  achievement_unlocked: resolveSlot("ui_medal_gold", "🥇"),

  // --- Location Minigames ---
  fishing_net: resolveSlot("rpg_fishing_net", "🎣"),
  fish_rare: resolveSlot("rpg_fish_rare", "🐡"),
  fish_legendary: resolveSlot("rpg_fish_legendary", "🦈"),
  wood_oak: "<:log:1500712657307832371>",
  wood_mahogany: resolveSlot("rpg_pine", "🌲"),
  ore_gold: resolveSlot("tier_gold_dot", "🟡"),
  ore_ruby: resolveSlot("tier_red_dot", "🔴"),

  // --- Guild & Co-op ---
  guild_banner: resolveSlot("rpg_guild_banner", "🎌"),
  guild_shield: "<:shield:1523223839280988231>",

  // --- Gacha ---
  gacha_pull: "<:Slots:1484706033841737868>",
  gacha_legendary: "<a:Sparkle:1492696861440610324>",

  // --- Story Quest ---
  story_scroll: "<a:SpinningBook:1492696903069208627>",
  story_book: "<a:Book:1492696918219034714>",
};
