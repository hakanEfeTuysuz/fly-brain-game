"""Dönüş devresi: kokunun yönü, FlyWire bağlantılarıyla dönüş nöronlarına (DNa01/DNa02) ulaşıyor mu?

Oyunda dönüş komutu elle yazılmış bir kuraldır: (iki anten farkı) x (koku iyi mi kötü mü). Bu betik aynı
işi tüm beynin gerçek bağlantılarının kendiliğinden yapıp yapmadığını sınar. Oyunu değiştirmez.

Yöntem: Doğuştan etiketli 8 glomerülün PN'leri tek tek uyarılır (bir yanda %10 fazla) ve etki, girdi payıyla
ölçeklenmiş işaretli sinapslar üzerinden 3-6 adım yayılır. Aynı taraftaki DNa02 sineği o yana döndürür
(Rayshubskiy ve ark.); beklenen: çekici koku kaynağa, itici koku ters yana.

Girdi: prepare/raw/ (bkz. prepare/fetch_flywire.py). Çalıştırma: npm run donus (~20 sn)
Çıktı: validation/STEERING.md ve steering.json
"""
import itertools
import json
from pathlib import Path

import numpy as np
import pandas as pd
import scipy.sparse as sp

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'prepare/raw'
LABELS = {**dict.fromkeys(['DM1', 'DM2', 'DM4', 'VA2', 'DP1m'], 1),      # docs/js/brain.js INNATE_LABELS
          **dict.fromkeys(['DA2', 'V', 'VP2'], -1)}
GLOMS, SIGN = list(LABELS), np.array(list(LABELS.values()))
CONTRAST = 0.1
STEER = ['DNa02', 'DNa01']


def load():
    ann = pd.read_csv(RAW / 'neuron_annotations.tsv', sep='\t', low_memory=False)
    ids = pd.read_csv(RAW / 'Completeness_783.csv').iloc[:, 0].to_numpy()
    index = pd.Series(np.arange(len(ids)), index=ids)
    ann = ann[ann['root_id'].isin(index.index)].drop_duplicates('root_id').copy()
    ann['i'] = index[ann['root_id']].to_numpy()
    for c in ['cell_type', 'cell_class', 'super_class', 'side']:
        ann[c] = ann[c].fillna('')
    con = pd.read_parquet(RAW / 'Connectivity_783.parquet',
                          columns=['Presynaptic_ID', 'Postsynaptic_ID', 'Connectivity', 'Excitatory'])
    pre, post = index[con['Presynaptic_ID']].to_numpy(), index[con['Postsynaptic_ID']].to_numpy()
    n = con['Connectivity'].to_numpy(float)
    total = np.maximum(np.bincount(post, n, len(ids)), 1)
    w = sp.csr_matrix((n * con['Excitatory'].to_numpy(float) / total[post], (post, pre)), (len(ids),) * 2)
    return ann, w


def spread(w, x, gain, steps, rect, silent):
    """x sabit tutulur; Antennal Lobe'un kalanı susturulur (geri besleme PN girdisini değiştirmesin)."""
    r = x.copy()
    for _ in range(steps):
        r = gain * (w @ r)
        if rect:
            np.maximum(r, 0, out=r)
        r[silent] = 0
        r += x
    return r


def main():
    ann, w = load()
    size = w.shape[0]
    cells = lambda t, side: ann[(ann['cell_type'] == t) & (ann['side'] == side)]['i'].to_numpy()
    pn = ann[ann['cell_class'] == 'ALPN'].copy()
    pn['glom'] = pn['cell_type'].str.extract(r'^([A-Z][A-Za-z0-9]*)_')[0]
    silent = ann[ann['cell_class'].isin(['ALPN', 'ALLN', 'olfactory'])]['i'].to_numpy()
    dn = ann[(ann['super_class'] == 'descending') & (ann['cell_type'] != '')]
    pairs = {t: (cells(t, 'left'), cells(t, 'right')) for t in sorted(dn['cell_type'].unique())}
    pairs = {t: p for t, p in pairs.items() if len(p[0]) and len(p[1])}

    def odor(left, right):
        x = np.zeros((size, len(GLOMS)))
        for k, g in enumerate(GLOMS):
            d = pn[pn['glom'] == g]
            x[d[d['side'] == 'left']['i'], k] = left
            x[d[d['side'] == 'right']['i'], k] = right
        return x

    # Olumlu kontrol: yönü bilinen iki doğrudan yol (girdi payı, %)
    def direct(pre, post):
        share = lambda a, b: float(np.asarray(w[cells(post, b)][:, cells(pre, a)].sum(axis=1)).mean() * 100)
        return {'ayni': round((share('left', 'left') + share('right', 'right')) / 2, 2),
                'karsi': round((share('left', 'right') + share('right', 'left')) / 2, 2)}
    controls = {'PFL3→DNa02': direct('PFL3', 'DNa02'), 'LC4→DNp01': direct('LC4', 'DNp01')}

    out = []
    for rect, gain, steps in itertools.product([False, True], [1, 3], [3, 6]):
        more_l, more_r, same = (spread(w, odor(*s), gain, steps, rect, silent)
                                for s in [(1 + CONTRAST, 1 - CONTRAST), (1 - CONTRAST, 1 + CONTRAST), (1, 1)])
        row = {'model': 'eşikli' if rect else 'doğrusal', 'kazanc': gain, 'adim': steps}
        score = {}
        for t, (l, r) in pairs.items():
            diff = lambda q: q[l].mean(0) - q[r].mean(0)
            turn, bias = (diff(more_l) - diff(more_r)) / 2, diff(same)      # turn > 0: güçlü koku yanına
            score[t] = {
                'cekici_kaynaga': int((turn[SIGN > 0] > 0).sum()), 'itici_ters': int((turn[SIGN < 0] < 0).sum()),
                'sinyal_sabit_fark': round(float(np.median(np.abs(turn) / np.maximum(np.abs(bias), 1e-30))), 2),
                'yon': {g: int(np.sign(v)) for g, v in zip(GLOMS, turn)}}
        total = lambda s: s['cekici_kaynaga'] + s['itici_ters']
        for t in STEER:
            s = score[t]
            s['uyum'] = total(s)
            s['dn_orani_uyum'] = round(float(np.mean([total(o) >= total(s) for o in score.values()])), 2)
            s['dn_orani_cekici'] = round(float(np.mean([o['cekici_kaynaga'] >= s['cekici_kaynaga'] for o in score.values()])), 2)
            row[t] = s
        out.append(row)

    res = {'inen_noron_cifti': len(pairs), 'kontrast': CONTRAST, 'kontroller': controls, 'varyantlar': out}
    (ROOT / 'validation/steering.json').write_text(json.dumps(res, ensure_ascii=False, indent=1) + '\n')
    num = lambda v: f'{v:.2f}'.replace('.', ',')
    best = lambda t, k: [r[t][k] for r in out]
    span = lambda v, f=str: f(min(v)) if min(v) == max(v) else f'{f(min(v))}–{f(max(v))}'
    pct = lambda v: str(round(v * 100))
    md = f"""# Dönüş devresi: kokunun yönü dönüş nöronlarına ulaşıyor mu?

`npm run donus` ile üretilir. Oyunda dönüş komutu bir kuraldır: (iki anten farkı) × (kokunun değerliği). Burada aynı işi
FlyWire'ın tüm beyin bağlantılarının kendiliğinden yapıp yapmadığı sınandı. Oyunun davranışı bu sonuçla **değiştirilmedi**.

Yöntem: etiketli 8 glomerülün PN'leri tek tek uyarıldı (bir yanda %{round(CONTRAST * 100)} fazla, öbür yanda %{round(CONTRAST * 100)} az); etki işaretli
sinapslar üzerinden yayıldı. DNa01 ve DNa02 sineği kendi yanlarına döndürür (Rayshubskiy ve ark.). Beklenen: çekici koku
kaynağa, itici koku ters yana. Son sütun, {len(pairs)} inen nöron çiftinin yüzde kaçının en az o kadar uyumlu olduğudur
(küçük = o nörona özgü).

| Model | Kazanç | Adım | Nöron | Çekici → kaynağa | İtici → ters yana | En az bu kadar uyumlu inen nöronlar |
|---|---|---|---|---|---|---|
"""
    for t in STEER:
        for r in out:
            md += (f"| {r['model']} | {r['kazanc']} | {r['adim']} | {t} | {r[t]['cekici_kaynaga']}/5 | "
                   f"{r[t]['itici_ters']}/3 | %{round(r[t]['dn_orani_uyum'] * 100)} |\n")
    c1, c2 = controls['PFL3→DNa02'], controls['LC4→DNp01']
    md += f"""
Sonuç:

* **Yön bilgisi DNa02'ye ulaşıyor.** Çekici glomerüller varyantlarda {span(best('DNa02', 'cekici_kaynaga'))}/5 oranında kokunun güçlü olduğu yana döndürüyor. DNa01'de sonuç modele bağlı ({span(best('DNa01', 'cekici_kaynaga'))}/5).
* **Bu DNa02'ye özgü değil.** İnen nöron çiftlerinin %{span(best('DNa02', 'dn_orani_cekici'), pct)} kadarı çekici kokularda en az o kadar uyumlu.
* **İyi/kötü ayrımı bağlantılarda bulunamadı.** İtici glomerüllerin yalnız {span(best('DNa02', 'itici_ters'))}/3'ü DNa02'yi ters yana çeviriyor. Oyundaki değerlik çarpanı bu yüzden varsayım olarak kalıyor.
* **Sabit sol/sağ farkı çoğunlukla yön sinyalinden büyük.** DNa02'de sinyal / sabit fark (ortanca) {span(best('DNa02', 'sinyal_sabit_fark'), num)}. Düzeltilmeden oyuna konsa sinek kokudan bağımsız olarak bir yana çekilebilirdi.

Olumlu kontrol (yönü bilinen doğrudan yollar, hedefin girdisindeki pay): PFL3 → DNa02 karşı yan %{num(c1['karsi'])}, aynı yan %{num(c1['ayni'])};
LC4 → Giant Fiber (DNp01) aynı yan %{num(c2['ayni'])}, karşı yan %{num(c2['karsi'])}. İkisi de beklenen yanda.

Sınırlar:

* Bağlantı haritası hareketsizdir: sinapsların gücü, nöronların temel etkinliği, nöromodülasyon ve sineğin iç durumu yoktur. İyi/kötü ayrımı bunlarla kuruluyor olabilir; "bulunamadı", "yok" demek değildir.
* Yalnız 8 etiket ve tek bir sinek var; varyantlar birbirinden bağımsız deneyler değildir.
* Tek glomerüller denendi; öğrenme, rüzgâr ve bakış yönü (merkezî kompleks) denenmedi.
"""
    (ROOT / 'validation/STEERING.md').write_text(md)
    print(md)

if __name__ == '__main__':
    main()
