/* Derby at Dusk — human input.
   WASD / arrows move, X or J passes, C / K / Space shoots, Shift sprints,
   Tab switches player, click passes toward the click, R restarts after
   full-time, M mutes, P pauses. Control auto-switches to the teammate
   nearest the ball when your team wins it. */

import { PITCH, SPEED, STAMINA } from './config.js';
import { controlledPlayer, ballOwner, attackGoalX } from './state.js';
import { passBall, shootBall } from './physics.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    onAction: null, // (action) => void, wired by main.js for sounds/pause
  };

  function key(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    input.keys.add(k);
    if (input.onAction) input.onAction(k);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(key(e));
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouse.clicked = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
  });

  return input;
}

function nearestTeammateToBall(match, team) {
  let best = null, bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== team) continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function maybeSwitch(match, dt) {
  // When your team wins the ball, control jumps to the nearest teammate.
  const owner = ballOwner(match);
  if (!owner || owner.team !== 'HOME') return;
  const controlled = controlledPlayer(match);
  if (controlled && controlled.id === owner.id) return;
  match.switchCooldown -= dt;
  if (match.switchCooldown > 0) return;
  const near = nearestTeammateToBall(match, 'HOME');
  if (near && controlled && near.id !== controlled.id) {
    match.controlledId = near.id;
    match.switchCooldown = 0.5;
  }
}

export function stepInput(match, input, dt) {
  maybeSwitch(match, dt);
  const p = controlledPlayer(match);
  if (!p || match.phase !== 'play') return;
  p.kickCooldown = Math.max(0, p.kickCooldown - dt);

  // Movement.
  let mx = 0, my = 0;
  if (input.keys.has('a') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('d') || input.keys.has('ArrowRight')) mx += 1;
  if (input.keys.has('w') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('s') || input.keys.has('ArrowDown')) my += 1;
  const moving = mx !== 0 || my !== 0;
  if (moving) {
    const d = Math.hypot(mx, my);
    const sprint = (input.keys.has('Shift')) && p.stamina > STAMINA.sprintMin;
    let speed = sprint ? SPEED.sprint : SPEED.base;
    if (sprint) {
      p.sprinting = true;
      p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
    } else {
      p.sprinting = false;
      p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
    }
    const staminaFactor = 1 - (1 - SPEED.minStaminaFactor) * (1 - p.stamina / STAMINA.max);
    speed *= staminaFactor;
    if (match.ball.owner === p) speed *= SPEED.dribble;
    p.vx = (mx / d) * speed;
    p.vy = (my / d) * speed;
    p.faceX = mx / d; p.faceY = my / d;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  } else {
    p.vx = 0; p.vy = 0;
    p.sprinting = false;
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  }

  // Actions (only with the ball, and only once per press).
  const hasBall = match.ball.owner === p;
  if (hasBall && p.kickCooldown <= 0) {
    if (input.keys.has('x') || input.keys.has('j')) {
      // Pass toward the facing direction's most open teammate.
      const goalX = attackGoalX(match, 'HOME');
      const dir = goalX > PITCH.centerX ? 1 : -1;
      let best = null, bestScore = -Infinity;
      for (const t of match.players) {
        if (t.team !== 'HOME' || t.id === p.id) continue;
        const forward = (t.x - p.x) * dir;
        const open = Math.min(...match.players.filter((o) => o.team === 'AWAY').map((o) => dist(t.x, t.y, o.x, o.y)));
        const score = forward * 0.5 + open;
        if (score > bestScore) { bestScore = score; best = t; }
      }
      if (best) {
        passBall(match, p, best.x + best.vx * 0.3, best.y + best.vy * 0.3);
        input.keys.delete('x'); input.keys.delete('j');
      }
    } else if (input.keys.has('c') || input.keys.has('k') || input.keys.has(' ')) {
      const goalX = attackGoalX(match, 'HOME');
      const aimY = PITCH.centerY + (p.y < PITCH.centerY ? -34 : 34);
      shootBall(match, p, goalX, aimY);
      input.keys.delete('c'); input.keys.delete('k'); input.keys.delete(' ');
    } else if (input.mouse.clicked) {
      input.mouse.clicked = false;
      passBall(match, p, input.mouse.clickX, input.mouse.clickY);
    }
  } else if (input.mouse.clicked) {
    input.mouse.clicked = false;
  }

  // Manual switch.
  if (input.keys.has('Tab')) {
    input.keys.delete('Tab');
    const near = nearestTeammateToBall(match, 'HOME');
    if (near) match.controlledId = near.id;
  }
}
