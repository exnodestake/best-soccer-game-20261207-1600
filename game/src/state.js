/* Derby at Dusk — match state.
   Owns the players, the ball, the score, the clock, and the phase machine
   (kickoff -> play -> goal -> kickoff ... halftime ... full-time). */

import {
  PITCH, TEAM, ROLES, PLAYER_RADIUS, HALF_SECONDS, HALFTIME_SECONDS,
  GOAL_CELEBRATION_SECONDS, KICKOFF_SECONDS, STAMINA,
} from './config.js';

let nextPlayerId = 1;

export function makePlayer(team, role, number) {
  return {
    id: nextPlayerId++,
    team, // 'HOME' | 'AWAY'
    role, // 'GK' | 'DF' | 'FW'
    number,
    x: 0, y: 0,
    hx: 0, hy: 0, // home (formation) position, recomputed per half
    vx: 0, vy: 0,
    faceX: 1, faceY: 0, // facing direction (unit-ish)
    stamina: STAMINA.max,
    sprinting: false,
    kickCooldown: 0,
    tackleTimer: 0, // time spent pressed against the ball carrier
    tackleImmunity: 0.8, // brief shield after winning the ball
    aiTarget: null, // {x, y} the AI is running toward
    aiAction: null, // 'shoot' | 'pass' queued by the AI
    aiThink: Math.random() * 0.15,
  };
}

// Formation spots for a team attacking to the right (positive x).
// x is measured from the pitch's left edge; mirrored for the other side.
function formationSpots() {
  const cx = PITCH.centerX;
  return [
    { x: PITCH.left + 34, y: PITCH.centerY }, // GK
    { x: PITCH.left + 185, y: PITCH.centerY - 115 }, // DF
    { x: PITCH.left + 185, y: PITCH.centerY + 115 }, // DF
    { x: PITCH.left + 360, y: PITCH.centerY - 70 }, // FW
    { x: PITCH.left + 360, y: PITCH.centerY + 70 }, // FW
  ];
}

function mirrorX(x) {
  return PITCH.left + PITCH.right - x;
}

export function createMatch(totalSeconds) {
  const players = [];
  for (const team of ['HOME', 'AWAY']) {
    ROLES.forEach((role, i) => players.push(makePlayer(team, role, i + 1)));
  }
  const match = {
    players,
    ball: { x: PITCH.centerX, y: PITCH.centerY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null },
    score: { HOME: 0, AWAY: 0 },
    half: 1,
    halfLength: (totalSeconds || HALF_SECONDS * 2) / 2,
    clock: 0, // seconds played inside the current half
    phase: 'kickoff', // kickoff | play | goal | halftime | fulltime
    phaseTimer: KICKOFF_SECONDS,
    kickoffTeam: 'HOME',
    goalInfo: null, // {team, scorer} while celebrating a goal
    winner: null, // 'HOME' | 'AWAY' | 'DRAW' at full-time
    controlledId: null, // player the human controls
    switchCooldown: 0,
    crowdExcite: 0, // 0..1, drives the crowd bounce
    goalFlash: 0,
    events: [], // short log for the test hook: {t, kind, detail}
  };
  placeForKickoff(match, 'HOME');
  return match;
}

function attackSign(match, team) {
  // HOME attacks right in half 1, left in half 2; AWAY the opposite.
  const homeRight = match.half === 1;
  if (team === 'HOME') return homeRight ? 1 : -1;
  return homeRight ? -1 : 1;
}

function teamSpots(match, team) {
  const spots = formationSpots();
  const sign = attackSign(match, team);
  return spots.map((s) => ({
    x: sign === 1 ? s.x : mirrorX(s.x),
    y: s.y,
  }));
}

export function placeForKickoff(match, kickoffTeam) {
  match.kickoffTeam = kickoffTeam;
  for (const team of ['HOME', 'AWAY']) {
    const spots = teamSpots(match, team);
    const teamPlayers = match.players.filter((p) => p.team === team);
    teamPlayers.forEach((p, i) => {
      p.hx = spots[i].x;
      p.hy = spots[i].y;
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0; p.vy = 0;
      p.stamina = Math.max(p.stamina, 60);
      p.kickCooldown = 0;
      p.aiTarget = null;
      p.aiAction = null;
    });
  }
  // Kickoff taker stands just behind the ball.
  const taker = match.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  const sign = attackSign(match, kickoffTeam);
  taker.x = PITCH.centerX - sign * 26;
  taker.y = PITCH.centerY;
  taker.faceX = sign; taker.faceY = 0;
  match.ball.x = PITCH.centerX;
  match.ball.y = PITCH.centerY;
  match.ball.vx = 0; match.ball.vy = 0; match.ball.z = 0; match.ball.vz = 0;
  match.ball.owner = taker;
  match.ball.lastTouch = taker;
  match.controlledId = taker.id;
  match.phase = 'kickoff';
  match.phaseTimer = KICKOFF_SECONDS;
}

export function teamOf(match, id) {
  return match.players.find((p) => p.id === id);
}

export function controlledPlayer(match) {
  return teamOf(match, match.controlledId);
}

export function ballOwner(match) {
  return match.ball.owner;
}

export function goalCenterX(match, team) {
  // x of the goal a team defends.
  const homeRight = match.half === 1;
  if (team === 'HOME') return homeRight ? PITCH.right : PITCH.left;
  return homeRight ? PITCH.left : PITCH.right;
}

export function attackGoalX(match, team) {
  return goalCenterX(match, team === 'HOME' ? 'AWAY' : 'HOME');
}

export function logEvent(match, kind, detail) {
  match.events.push({ t: match.clock, half: match.half, kind, detail });
  if (match.events.length > 40) match.events.shift();
}

export function scoreGoal(match, team, scorer) {
  match.score[team] += 1;
  match.goalInfo = { team, scorer: scorer ? scorer.number : null };
  match.phase = 'goal';
  match.phaseTimer = GOAL_CELEBRATION_SECONDS;
  match.crowdExcite = 1;
  match.goalFlash = 1;
  match.ball.vx = 0; match.ball.vy = 0; match.ball.vz = 0; match.ball.z = 0;
  logEvent(match, 'goal', team + ' ' + match.score.HOME + '-' + match.score.AWAY);
}

export function endHalf(match) {
  if (match.half === 1) {
    match.half = 2;
    match.clock = 0;
    match.phase = 'halftime';
    match.phaseTimer = HALFTIME_SECONDS;
    logEvent(match, 'halftime', match.score.HOME + '-' + match.score.AWAY);
  } else {
    match.phase = 'fulltime';
    match.phaseTimer = 0;
    match.winner = match.score.HOME > match.score.AWAY ? 'HOME'
      : match.score.AWAY > match.score.HOME ? 'AWAY' : 'DRAW';
    logEvent(match, 'fulltime', match.score.HOME + '-' + match.score.AWAY + ' ' + match.winner);
  }
}

export function afterGoalKickoff(match) {
  // The team that conceded kicks off.
  const conceded = match.goalInfo.team === 'HOME' ? 'AWAY' : 'HOME';
  match.goalInfo = null;
  placeForKickoff(match, conceded);
}

export function afterHalftimeKickoff(match) {
  // The team that did not kick off the match kicks off half 2.
  placeForKickoff(match, 'AWAY');
}

export function teamName(team) {
  return TEAM[team].name;
}

export function clockText(match) {
  const total = match.half === 1
    ? match.clock
    : match.halfLength + match.clock;
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
