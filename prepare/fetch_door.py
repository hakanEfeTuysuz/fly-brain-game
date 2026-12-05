"""DoOR veritabanından (Münch & Galizia 2016) meyve kokularının glomerül profillerini üretir.

Her meyve, literatürde o meyvenin kokusunu oluşturduğu bilinen gerçek uçucu bileşiklerin
karışımı olarak tanımlanır. Her bileşiğin koku reseptörlerine (ORN tiplerine) verdiği yanıt
DoOR'un ölçülmüş verilerinin birleşik (konsensüs) değeridir; reseptörler glomerüllere DoOR'un
eşleme tablosuyla bağlanır.

Girdi (prepare/raw/door/, repoya eklenmez; https://github.com/ropensci/DoOR.data/tree/master/data):
  door_response_matrix.csv   kokular × reseptörler, 0–1 normalize yanıtlar (+ SFR satırı)
  door_mappings.csv          reseptör → glomerül
  odor.csv                   koku adları ↔ InChIKey

Çıktı: docs/data/odors.json   (DoOR'dan türetilmiştir: CC BY-SA 4.0)

Kullanım: python prepare/fetch_door.py [door_klasörü]
"""
import json
import os
import sys
from datetime import date

import pandas as pd

RAW = sys.argv[1] if len(sys.argv) > 1 else 'prepare/raw/door'
OUT = 'docs/data/odors.json'

# Meyveler = gerçek uçucu bileşiklerin karışımı (göreli ağırlıklar basitleştirilmiştir).
FRUITS = {
    'muz': {    # muzun karakteristik esterleri; baskın olan izoamil (izopentil) asetat
        'isopentyl acetate': 1.0, 'isobutyl acetate': 0.5, 'butyl acetate': 0.4,
        'isoamyl butyrate': 0.3, 'pentyl acetate': 0.3,
    },
    'elma': {   # elma: asetat esterleri, 2-metilbütanoat, yeşil yaprak aldehitleri
        'hexyl acetate': 1.0, 'butyl acetate': 0.7, 'ethyl 2-methylbutanoate': 0.6,
        'hexanal': 0.3, 'E2-hexenal': 0.3,
    },
    'cilek': {  # çilek: metil/etil bütirat ve hekzanoatlar, linalol, laktonlar
        'methyl butyrate': 1.0, 'ethyl hexanoate': 0.8, 'methyl hexanoate': 0.7,
        'ethyl butyrate': 0.6, 'linalool': 0.3, 'gamma-decalactone': 0.3,
    },
    'mersin': { # (oyundaki zehirli mersin) yaban mersini uçucuları: etil esterleri, 1,8-sineol,
                # linalol, yeşil yaprak aldehitleri
        'ethyl isovalerate': 0.8, 'ethyl 2-methylbutanoate': 0.6, 'ethyl butyrate': 0.5,
        '1,8-cineole': 0.5, 'E2-hexenal': 0.5, 'linalool': 0.4,
    },
    'curuk': {  # küflü/çürük meyve: geosmin (küf) ve CO2
        'geosmin': 1.0, 'carbon dioxide': 0.6,
    },
}


# Deneylerle karşılaştırma (validation/experiments.mjs) için tek bileşikli kokular. Profiller DoOR'un
# kendi ölçeğinde (normalize edilmeden) verilir: DoOR ölçümlerinin çoğu ~10⁻² seyreltmede yapılmıştır,
# bu da Honegger ve ark. (2011) ile Lin ve ark. (2014) deneylerindeki 1:100 seyreltmeye denk gelir.
EXPERIMENT_COMPOUNDS = [
    '3-octanol', '4-methylcyclohexanol', 'isopentyl acetate', 'ethyl butyrate', 'delta-decalactone',
    'ethyl acetate', 'butyl acetate', '2-pentanol', '2-heptanone', 'pentyl acetate',
]


def main():
    odor = pd.read_csv(f'{RAW}/odor.csv', sep=';')
    resp = pd.read_csv(f'{RAW}/door_response_matrix.csv', sep=';')
    maps = pd.read_csv(f'{RAW}/door_mappings.csv', sep=';')

    # Taban çıkarma: farklı çalışmalar birleştirilirken bazı reseptörlerde yanıt vermeyen
    # kokular da sıfırdan büyük değer alır (ör. ab4B/DA2'de ~0,30). Her reseptörün tüm
    # kokulardaki medyanı (ve SFR) taban kabul edilir; yalnızca bunun üstü uyarıcı yanıttır.
    resp = resp.drop(index='SFR')
    base = resp.median(axis=0).fillna(0)
    resp = resp.sub(base, axis=1).clip(lower=0)

    # Reseptör → glomerül ('DL2d/v' gibi ortak eşlemeler her iki glomerüle yazılır)
    rec2glom = {}
    for rec, g in zip(maps['receptor'], maps['glomerulus']):
        if not isinstance(g, str) or g in ('?', '') or rec not in resp.columns:
            continue
        if '+' in g:          # birden çok glomerüle karışık eşlenen ölçümler: belirsiz, atla
            continue
        if '/' in g:          # 'DL2d/v' → DL2d, DL2v
            base = g.split('/')[0][:-1]
            rec2glom[rec] = [base + s for s in [g.split('/')[0][-1]] + g.split('/')[1:]]
        else:
            rec2glom[rec] = [g]

    name2key = dict(zip(odor['Name'], odor['InChIKey']))
    out = {}
    for fruit, comps in FRUITS.items():
        prof = {}
        used = {}
        for name, w in comps.items():
            key = name2key.get(name)
            if key is None or key not in resp.index:
                raise SystemExit(f"DoOR'da yok: {name}")
            row = resp.loc[key]
            used[name] = int(row.notna().sum())
            for rec, gloms in rec2glom.items():
                v = row.get(rec)
                if pd.isna(v) or v <= 0:
                    continue
                for g in gloms:
                    prof[g] = max(prof.get(g, 0), 0) + w * float(v)
        top = max(prof.values())
        prof = {g: round(v / top, 3) for g, v in sorted(prof.items(), key=lambda x: -x[1]) if v / top >= 0.05}
        out[fruit] = {'compounds': comps, 'measured_receptors': used, 'profile': prof}
        print(f"{fruit:7s} → " + ', '.join(f'{g} {v:.2f}' for g, v in list(prof.items())[:8]))

    compounds = {}
    for name in EXPERIMENT_COMPOUNDS:
        row = resp.loc[name2key[name]]
        prof = {}
        for rec, gloms in rec2glom.items():
            v = row.get(rec)
            if pd.isna(v) or v <= 0:
                continue
            for g in gloms:
                prof[g] = prof.get(g, 0) + float(v)
        compounds[name] = {g: round(v, 3) for g, v in sorted(prof.items(), key=lambda x: -x[1]) if v >= 0.01}

    data = {
        'meta': {
            'source': 'DoOR 2.0 (Münch & Galizia 2016, Scientific Reports 6:21841), github.com/ropensci/DoOR.data',
            'license': 'CC BY-SA 4.0 (DoOR verisinden türetilmiştir)',
            'generated': date.today().isoformat(),
            'note': ('Meyveler: glomerül aktivasyonu = Σ ağırlık × DoOR konsensüs yanıtı (reseptör medyanı '
                     'taban olarak çıkarılmış), en büyük değer 1. Bileşikler: DoOR ölçeğinde, normalize edilmemiş.'),
        },
        'fruits': out,
        'compounds': compounds,
    }
    with open(OUT, 'w') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f"{OUT}: {os.path.getsize(OUT) / 1e3:.1f} KB")


if __name__ == '__main__':
    main()
