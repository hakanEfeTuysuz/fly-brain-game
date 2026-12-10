// Beyin paneli: bölge aktivite çubukları, koku tercihleri, olay günlüğü ve yüzen yazılar.
import { FRUITS } from './world.js';
import { REGION_STYLE } from './brainview.js';
import { PREF_ORDER } from './summary.js';

const $ = (id) => document.getElementById(id);

const ACT_ROWS = [
  ['AL', 'Antennal Lobe · PN'], ['LN', 'Yerel nöronlar (LN)'], ['LH', 'Lateral Horn'],
  ['MB', 'Kenyon hücreleri'], ['LO', 'LC4 / LPLC2 · görme'], ['GF', 'Giant Fiber'], ['TH', 'VP2 · sıcaklık'],
];

export function createPanel() {
  $('activity').innerHTML = ACT_ROWS.map(([k, label]) => `
  <div class="row" title="${label}"><span class="dot" style="background:${(REGION_STYLE[k] || { color: '#ff4d6d' }).color}"></span>
  <span>${label}</span><div class="bar"><i id="act-${k}" style="background:${(REGION_STYLE[k] || { color: '#ff4d6d' }).color}"></i></div></div>`).join('');
  $('prefs').innerHTML = PREF_ORDER.map((o) => `
  <div class="pref" title="${FRUITS[o].label}"><span>${FRUITS[o].emoji}</span>
  <div class="sbar"><i id="pl-${o}" style="background:#ff8a3d"></i><i id="pm-${o}" style="background:#ffc83d"></i></div>
  <span id="pv-${o}">0</span></div>`).join('');

  // Çubuklar şimdiye kadar görülen en yüksek değere göre ölçeklenir (yavaşça unutulur)
  const maxSeen = { AL: 0.05, LN: 0.05, LH: 0.02, MB: 0.05, LO: 0.05 };
  const smooth = { AL: 0, LN: 0, LH: 0, MB: 0, LO: 0, GF: 0, PVLP: 0, TH: 0 };
  // Mini beyin: yarıküre başına [sol, sağ] aktivite (ölçek iki yan için ortak)
  const hemiAct = { AL: [0, 0], LH: [0, 0], MB: [0, 0], LO: [0, 0], GF: [0, 0] };
  const hemiMax = { AL: 0.05, LH: 0.02, MB: 0.05, LO: 0.05 };

  /** panel: brain.step(...).panel; gfTheta: Giant Fiber eşiği */
  function update(panel, gfTheta) {
    // Yarıküre verisi yoksa (ör. eski bir beyin modülü) iki yana ortalama yazılır
    const H = panel.hemi ?? Object.fromEntries(['AL', 'LH', 'MB', 'LO', 'GF'].map((k) => [k, [panel[k], panel[k]]]));
    for (const k of ['AL', 'LH', 'MB', 'LO']) {
      const v = H[k];
      hemiMax[k] = Math.max(v[0], v[1], hemiMax[k] * 0.9995);
      for (const side of [0, 1]) hemiAct[k][side] += (v[side] / hemiMax[k] - hemiAct[k][side]) * 0.25;
    }
    for (const side of [0, 1]) {
      hemiAct.GF[side] += (Math.min(1, H.GF[side] / gfTheta) - hemiAct.GF[side]) * 0.35;
    }
    for (const k of ['AL', 'LN', 'LH', 'MB', 'LO']) {
      maxSeen[k] = Math.max(panel[k], maxSeen[k] * 0.9995);
      smooth[k] += (panel[k] / maxSeen[k] - smooth[k]) * 0.25;
    }
    smooth.GF += (Math.min(1, panel.GF / gfTheta) - smooth.GF) * 0.35;
    smooth.PVLP = Math.max(smooth.GF, panel.evade * 3);
    smooth.TH += (panel.TH - smooth.TH) * 0.25;
    for (const k of ['AL', 'LN', 'LH', 'MB', 'LO', 'GF', 'TH']) $(`act-${k}`).style.width = `${Math.min(100, smooth[k] * 100)}%`;
  }

  /** Mini beyin için bölge → [sol, sağ] parlaklık */
  function brainAct() {
    return { AL: hemiAct.AL, LH: hemiAct.LH, MB: hemiAct.MB, LO: hemiAct.LO, LOP: hemiAct.LO.map((v) => v * 0.7),
      PVLP: hemiAct.GF.map((v, side) => Math.max(v, hemiAct.LO[side] * 0.5)) };
  }

  /** Tercih çubuklarını günceller; koku → toplam tercih döndürür (görevler de bunu kullanır). */
  function updatePrefs(brain) {
    const scale = 4;   // çubuk ölçeği (değerlik birimi)
    const totals = {};
    for (const o of PREF_ORDER) {
      const p = brain.preference(o);
      totals[o] = p.total;
      const seg = (el, from, to) => {
        const a = Math.max(-1, Math.min(1, from / scale)), b = Math.max(-1, Math.min(1, to / scale));
        el.style.left = `${50 + 50 * Math.min(a, b)}%`;
        el.style.width = `${50 * Math.abs(b - a)}%`;
      };
      seg($(`pl-${o}`), 0, p.lh);
      seg($(`pm-${o}`), p.lh, p.lh + p.mb);
      $(`pv-${o}`).textContent = p.total.toFixed(1);
      $(`pv-${o}`).style.color = p.total > 0.2 ? 'var(--good)' : p.total < -0.2 ? 'var(--bad)' : 'var(--muted)';
    }
    return totals;
  }

  return { update, brainAct, updatePrefs };
}

export function log(html) {
  const li = document.createElement('li');
  li.innerHTML = html;
  $('log').prepend(li);
  while ($('log').children.length > 7) $('log').lastChild.remove();
}

/** Ekranda, 3D konumun üstünde kısa süre görünüp kaybolan yazı. */
export function floatText(text, pos3, camera, color = '#fff') {
  const p = pos3.clone().project(camera);
  if (p.z > 1) return;
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`;
  el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
