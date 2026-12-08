/* Derby at Dusk — player AI.
   Teammates support, opponents press, keepers guard the line. The human's
   player is skipped here; input.js drives them instead. */

import { PITCH, AI, SPEED, STAMINA } from './config.js';
import { attackGoalX, goalCenterX, ballOwner } from './state.js';
import { passBall, shootBall, ballSpeed } from './physics.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearestPlayer(match, x, y, team, exclude) {
  let best = null, bestD = Infinity;
  for (const p of match.players) {
    if (team && p.team !== team) continue;
    if (exclude && p.id === exclude.id) continue;
    const d = dist(x, y, p.x, p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function openTeammate(match, carrier) {
  // The teammate with the most space around them, weighted toward goal.
  let best = null, bestScore = -Infinity;
  const goalX = attackGoalX(match, carrier.team);
  for (const p of match.players) {
    if (p.team !== carrier.team || p.id === carrier.id) continue;
    let nearestOpp = Infinity;
    for (const o of match.players) {
      if (o.team === carrier.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, o.x, o.y));
    }
    const forward = (p.x - carrier.x) * (goalX > PITCH.centerX ? 1 : -1);
    const score = nearestOpp + forward * 0.6 + (p.role === 'GK' ? -120 : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

function moveToward(p, tx, ty, dt, sprint) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = 0; p.vy = 0; return; }
  let speed = SPEED.base;
  if (sprint && p.stamina > STAMINA.sprintMin) {
    speed = SPEED.sprint;
    p.sprinting = true;
    p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
  } else {
    p.sprinting = false;
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  }
  const staminaFactor = 1 - (1 - SPEED.minStaminaFactor) * (1 - p.stamina / STAMINA.max);
  speed *= staminaFactor;
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.faceX = dx / d; p.faceY = dy / d;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

function carrierThink(match, p, dt) {
  const goalX = attackGoalX(match, p.team);
  const goalY = PITCH.centerY;
  const dGoal = dist(p.x, p.y, goalX, goalY);
  const nearestOpp = nearestPlayer(match, p.x, p.y, p.team === 'HOME' ? 'AWAY' : 'HOME');
  const oppD = nearestOpp ? dist(p.x, p.y, nearestOpp.x, nearestOpp.y) : 999;

  // Shoot: in range with a lane, or very close even under pressure.
  if ((dGoal < AI.shootDistance && oppD > 18) || dGoal < 190) {
    const aimY = goalY + (p.y < goalY ? -38 : 38); // far corner
    shootBall(match, p, goalX, aimY);
    return;
  }
  // Under pressure and not in shooting range: pass to the most open teammate.
  if (oppD < AI.passUnderPressure && p.kickCooldown <= 0) {
    const mate = openTeammate(match, p);
    if (mate) {
      passBall(match, p, mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25);
      return;
    }
  }
  // Dribble toward goal, steering around the nearest marker.
  let tx = goalX, ty = goalY + (p.y - goalY) * 0.4;
  if (nearestOpp && oppD < 70) {
    // Sidestep the marker: run to the side away from them.
    const side = (p.y < nearestOpp.y) ? -1 : 1;
    ty = p.y + side * 90;
    tx = p.x + (goalX > PITCH.centerX ? 60 : -60);
  }
  moveToward(p, tx, ty, dt, oppD < 60);
}

function supportThink(match, p, dt) {
  const owner = ballOwner(match);
  const goalX = attackGoalX(match, p.team);
  const dir = goalX > PITCH.centerX ? 1 : -1;
  if (owner && owner.team === p.team) {
    // Spread out ahead of the ball, one making a run behind the defence.
    const ahead = owner.x + dir * (p.role === 'FW' ? 170 : 90);
    const lane = p.role === 'FW'
      ? PITCH.centerY + (p.number % 2 === 0 ? -120 : 120)
      : p.hy;
    moveToward(p, clamp(ahead, PITCH.left + 60, PITCH.right - 60), lane, dt, false);
  } else {
    // Ball lost: fall back goal-side, between the ball and our goal.
    const gx = goalCenterX(match, p.team);
    const tx = p.hx + (match.ball.x - p.hx) * 0.25;
    const ty = p.hy + (match.ball.y - p.hy) * 0.3;
    moveToward(p, clamp(tx, Math.min(gx, PITCH.centerX) - 40, Math.max(gx, PITCH.centerX) + 40), ty, dt, false);
  }
}

function defendThink(match, p, dt) {
  const owner = ballOwner(match);
  const ball = match.ball;
  const nearestToBall = nearestPlayer(match, ball.x, ball.y, p.team);
  if (owner && owner.team !== p.team) {
    if (nearestToBall && nearestToBall.id === p.id) {
      // Press the carrier.
      moveToward(p, owner.x, owner.y, dt, true);
    } else {
      // Second defender: cut the passing lane, stay goal-side.
      const gx = goalCenterX(match, p.team);
      const tx = (owner.x + gx) / 2;
      const ty = (owner.y + PITCH.centerY) / 2;
      moveToward(p, tx, ty, dt, false);
    }
  } else {
    // Loose ball: chase it if I'm the closest.
    if (nearestToBall && nearestToBall.id === p.id) {
      moveToward(p, ball.x, ball.y, dt, true);
    } else {
      moveToward(p, p.hx, p.hy, dt, false);
    }
  }
}

function keeperThink(match, p, dt) {
  const ball = match.ball;
  const goalX = goalCenterX(match, p.team);
  const dir = goalX < PITCH.centerX ? 1 : -1; // facing into the pitch
  const owner = ballOwner(match);
  if (owner === p) {
    // Hold it a beat, then throw it out to a defender.
    p.kickCooldown -= dt;
    if (p.kickCooldown <= 0) {
      const mate = openTeammate(match, p);
      if (mate) passBall(match, p, mate.x, mate.y);
    }
    return;
  }
  const dBall = dist(ball.x, ball.y, p.x, p.y);
  const ballNearGoal = Math.abs(ball.x - goalX) < 220;
  if (!owner && dBall < AI.keeperRush && ballNearGoal) {
    // Rush out and claim a loose ball.
    moveToward(p, ball.x, ball.y, dt, true);
    return;
  }
  // Hold the line: track the ball's height, a step off the line.
  const guardX = goalX + dir * 26;
  const guardY = clamp(
    PITCH.centerY + (ball.y - PITCH.centerY) * 0.42,
    PITCH.centerY - 78, PITCH.centerY + 78,
  );
  // If a shot is coming, cheat toward the ball's line.
  if (!owner && ballSpeed(ball) > 300) {
    const t = (guardX - ball.x) / (ball.vx || 1);
    if (t > 0 && t < 0.5) {
      moveToward(p, guardX, clamp(ball.y + ball.vy * t, PITCH.centerY - 80, PITCH.centerY + 80), dt, true);
      return;
    }
  }
  moveToward(p, guardX, guardY, dt, false);
}

export function stepAI(match, dt, controlledId) {
  for (const p of match.players) {
    if (p.id === controlledId) continue;
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    const owner = ballOwner(match);
    if (p.role === 'GK') { keeperThink(match, p, dt); continue; }
    if (owner === p) { carrierThink(match, p, dt); continue; }
    if (owner && owner.team === p.team) { supportThink(match, p, dt); continue; }
    defendThink(match, p, dt);
  }
}
