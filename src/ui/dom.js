// Small UI helpers. Every piece of user-entered text goes through esc() before it reaches HTML.
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Score band sets the colour of the rule under the number: 70+ lime, 50 to 69 paper, under 50 coral. The number is the message.
export function scoreClass(n) {
  if (n >= 70) return 'hi';
  if (n >= 50) return 'mid';
  return 'lo';
}

export function scoreBadge(n, big = false) {
  return `<span class="score ${scoreClass(n)}${big ? ' big' : ''}" style="--v:${Number(n) || 0}" aria-label="${n} out of 100">${n}<small> / 100</small></span>`;
}

// Labels: A, B, ... Z, AA, AB ... Used in blind mode so no name or filename shows.
export function candidateLabel(index) {
  let n = index;
  let s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return `Candidate ${s}`;
}

export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function download(text, name, type) {
  downloadBlob(new Blob([text], { type }), name);
}

export function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const MARK = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="#0F3D2E" stroke="#111" stroke-width="3"/>
  <rect x="18" y="14" width="26" height="32" rx="3" fill="#F7F4EC" stroke="#111" stroke-width="2"/>
  <rect x="22" y="22" width="18" height="3" rx="1" fill="#B8BFB9"/>
  <rect x="22" y="29" width="18" height="3" rx="1" fill="#B8BFB9"/>
  <rect x="22" y="36" width="12" height="3" rx="1" fill="#B8BFB9"/>
  <circle cx="20" cy="22" r="6" fill="none" stroke="#FF6B57" stroke-width="3"/>
  <path d="M24.5 26.5 L30 32" stroke="#FF6B57" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M30 47 l6 6 l12 -15" fill="none" stroke="#D4FF4A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

// Accessible modal dialog. Resolves with true or false.
export function confirmDialog({ title, body, okLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal card" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t">${esc(title)}</h2>
      <p>${esc(body)}</p>
      <div class="row end gap">
        <button class="btn" data-no>Cancel</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(okLabel)}</button>
      </div></div>`;
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    wrap.querySelector('[data-no]').onclick = () => done(false);
    wrap.querySelector('[data-yes]').onclick = () => done(true);
    wrap.querySelector('[data-yes]').focus();
  });
}
