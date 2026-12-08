/* Derby at Dusk — ball physics and set pieces.
   Rolling, friction, shots that rise, trapping, passing, goals, and
   keeping players inside the pitch and out of each other. */

import { PITCH, BALL, PLAYER_RADIUS, BALL_RADIUS, AI } from './config.js';
import { goalCenterX, scoreGoal, logEvent } from './state.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function passBall(match, from, tx, ty) {
  const ball = match.ball;
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.passSpeed, 260 + d * 0.55);
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 0; ball.vz = 0;
  ball.lastTouch = from;
  from.kickCooldown = 0.25;
  logEvent(match, 'pass', from.team + '#' + from.number);
}

export function shootBall(match, from, tx, ty) {
  const ball = match.ball;
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * BALL.shotSpeed;
  ball.vy = (dy / d) * BALL.shotSpeed;
  ball.z = 0;
  ball.vz = BALL.shotRise;
  ball.lastTouch = from;
  from.kickCooldown = 0.35;
  logEvent(match, 'shot', from.team + '#' + from.number);
}

// The keeper dives at a shot heading for his goal. Returns true if saved.
function keeperSave(match, keeper) {
  const ball = match.ball;
  if (ball.owner) return false;
  const goalX = goalCenterX(match, keeper.team);
  const headingToGoal = (goalX < PITCH.centerX && ball.vx < -60)
    || (goalX > PITCH.centerX && ball.vx > 60);
  if (!headingToGoal) return false;
  const d = dist(ball.x, ball.y, keeper.x, keeper.y);
  if (d > AI.keeperSaveRadius + 26 || ball.z > 20) return false;
  if (Math.random() > AI.keeperCatch) return false;
  ball.owner = keeper;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.lastTouch = keeper;
  keeper.kickCooldown = 0.4;
  logEvent(match, 'save', keeper.team + ' keeper');
  return true;
}

function tryTrap(match, player) {
  const ball = match.ball;
  if (ball.owner) return;
  if (ball.z > BALL.airTrapMaxZ) return;
  const speed = ballSpeed(ball);
  if (speed > BALL.trapMaxSpeed) return;
  if (dist(ball.x, ball.y, player.x, player.y) > BALL.trapRadius + 6) return;
  // A hard shot cannot be trapped by anyone — only a keeper's dive
  // (keeperSave) stops one. Otherwise the keeper would catch every shot
  // twice over (save + trap) and nobody could ever score.
  if (speed > 480) return;
  ball.owner = player;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.lastTouch = player;
  player.tackleImmunity = 0.7; // a beat to turn before anyone can poke it away
}

function stepBall(match, dt) {
  const ball = match.ball;
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner.
    const o = ball.owner;
    const fx = o.faceX, fy = o.faceY;
    ball.x = o.x + fx * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.y = o.y + fy * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.z = 0; ball.vz = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= BALL.gravity * dt;
  if (ball.z < 0) { ball.z = 0; ball.vz = 0; }
  const speed = ballSpeed(ball);
  if (speed > 0) {
    const dec = BALL.friction * dt;
    const ns = Math.max(0, speed - dec);
    ball.vx = (ball.vx / speed) * ns;
    ball.vy = (ball.vy / speed) * ns;
  }
  // Top and bottom walls always bounce.
  if (ball.y < PITCH.top + BALL_RADIUS) { ball.y = PITCH.top + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.bottom - BALL_RADIUS) { ball.y = PITCH.bottom - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.55; }
  // Left / right: a goal if inside the mouth, otherwise bounce.
  // Goals only count while the match is live — during the celebration the
  // ball sits past the line and must not score again every frame.
  const inMouth = Math.abs(ball.y - PITCH.centerY) < PITCH.goalMouthHalf;
  if (ball.x < PITCH.left + BALL_RADIUS) {
    if (inMouth && ball.z < 26 && match.phase === 'play') {
      scoreGoal(match, goalScorerTeam(match, 'left'), ball.lastTouch);
      return;
    }
    ball.x = PITCH.left + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.right - BALL_RADIUS) {
    if (inMouth && ball.z < 26 && match.phase === 'play') {
      scoreGoal(match, goalScorerTeam(match, 'right'), ball.lastTouch);
      return;
    }
    ball.x = PITCH.right - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
}

// Which team scores when the ball crosses the given goal line?
// Left line is defended by the team whose goal is on the left this half.
function goalScorerTeam(match, side) {
  const homeDefendsLeft = match.half === 1;
  if (side === 'left') return homeDefendsLeft ? 'AWAY' : 'HOME';
  return homeDefendsLeft ? 'HOME' : 'AWAY';
}

function separatePlayers(match) {
  const ps = match.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function clampPlayers(match) {
  for (const p of match.players) {
    p.x = clamp(p.x, PITCH.left + PLAYER_RADIUS, PITCH.right - PLAYER_RADIUS);
    p.y = clamp(p.y, PITCH.top + PLAYER_RADIUS, PITCH.bottom - PLAYER_RADIUS);
  }
}

// Tackling: a defender pressed against the carrier for a beat pokes the
// ball loose. Without this, a carrier who never passes could hold the ball
// forever and the match would stall.
function stepTackles(match, dt) {
  const ball = match.ball;
  const owner = ball.owner;
  if (!owner) return;
  for (const p of match.players) {
    p.tackleImmunity = Math.max(0, (p.tackleImmunity || 0) - dt);
    if (p.team === owner.team) continue;
    const d = dist(p.x, p.y, owner.x, owner.y);
    if (d < 27) {
      p.tackleTimer = (p.tackleTimer || 0) + dt;
      if (p.tackleTimer > 0.4 && owner.tackleImmunity <= 0) {
        const angle = Math.random() * Math.PI * 2;
        ball.owner = null;
        ball.vx = Math.cos(angle) * 210;
        ball.vy = Math.sin(angle) * 210;
        ball.z = 0; ball.vz = 0;
        ball.lastTouch = p;
        owner.kickCooldown = 0.3;
        owner.tackleImmunity = 0.7;
        p.tackleTimer = 0;
        p.kickCooldown = 0.3;
        logEvent(match, 'tackle', p.team + '#' + p.number);
      }
    } else {
      p.tackleTimer = 0;
    }
  }
}

export function stepPhysics(match, dt) {
  stepBall(match, dt);
  if (match.phase !== 'play') return;
  // Keeper saves happen before general trapping.
  for (const p of match.players) {
    if (p.role === 'GK' && keeperSave(match, p)) return;
  }
  for (const p of match.players) {
    if (p.kickCooldown <= 0) tryTrap(match, p);
  }
  stepTackles(match, dt);
  separatePlayers(match);
  clampPlayers(match);
}
