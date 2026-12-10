// Görevler (deneyler): oyunun hedefi. Her görev, sinirbilimde gerçekten yapılmış türden bir deneyi
// oyuncuya yaptırır: davranışı gözle, bir devreyi kapat, ortamı değiştir. Görevler sırayla açılır;
// tamamlanan her görev bir yıldızdır (★). Sinek yalnızca kendi beyniyle karar verir: görev, oyuncunun
// ortamı doğru kurmasıdır.
//
// Görevler yalnızca oyuncu kendisi oynarken (🔁 Otomatik kapalı) ilerler; otomatik mod bir gösteridir.
// Bu modül DOM'suzdur ve testlenir (tests/missions.test.mjs). Hiçbir şeyi değiştirmez, yalnızca izler.
import { FRUITS } from './world.js';

const good = (e) => e.type === 'eat' && FRUITS[e.fruit.type].taste === 'reward';
const fmt = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);

/**
 * count(e, ctx): bu olay görevi bir adım ilerletir mi?   need: kaç adım gerekir
 * ready(ctx): (isteğe bağlı) adımlar tamamlandıktan sonra ayrıca sağlanması gereken durum
 * status(ctx): (isteğe bağlı) ilerleme yerine gösterilecek kısa durum metni
 * ctx: { map, lesions: Set('gf'|'lh'|'mb'|'lc'|'th'), pref(odor) → toplam tercih }
 */
export const MISSIONS = [
  {
    id: 'kacis', emoji: '🥿', title: 'Kaçış refleksi',
    goal: 'Terlik at: sinek Giant Fiber ile 3 kez sıçrayıp kaçsın.',
    need: 3,
    count: (e) => e.type === 'escape',
    done: 'Yaklaşan terliğin gözde hızla büyüyen görüntüsü LC4/LPLC2 nöronlarını uyardı, onlar da Giant Fiber\'ı ateşledi: tek bir dev nöron, milisaniyeler içinde sıçrama kasını tetikler.',
  },
  {
    id: 'koku', emoji: '🍌', title: 'Koku izi',
    goal: 'Zemine iyi meyve koy: sinek kokuyu izleyip 3 meyve yesin.',
    need: 3,
    count: good,
    done: 'Sinek iki anteninin aldığı koku farkıyla yönünü buldu. Koku sinyali anten lobundan hem Lateral Horn\'a (doğuştan) hem Mushroom Body\'ye (öğrenme) gider.',
  },
  {
    id: 'ogret', emoji: '🫐', title: 'Kaçınmayı öğret',
    goal: 'Zehirli mersin koy: sinek tadınca mersinden kaçınmayı öğrensin (mersin tercihi eksiye düşsün).',
    need: 1,
    count: (e) => e.type === 'eat' && e.fruit.type === 'mersin',
    ready: (ctx) => ctx.pref('mersin') < 0,
    status: (ctx) => `mersin tercihi ${fmt(ctx.pref('mersin'))} → hedef: eksi`,
    done: 'Zehrin tadı ceza dopamini (PPL1) saldı; Mushroom Body\'de mersin kokusunu taşıyan Kenyon hücresi sinapsları zayıfladı. Güzel kokan bir şeyden kaçınmayı öğrendi.',
  },
  {
    id: 'gf-lezyon', emoji: '🔬', title: 'Gerçekten gerekli mi?',
    goal: '🔬 Lezyon menüsünden Giant Fiber\'ı kes ve terlik at: sinek bu kez kaçamasın.',
    need: 1,
    count: (e, ctx) => e.type === 'hit' && ctx.lesions.has('gf'),
    status: (ctx) => (ctx.lesions.has('gf') ? 'Giant Fiber kesik ✓ — şimdi terlik at' : 'Giant Fiber henüz kesilmedi'),
    done: 'Bir devreyi kapatıp davranışın değiştiğini görmek, o devrenin gerekli olduğunu gösterir. Gerçek sineklerde Giant Fiber susturulunca hızlı sıçrama kaybolur, sinek yalnızca daha yavaş bir kalkışla kaçabilir (von Reyn ve ark. 2014); bu modelde o yavaş yol yok.',
  },
  {
    id: 'mb-lezyon', emoji: '🧠', title: 'Öğrenmeyen sinek',
    goal: 'Mushroom Body öğrenmesini kapat: sinek zehirli mersin yesin ama tercihi değişmesin.',
    need: 1,
    count: (e, ctx) => e.type === 'eat' && FRUITS[e.fruit.type].taste === 'punish' && ctx.lesions.has('mb'),
    status: (ctx) => (ctx.lesions.has('mb')
      ? 'Mushroom Body kapalı ✓ — mersin koy (önceki hafıza: ↺ Yeni sinek)'
      : 'Mushroom Body öğrenmesi henüz açık'),
    done: 'Dopamin geldi ama Mushroom Body sinapsları değişmedi: sinek aynı hatayı tekrar yapabilir. Öğrenme Mushroom Body\'de, doğuştan tercihler Lateral Horn\'da.',
  },
  {
    id: 'gece', emoji: '🌙', title: 'Karanlıkta koku',
    goal: 'Gece haritasında sinek 2 iyi meyve yesin.',
    need: 2,
    count: (e, ctx) => good(e) && ctx.map === 'gece',
    status: (ctx) => (ctx.map === 'gece' ? null : 'Önce haritayı 🌙 Gece yap'),
    done: 'Gece görme zayıfladı ama koku aynı kaldı: sinek yemeğini burnuyla buldu. Farklı duyular farklı koşullarda devreye girer.',
  },
  {
    id: 'sicak', emoji: '🔥', title: 'Sıcakta hayatta kal',
    goal: 'Sıcak haritada sinek 2 iyi meyve yesin: meyveler ~40 sn\'de çürür, çabuk ol!',
    need: 2,
    count: (e, ctx) => good(e) && ctx.map === 'sicak',
    status: (ctx) => (ctx.map === 'sicak' ? null : 'Önce haritayı 🔥 Sıcak yap'),
    done: 'Sıcakta metabolizma hızlanır, meyve çürüyünce kokusu doğuştan itici geosmine döner. Sinek taze meyveyi seçti; kızgın taşları da antendeki VP2 sıcak nöronlarıyla sezip Lateral Horn üzerinden kaçınmaya çalışır.',
  },
];

const STORAGE_KEY = 'sinek-gorevler';

export class Missions {
  /** storage: localStorage benzeri nesne (testlerde sahte; yoksa ilerleme kaydedilmez). */
  constructor(storage = null) {
    this.storage = storage;
    this.done = new Set();
    try {
      const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}');
      for (const id of saved.done ?? []) if (MISSIONS.some((m) => m.id === id)) this.done.add(id);
    } catch { /* bozuk kayıt ya da erişim yok: baştan başla */ }
    this.progress = 0;
  }

  /** Sıradaki (ilk tamamlanmamış) görev; hepsi bittiyse null. */
  get current() {
    return MISSIONS.find((m) => !this.done.has(m.id)) ?? null;
  }

  get stars() { return this.done.size; }

  /**
   * Bir adımın olaylarını işler. manual: oyuncu kendisi mi oynuyor (Otomatik kapalı).
   * Görev bu adımda tamamlandıysa onu döndürür, yoksa null.
   */
  update(events, ctx, manual) {
    const m = this.current;
    if (!m || !manual) return null;
    for (const e of events) if (this.progress < m.need && m.count(e, ctx)) this.progress++;
    if (this.progress >= m.need && (m.ready?.(ctx) ?? true)) {
      this.done.add(m.id);
      this.progress = 0;
      this.save();
      return m;
    }
    return null;
  }

  /** Kart için: görev, ilerleme metni, yıldızlar. */
  view(ctx) {
    const m = this.current;
    if (!m) return { mission: null, stars: this.stars, total: MISSIONS.length };
    const text = m.status?.(ctx) ?? `${this.progress} / ${m.need}`;
    return { mission: m, index: MISSIONS.indexOf(m), text, stars: this.stars, total: MISSIONS.length };
  }

  reset() {
    this.done.clear();
    this.progress = 0;
    this.save();
  }

  save() {
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify({ done: [...this.done] })); } catch { /* yok say */ }
  }
}
