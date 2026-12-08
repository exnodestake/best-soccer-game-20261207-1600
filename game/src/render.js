/* Derby at Dusk — canvas rendering.
   The pitch, the crowd, the players, the ball (with a shadow that lifts
   when a shot rises), and the goal celebration particles. The scoreboard,
   banner and stamina bar live in the DOM (index.html), not here. */

import { CANVAS_W, CANVAS_H, PITCH, TEAM, PLAYER_RADIUS, BALL_RADIUS } from './config.js';
import { goalCenterX } from './state.js';
import { ballSpeed } from './physics.js';

const STRIPES = 12;

// Crowd dots: fixed random seats in the stands, drawn every frame.
const crowdTop = [];
const crowdBottom = [];
(function seedCrowd() {
  let s = 12345;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const palette = ['#e8e3d8', '#d94f3d', '#3d7bd9', '#f2c14e', '#7bc96f', '#c86dd7', '#e8e3d8'];
  for (let i = 0; i < 260; i++) {
    crowdTop.push({ x: 30 + rnd() * (CANVAS_W - 60), y: 14 + rnd() * 34, c: palette[Math.floor(rnd() * palette.length)], p: rnd() * Math.PI * 2 });
  }
  for (let i = 0; i < 260; i++) {
    crowdBottom.push({ x: 30 + rnd() * (CANVAS_W - 60), y: CANVAS_H - 48 + rnd() * 34, c: palette[Math.floor(rnd() * palette.length)], p: rnd() * Math.PI * 2 });
  }
})();

function drawPitch(ctx, time) {
  // Grass with mowing stripes.
  ctx.fillStyle = '#2f7a33';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const stripeW = (PITCH.right - PITCH.left) / STRIPES;
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#35853a' : '#2c7431';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
  }
  // Floodlight glow in the corners.
  const glow = ctx.createRadialGradient(60, 60, 10, 60, 60, 260);
  glow.addColorStop(0, 'rgba(255, 244, 200, 0.16)');
  glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 320, 320);
  const glow2 = ctx.createRadialGradient(CANVAS_W - 60, 60, 10, CANVAS_W - 60, 60, 260);
  glow2.addColorStop(0, 'rgba(255, 244, 200, 0.16)');
  glow2.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(CANVAS_W - 320, 0, 320, 320);

  // Line markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes.
  const boxW = 150, boxH = 260;
  ctx.strokeRect(PITCH.left, PITCH.centerY - boxH / 2, boxW, boxH);
  ctx.strokeRect(PITCH.right - boxW, PITCH.centerY - boxH / 2, boxW, boxH);
  const sixW = 62, sixH = 150;
  ctx.strokeRect(PITCH.left, PITCH.centerY - sixH / 2, sixW, sixH);
  ctx.strokeRect(PITCH.right - sixW, PITCH.centerY - sixH / 2, sixW, sixH);
  // Penalty spots.
  ctx.beginPath(); ctx.arc(PITCH.left + 105, PITCH.centerY, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(PITCH.right - 105, PITCH.centerY, 4, 0, Math.PI * 2); ctx.fill();
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath(); ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2); ctx.stroke();
  }
  void time;
}

function drawGoals(ctx, match) {
  for (const team of ['HOME', 'AWAY']) {
    const gx = goalCenterX(match, team);
    const dir = gx < PITCH.centerX ? -1 : 1; // net extends outward
    const x0 = gx;
    const x1 = gx + dir * PITCH.goalDepth;
    const y0 = PITCH.centerY - 70;
    const y1 = PITCH.centerY + 70;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(Math.min(x0, x1), y0, PITCH.goalDepth, y1 - y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 7) {
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    }
    for (let y = y0; y <= y1; y += 9) {
      ctx.beginPath(); ctx.moveTo(Math.min(x0, x1), y); ctx.lineTo(Math.max(x0, x1), y); ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, y0 - 3, 6, 8);
    ctx.fillRect(gx - 3, y1 - 5, 6, 8);
  }
}

function drawCrowd(ctx, match, time) {
  const excite = match.crowdExcite;
  for (const [list, base] of [[crowdTop, 0], [crowdBottom, 0]]) {
    void base;
    for (const dot of list) {
      const jump = excite > 0.05
        ? Math.abs(Math.sin(time * 9 + dot.p)) * 12 * excite
        : Math.abs(Math.sin(time * 1.5 + dot.p)) * 1.5;
      ctx.fillStyle = dot.c;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Stand boards.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 52, CANVAS_W, 6);
  ctx.fillRect(0, CANVAS_H - 58, CANVAS_W, 6);
}

function drawPlayer(ctx, match, p, controlledId, time) {
  const team = TEAM[p.team];
  const isControlled = p.id === controlledId;
  const hasBall = match.ball.owner === p;
  // Controlled ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (hasBall) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER_RADIUS + 2), p.y + p.faceY * (PLAYER_RADIUS + 2));
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#1c1c1c';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Stamina arc under the controlled player.
  if (isControlled) {
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 11, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.strokeStyle = p.stamina > 30 ? '#7CFC00' : '#ff5a4e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 11, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * (p.stamina / 100)));
    ctx.stroke();
  }
}

function drawBall(ctx, match) {
  const ball = match.ball;
  const speed = ballSpeed(ball);
  // Trail when moving fast.
  if (speed > 240 && !ball.owner) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x - ball.vx * 0.06, ball.y - ball.vy * 0.06);
    ctx.stroke();
  }
  // Shadow (shrinks and offsets as the ball rises).
  const lift = ball.z;
  const shadowScale = Math.max(0.45, 1 - lift / 90);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + BALL_RADIUS - 1, BALL_RADIUS * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball itself, lifted by z.
  const by = ball.y - lift;
  const r = BALL_RADIUS + lift * 0.02;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(ball.x - 2, by - 1, 2, 0, Math.PI * 2);
  ctx.fill();
}

export function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillRect(pt.x, pt.y, 5, 5);
  }
  ctx.globalAlpha = 1;
}

export function render(ctx, match, particles, time) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawPitch(ctx, time);
  drawGoals(ctx, match);
  // Players sorted so lower ones draw last (slight depth).
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, match, p, match.controlledId, time);
  drawBall(ctx, match);
  drawParticles(ctx, particles);
  drawCrowd(ctx, match, time);
}
