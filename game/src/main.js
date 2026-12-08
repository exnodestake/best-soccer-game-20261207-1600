/* Derby at Dusk — game loop and match flow.
   requestAnimationFrame loop, phase machine (kickoff / play / goal /
   halftime / fulltime), HUD updates, goal confetti, and a read-only test
   hook (window.__soccer) so the play-test can see the score and clock. */

import { CANVAS_W, CANVAS_H, HALF_SECONDS } from './config.js';
import {
  createMatch, placeForKickoff, afterGoalKickoff, afterHalftimeKickoff,
  endHalf, clockText, teamName, controlledPlayer,
} from './state.js';
import { stepPhysics } from './physics.js';
import { stepAI } from './ai.js';
import { createInput, stepInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const el = (id) => document.getElementById(id);
const scoreEl = el('score');
const clockEl = el('clock');
const halfEl = el('half');
const staminaEl = el('stamina-fill');
const bannerEl = el('banner');
const hintEl = el('hint');

const params = new URLSearchParams(location.search);
const totalSeconds = Math.max(10, parseInt(params.get('match') || '', 10) || HALF_SECONDS * 2);

const match = createMatch(totalSeconds);
const input = createInput(canvas);
const audio = createAudio();
const particles = [];

let paused = false;
let lastWhistle = '';
let lastTime = performance.now();
let time = 0;

function spawnConfetti(x, y) {
  const colors = ['#ffd94d', '#ff5a4e', '#7bc96f', '#3d7bd9', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 420,
      vy: -Math.random() * 320 - 40,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1.6, maxLife: 1.6,
    });
  }
}

function setBanner(text, sub) {
  if (!text) { bannerEl.classList.add('hidden'); bannerEl.innerHTML = ''; return; }
  bannerEl.innerHTML = '<div class="banner-big">' + text + '</div>'
    + (sub ? '<div class="banner-sub">' + sub + '</div>' : '');
  bannerEl.classList.remove('hidden');
}

function updateHud() {
  scoreEl.textContent = 'EMB ' + match.score.HOME + ' – ' + match.score.AWAY + ' TEA';
  clockEl.textContent = clockText(match);
  halfEl.textContent = match.phase === 'fulltime' ? 'FULL-TIME'
    : match.half === 1 ? '1ST HALF' : '2ND HALF';
  const p = controlledPlayer(match);
  staminaEl.style.width = (p ? p.stamina : 100) + '%';
  staminaEl.classList.toggle('low', p ? p.stamina < 30 : false);
}

function onAction(key) {
  audio.unlock();
  if (key === 'm' || key === 'M') {
    const muted = audio.toggleMute();
    hintEl.textContent = muted ? 'Sound off — M to unmute' : 'WASD move · X pass · C shoot · Shift sprint · Tab switch · M mute';
  }
  if (key === 'p' || key === 'P') {
    paused = !paused;
    setBanner(paused ? 'PAUSED' : '', paused ? 'Press P to resume' : '');
  }
  if (key === 'r' || key === 'R') {
    if (match.phase === 'fulltime') {
      const fresh = createMatch(totalSeconds);
      Object.assign(match, fresh);
      setBanner('', '');
      audio.whistle(false);
    }
  }
}
input.onAction = onAction;

function stepPhase(dt) {
  match.phaseTimer -= dt;
  if (match.phase === 'kickoff' && match.phaseTimer <= 0) {
    match.phase = 'play';
    setBanner('', ''); // the title card must leave once play starts
    audio.whistle(false);
  } else if (match.phase === 'goal' && match.phaseTimer <= 0) {
    afterGoalKickoff(match);
  } else if (match.phase === 'halftime' && match.phaseTimer <= 0) {
    afterHalftimeKickoff(match);
  }
}

function stepClock(dt) {
  if (match.phase !== 'play') return;
  match.clock += dt;
  if (match.clock >= match.halfLength) {
    match.clock = match.halfLength;
    audio.whistle(true);
    endHalf(match);
    if (match.phase === 'halftime') {
      setBanner('HALF-TIME', 'Ember ' + match.score.HOME + ' – ' + match.score.AWAY + ' Teal');
    } else if (match.phase === 'fulltime') {
      const w = match.winner;
      const text = w === 'DRAW' ? 'DRAW' : teamName(w).toUpperCase() + ' WIN' + (w === 'HOME' ? '' : 'S');
      setBanner('FULL-TIME', 'Ember ' + match.score.HOME + ' – ' + match.score.AWAY + ' Teal · ' + text + ' — press R to play again');
    }
  }
}

function stepParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.vy += 520 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0 || pt.y > CANVAS_H) particles.splice(i, 1);
  }
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.35);
  match.goalFlash = Math.max(0, match.goalFlash - dt * 0.5);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  time += dt;
  if (paused) { render(ctx, match, particles, time); return; }

  // Goal celebration: confetti + banner once, on entry.
  if (match.phase === 'goal' && !match.goalCelebrated) {
    match.goalCelebrated = true;
    const info = match.goalInfo;
    spawnConfetti(match.ball.x, match.ball.y);
    audio.cheer();
    setBanner('GOAL!', teamName(info.team) + ' score — Ember ' + match.score.HOME + ' – ' + match.score.AWAY + ' Teal');
  }
  if (match.phase !== 'goal') match.goalCelebrated = false;

  stepPhase(dt);
  if (match.phase === 'play') {
    stepInput(match, input, dt);
    stepAI(match, dt, match.controlledId);
    stepPhysics(match, dt);
    stepClock(dt);
  } else if (match.phase === 'goal' || match.phase === 'kickoff') {
    stepPhysics(match, dt);
  }
  stepParticles(dt);
  updateHud();
  render(ctx, match, particles, time);
}

updateHud();
setBanner('DERBY AT DUSK', 'Ember vs Teal — first to the final whistle wins. WASD to move.');
setTimeout(() => setBanner('', ''), 1400); // backup: the card leaves with play anyway
requestAnimationFrame(frame);

// Read-only hook for the play-test: score, clock, phase, ball, players.
window.__soccer = {
  state() {
    return {
      score: { ...match.score },
      clock: match.clock,
      half: match.half,
      phase: match.phase,
      winner: match.winner,
      ball: { x: match.ball.x, y: match.ball.y, z: match.ball.z, owner: match.ball.owner ? match.ball.owner.team + '#' + match.ball.owner.number : null },
      controlled: match.controlledId,
      events: match.events.slice(-12),
      players: match.players.map((p) => ({ id: p.id, team: p.team, role: p.role, x: Math.round(p.x), y: Math.round(p.y), stamina: Math.round(p.stamina) })),
    };
  },
};
