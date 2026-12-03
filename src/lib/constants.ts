export const GAME_NAME = "Fathom";
export const ROUNDS_PER_DIVE = 7;
export const PREVIEW_MS = 3000;
export const ANSWER_MS = 25000;
export const SERVER_GRACE_MS = 1000; // latency allowance on deadlines
export const MAX_ANSWER_CHARS = 256;
export const METRES_PER_POINT = 10;
export const MAX_SCORE = 700;
export const EPOCH_DATE = "2026-12-01"; // Dive #1 (in GAME_TZ)
export const GAME_TZ = "America/New_York"; // daily board resets at local midnight here (DST aware)
export const SUBMIT_TIMEOUT_MS = 5000; // client shows "signal lost" after this
export const MIN_PERCENTILE_SAMPLE = 10; // hide percentile below this many official scores
export const SHARE_ICON = "🪼"; // mascot emoji in share text

// Rarity engine tuning
export const RARITY_ALPHA = 0.75;
export const RARITY_K = 150;
export const COUNTED_PER_PLAYER_PER_DAY = 200;
export const ENDLESS_SNAPSHOT_MAX_AGE_MS = 60 * 60 * 1000;
export const ENDLESS_RECENT_LIMIT = 21;
