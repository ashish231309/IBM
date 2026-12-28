// Motion layer: smooth scrolling (Lenis), hover feedback, scroll reveal, count-up numbers, and a reading progress bar.
// Everything animates transform or opacity only. A frame-time check runs at start-up: if the machine drops below
// about 35 fps, the heavier extras switch off ("lite" mode), so the page never feels stuck on a slow laptop.
// Reduced-motion users get no extras and native scrolling.
import Lenis from 'lenis';

const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

let lenis = null;
let progressEl = null;
let io = null;
let lite = false;
let started = false;

export function prefersReducedMotion() { return reduceMotion(); }

export function initMotion() {
  if (started || !window.requestAnimationFrame || reduceMotion()) return;
  started = true;
  const root = document.documentElement;
  root.classList.add('motion');
  if (finePointer()) root.classList.add('fine');

  progressEl = document.createElement('div');
  progressEl.className = 'scroll-progress';
  progressEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progressEl);
  window.addEventListener('scroll', updateProgress, { passive: true });

  lenis = new Lenis({
    autoRaf: true,
    duration: 1.05,
    easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
    smoothWheel: true,
    respectReducedMotion: true,
  });

  if (finePointer()) {
    document.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('pointerleave', resetMagnet, { passive: true, capture: true });
  }
  watchFrames();
  updateProgress();
}

// Called after every render. changed = the page changed (not just a live update on the same page).
export function afterRender(root, changed) {
  if (!started) return;
  if (changed) {
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }
  // Keep the page still behind an open pop-up.
  const modal = root.querySelector('.modal-wrap');
  if (lenis) (modal ? lenis.stop() : lenis.start());
  reveal(root);
  if (changed) countUp(root);
  updateProgress();
}

// --- frame-time guard -------------------------------------------------------
function watchFrames() {
  let last = performance.now();
  let frames = 0;
  const samples = [];
  const step = (t) => {
    const dt = t - last;
    last = t;
    frames += 1;
    if (frames > 6) samples.push(dt);
    if (samples.length < 90) { requestAnimationFrame(step); return; }
    samples.sort((a, b) => a - b);
    if (samples[Math.floor(samples.length / 2)] > 28) setLite();
  };
  requestAnimationFrame(step);
}

function setLite() {
  if (lite) return;
  lite = true;
  document.documentElement.classList.add('lite');
  if (lenis) { lenis.destroy(); lenis = null; } // back to native scrolling
  if (io) { io.disconnect(); io = null; }
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
}

// --- progress bar --------------------------------------------------------------
function updateProgress() {
  if (!progressEl) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  progressEl.style.transform = `scaleX(${p})`;
}

// --- pointer feedback: spotlight on cards, gentle magnet on buttons ---------------
const SPOT = '.card, .block, .kpi';
const MAGNET = '.btn, .pill';
let pending = null;
let frameQueued = false;
let magnetEl = null;

function onPointer(e) {
  if (lite || e.pointerType !== 'mouse') return;
  pending = e;
  if (frameQueued) return;
  frameQueued = true;
  requestAnimationFrame(applyPointer);
}

function applyPointer() {
  frameQueued = false;
  const e = pending;
  if (!e || lite) return;
  const spot = e.target.closest?.(SPOT);
  if (spot) {
    const r = spot.getBoundingClientRect();
    spot.style.setProperty('--mx', `${e.clientX - r.left}px`);
    spot.style.setProperty('--my', `${e.clientY - r.top}px`);
  }
  const mag = e.target.closest?.(MAGNET);
  if (magnetEl && magnetEl !== mag) resetMagnet();
  if (mag && !mag.disabled) {
    const r = mag.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) * 0.18;
    const dy = (e.clientY - (r.top + r.height / 2)) * 0.22;
    mag.style.setProperty('--tx', `${clamp(dx, -6, 6).toFixed(1)}px`);
    mag.style.setProperty('--ty', `${clamp(dy, -6, 6).toFixed(1)}px`);
    magnetEl = mag;
  }
}

function resetMagnet() {
  if (!magnetEl) return;
  magnetEl.style.removeProperty('--tx');
  magnetEl.style.removeProperty('--ty');
  magnetEl = null;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// --- scroll reveal: below-the-fold cards rise in as they arrive ------------------------------
function reveal(root) {
  if (lite || !('IntersectionObserver' in window)) return;
  if (!io) {
    io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  root.querySelectorAll('main .card, main .sheet, main .table-wrap').forEach((el) => {
    if (el.classList.contains('reveal') || el.classList.contains('kpi')) return;
    const r = el.getBoundingClientRect();
    el.classList.add('reveal');
    // Already on screen: show now, so nothing flickers on re-render.
    if (r.top < window.innerHeight * 0.92) el.classList.add('in');
    else io.observe(el);
  });
}

// --- count-up for KPI numbers, only when a page first appears -----------------------------------
function countUp(root) {
  root.querySelectorAll('.kpi strong').forEach((el) => {
    const m = el.textContent.trim().match(/^(\d+(?:\.\d+)?)(.*)$/);
    if (!m) return;
    const to = parseFloat(m[1]);
    const suffix = m[2];
    const decimals = (m[1].split('.')[1] || '').length;
    const start = performance.now();
    const dur = 900;
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const e = 1 - (1 - p) ** 3;
      el.textContent = (to * e).toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = (0).toFixed(decimals) + suffix;
    requestAnimationFrame(step);
  });
}
