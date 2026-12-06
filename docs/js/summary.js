// Oyun özeti: oyunda ne oldu, beyin ne öğrendi? Hesaplama kısmı DOM'dan bağımsızdır (testlenebilir).
import { FRUITS } from './world.js';

/** Tercih çubuklarında ve özette kokuların sırası (klavyede 1–5 de bu sırayla seçer). */
export const PREF_ORDER = ['muz', 'elma', 'cilek', 'mersin', 'curuk'];

/** Beynin o anki koku tercihleri (doğuştan + öğrenilmiş toplam değerlik). */
export function snapshotPrefs(brain) {
  return Object.fromEntries(PREF_ORDER.map((o) => [o, brain.preference(o).total]));
}

/** Başlangıç (naive) ve şimdiki tercihlerden değişim tablosu ve tek cümlelik ders. */
export function learningSummary(naive, now) {
  const rows = PREF_ORDER.map((o) => {
    const before = naive?.[o] ?? now[o];
    return { odor: o, before, now: now[o], change: now[o] - before };
  });
  const biggest = rows.reduce((a, r) => (Math.abs(r.change) > Math.abs(a.change) ? r : a), { odor: null, change: 0 });
  let lesson = 'Henüz belirgin bir şey öğrenmedi: tercihleri doğuştan geldiği gibi.';
  if (biggest.odor && Math.abs(biggest.change) > 0.3) {
    const label = FRUITS[biggest.odor].label;
    lesson = biggest.change < 0
      ? `En büyük değişiklik <b>${label}</b> kokusunda: <b>ceza dopamini</b> (PPL1) Mushroom Body'de bu kokuyu itici yaptı.`
      : `En büyük değişiklik <b>${label}</b> kokusunda: <b>ödül dopamini</b> (PAM) bu kokuyu daha çekici yaptı.`;
  }
  return { rows, biggest: biggest.odor, lesson };
}

const fmt = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);

/** Özet penceresini doldurur. stats: world.stats, seconds: oyun süresi. */
export function fillSummary({ exhausted, stats: s, seconds, naive, now }) {
  const $ = (id) => document.getElementById(id);
  const { rows, lesson } = learningSummary(naive, now);
  const secs = Math.round(seconds);
  $('sum-title').textContent = exhausted ? '🪫 Sinek bitkin düştü' : '📊 Oyun özeti';
  $('sum-sub').textContent = exhausted
    ? 'Enerjisi tükendi. Bu oyunda beyni şunları yaşadı:'
    : 'Oyun duraklatıldı. Şu ana kadar:';
  $('sum-stats').innerHTML = `
    <div><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b><span>süre</span></div>
    <div><b>${s.good}</b><span>😋 iyi meyve</span></div>
    <div><b>${s.poison + s.rotten}</b><span>🤢 zehir/çürük</span></div>
    <div><b>${s.escapes}</b><span>⚡ kaçış</span></div>
    <div><b>${s.hits}</b><span>🥿 isabet</span></div>`;
  $('sum-table').innerHTML = '<tr><th>Koku</th><th>Başta</th><th>Şimdi</th><th>Değişim</th></tr>' + rows.map((r) => {
    const cls = r.change < -0.3 ? 'down' : r.change > 0.3 ? 'up' : '';
    return `<tr><td>${FRUITS[r.odor].emoji} ${FRUITS[r.odor].label}</td><td>${fmt(r.before)}</td>
      <td>${fmt(r.now)}</td><td class="${cls}">${r.change >= 0 ? '▲' : '▼'} ${Math.abs(r.change).toFixed(1)}</td></tr>`;
  }).join('');
  $('sum-lesson').innerHTML = lesson;
  $('sum-continue').textContent = exhausted ? '🔋 Aynı sinekle devam (hafıza korunur)' : '▶ Devam et';
}
