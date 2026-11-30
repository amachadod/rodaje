// The shot vocabulary. A scene can use exactly ONE camera move from this list, and the code (not the AI) writes the
// movement sentence, so a prompt can never ask a video model for two moves at once.

export const FRAMINGS = ["extreme close-up", "close-up", "medium close-up", "medium", "wide"];

export const SPEEDS = { slow: "slow, steady and smooth", medium: "smooth and even", fast: "quick and decisive" };

export const MOVES = {
  "static": "the camera does not move; it stays locked on a tripod",
  "dolly in": "the camera travels straight toward the subject on a smooth track, without turning",
  "dolly out": "the camera travels straight back away from the subject on a smooth track, without turning",
  "pan left": "the camera turns to the left from a fixed position, without moving sideways",
  "pan right": "the camera turns to the right from a fixed position, without moving sideways",
  "tilt up": "the camera tilts upward from a fixed position, without moving",
  "tilt down": "the camera tilts downward from a fixed position, without moving",
  "pedestal up": "the whole camera rises vertically in a straight line, keeping the lens level",
  "pedestal down": "the whole camera lowers vertically in a straight line, keeping the lens level",
  "slider left": "the camera slides sideways to the left on a slider, keeping the lens pointed the same way, so the background shifts behind the subject",
  "slider right": "the camera slides sideways to the right on a slider, keeping the lens pointed the same way, so the background shifts behind the subject",
  "orbit": "the camera circles around the subject at a constant distance, keeping the subject centred",
  "crash zoom": "the lens zooms in extremely fast while the camera stays in place",
  "handheld follow": "the camera follows the subject at a steady pace with light, natural handheld motion",
};

// Camera language is not allowed in the description of what happens in the scene. It belongs in the camera field.
export const CAMERA_WORDS = /\b(zoom\w*|dolly\w*|orbit\w*|crane|slider|pedestal|whip[- ]pan|push[- ]in|pull[- ]out|tracking shot|camera\s+(moves?|turns?|rises?|follows?|circles?|pans?|tilts?|slides?|zooms?)|(pan|tilt)(s|ning|ned)?\s+(left|right|up|down|across))\b/i;
