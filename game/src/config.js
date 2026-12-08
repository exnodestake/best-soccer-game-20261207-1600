/* Derby at Dusk — configuration.
   One place for every number that tunes the match: pitch, teams, speeds,
   stamina, ball physics, and the match clock. */

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Pitch (top-down). Goals sit on the left and right edges.
export const PITCH = {
  left: 70,
  right: 1210,
  top: 70,
  bottom: 650,
  centerX: 640,
  centerY: 360,
  goalMouthHalf: 70, // half-height of the goal mouth
  goalDepth: 26,
};

// Match clock: two halves of 45 s. `?match=N` (total seconds) overrides
// the length for quick tests; halves split it evenly.
export const HALF_SECONDS = 45;
export const HALFTIME_SECONDS = 3;
export const GOAL_CELEBRATION_SECONDS = 2.5;
export const KICKOFF_SECONDS = 1.0;

export const TEAM = {
  HOME: { name: 'Ember', short: 'EMB', shirt: '#f2a71b', trim: '#7a4d00', shorts: '#3b2f2f' },
  AWAY: { name: 'Teal', short: 'TEA', shirt: '#17b8a6', trim: '#0b5f56', shorts: '#123a3a' },
};

// 5v5: one keeper, two defenders, two forwards.
export const ROLES = ['GK', 'DF', 'DF', 'FW', 'FW'];
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;

export const SPEED = {
  base: 168, // px/s jogging
  sprint: 238, // px/s while Shift is held (drains stamina)
  dribble: 0.92, // multiplier while carrying the ball
  minStaminaFactor: 0.72, // slowest an exhausted player runs
};

export const STAMINA = {
  max: 100,
  drain: 30, // per second of sprinting
  regen: 16, // per second while not sprinting
  sprintMin: 8, // need at least this much to start a sprint
};

export const BALL = {
  passSpeed: 430,
  shotSpeed: 640,
  maxSpeed: 720,
  friction: 300, // px/s^2 while rolling
  trapRadius: 24, // how close a player must be to trap a free ball
  trapMaxSpeed: 640, // balls faster than this cannot be trapped
  shotRise: 210, // initial vertical speed of a shot (px/s)
  gravity: 520, // px/s^2 pulling the ball back down
  airTrapMaxZ: 8, // ball must be this low to be trapped
};

export const AI = {
  thinkEvery: 0.15, // seconds between AI decisions
  pressDistance: 150, // defenders chase the carrier inside this range
  shootDistance: 300, // AI shoots inside this range of the goal
  passUnderPressure: 42, // AI passes when a marker is this close
  keeperRush: 90, // keeper rushes a loose ball this close to goal
  keeperCatch: 0.72, // keeper catch probability on a shot in range
  keeperSaveRadius: 30,
};
