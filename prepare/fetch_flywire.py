"""FlyWire tam beyin verisinden (v783) oyunun beyin devrelerini çıkarır: docs/data/brain.json

Girdi (prepare/raw/, repoya eklenmez):
  Connectivity_783.parquet      Shiu ve ark. 2024 — nöron-nöron bağlantıları ve işaretleri
                                (Excitatory: +1 asetilkolin, -1 GABA/glutamat)
  neuron_annotations.tsv        Schlegel ve ark. 2024 — hücre sınıfı, tipi, yarıküre

İndirme:
  https://github.com/philshiu/Drosophila_brain_model  (Connectivity_783.parquet)
  https://github.com/flyconnectome/flywire_annotations (supplemental_files/Supplemental_file1_neuron_annotations.tsv)

Kullanım: python prepare/fetch_flywire.py [raw_klasörü]
"""
import base64
import json
import os
import sys
from datetime import date

import numpy as np
import pandas as pd

RAW = sys.argv[1] if len(sys.argv) > 1 else 'prepare/raw'
OUT = 'docs/data/brain.json'
HEMIBRAIN_OLD = f'{RAW}/brain_hemibrain.json'   # eski hemibrain devresi (varsa): MBON karşılaştırması

MIN_PN_TO_THIRD = 20     # PN'lerden en az bu kadar sinaps alan nöronlar "üçüncü düzey" (LH ağırlıklı)
MIN_LC_TO_DN = 50        # LC4/LPLC2'den en az bu kadar sinaps alan inen nöronlar


def b64(arr, dtype):
    return base64.b64encode(np.ascontiguousarray(arr, dtype=dtype).tobytes()).decode()


def main():
    ann = pd.read_csv(f'{RAW}/neuron_annotations.tsv', sep='\t', low_memory=False)
    ann = ann[ann['side'].isin(['left', 'right'])].copy()
    ann['cell_type'] = ann['cell_type'].fillna('')
    ct, cc = ann['cell_type'], ann['cell_class'].fillna('')

    groups = {}
    # Duyusal: koku reseptörleri (ORN) ve sıcaklık/nem reseptörleri (TRN/HRN)
    groups['orn'] = ann[(cc == 'olfactory') & ct.str.startswith('ORN_')
                        | ct.str.match(r'^(TRN|HRN)_VP')]
    groups['ln'] = ann[cc == 'ALLN']
    groups['pn'] = ann[cc == 'ALPN']
    groups['kc'] = ann[cc == 'Kenyon_Cell']
    groups['apl'] = ann[ct == 'APL']
    groups['mbon'] = ann[cc == 'MBON']
    groups['lc'] = ann[ct.isin(['LC4', 'LPLC2'])]
    dan = ann[cc == 'DAN']

    print("Bağlantılar okunuyor (15 milyon satır)...")
    con = pd.read_parquet(f'{RAW}/Connectivity_783.parquet',
                          columns=['Presynaptic_ID', 'Postsynaptic_ID', 'Connectivity', 'Excitatory'])
    con.columns = ['pre', 'post', 'n', 'sign']

    # Üçüncü düzey koku nöronları: PN'lerden güçlü girdi alan, diğer gruplarda olmayan nöronlar
    pn_ids = set(groups['pn']['root_id'])
    taken = set().union(*(set(g['root_id']) for g in groups.values())) | set(dan['root_id'])
    from_pn = con[con['pre'].isin(pn_ids) & (con['sign'] > 0)].groupby('post')['n'].sum()
    third = from_pn[(from_pn >= MIN_PN_TO_THIRD) & ~from_pn.index.isin(taken)].index
    groups['lh'] = ann[ann['root_id'].isin(third)]

    # İnen nöronlar: LC4/LPLC2'nin güçlü hedefleri (Giant Fiber = DNp01 dahil)
    lc_ids = set(groups['lc']['root_id'])
    from_lc = con[con['pre'].isin(lc_ids)].groupby('post')['n'].sum()
    dn_ids = from_lc[from_lc >= MIN_LC_TO_DN].index
    groups['dn'] = ann[ann['root_id'].isin(dn_ids) & (ann['super_class'] == 'descending')]

    for k in groups:
        groups[k] = groups[k].sort_values(['side', 'cell_type', 'root_id']).reset_index(drop=True)
        print(f"{k:5s}: {len(groups[k]):5d} nöron  ({groups[k]['side'].value_counts().to_dict()})")

    index = {k: dict(zip(g['root_id'], range(len(g)))) for k, g in groups.items()}

    def edges(src, dst):
        e = con[con['pre'].isin(index[src]) & con['post'].isin(index[dst])]
        if src == dst:
            e = e[e['pre'] != e['post']]
        w = (e['n'] * e['sign']).to_numpy()
        return {
            'pre': b64(e['pre'].map(index[src]).to_numpy(), '<u4'),
            'post': b64(e['post'].map(index[dst]).to_numpy(), '<u4'),
            'w': b64(w, '<i2'),
            'n': int(len(e)),
            'synapses': int(np.abs(w).sum()),
        }

    pairs = [('orn', 'ln'), ('orn', 'pn'), ('ln', 'ln'), ('ln', 'pn'), ('ln', 'orn'), ('pn', 'ln'),
             ('pn', 'pn'), ('pn', 'kc'), ('pn', 'apl'), ('kc', 'apl'), ('apl', 'kc'), ('kc', 'mbon'),
             ('pn', 'lh'), ('lc', 'dn')]
    mats = {}
    for s, d in pairs:
        mats[f'{s}_{d}'] = edges(s, d)
        m = mats[f'{s}_{d}']
        print(f"  {s:4s} → {d:4s}: {m['n']:7d} bağlantı, {m['synapses']:8d} sinaps")

    # MBON değerliği (veriden): MBON'a sinaps yapan dopamin nöronlarının sınıfı.
    # PAM (ödül) bölmelerindeki MBON'lar kaçınmayı, PPL1 (ceza) bölmelerindekiler yaklaşmayı teşvik eder.
    dan_cls = dict(zip(dan['root_id'], np.where(dan['cell_type'].str.startswith('PAM'), 'PAM',
                       np.where(dan['cell_type'].str.startswith('PPL1'), 'PPL', ''))))
    dm = con[con['pre'].isin(dan_cls) & con['post'].isin(index['mbon'])].copy()
    dm['cls'] = dm['pre'].map(dan_cls)
    by = dm[dm['cls'] != ''].pivot_table(index='post', columns='cls', values='n', aggfunc='sum').fillna(0)
    mbon_info = []
    for rid, t, side in zip(groups['mbon']['root_id'], groups['mbon']['cell_type'], groups['mbon']['side']):
        pam = by.loc[rid, 'PAM'] if rid in by.index and 'PAM' in by else 0
        ppl = by.loc[rid, 'PPL'] if rid in by.index and 'PPL' in by else 0
        cls = 'PAM' if pam > 2 * ppl and pam >= 5 else 'PPL' if ppl > 2 * pam and ppl >= 5 else None
        mbon_info.append({'type': t, 'side': side, 'dan': cls,
                          'valence': {'PAM': -1, 'PPL': 1}.get(cls, 0), 'pam': int(pam), 'ppl': int(ppl)})

    # Hemibrain'den hesaplanan değerliklerle karşılaştır (bağımsız iki veri setinin tutarlılığı)
    if os.path.exists(HEMIBRAIN_OLD):
        old = json.load(open(HEMIBRAIN_OLD))
        if 'mbon' in old and isinstance(old['mbon'], list) and old['mbon'] and 'compartment' in old['mbon'][0]:
            hb = {}
            for m in old['mbon']:
                if m['valence']:
                    hb[m['type']] = m['valence']
            both = [(m['valence'], hb[m['type']]) for m in mbon_info if m['valence'] and m['type'] in hb]
            agree = sum(a == b for a, b in both)
            print(f"MBON değerliği: FlyWire ile hemibrain {agree}/{len(both)} tipte aynı")

    glom = lambda t: t.split('_', 1)[1] if '_' in t else t   # 'ORN_DA2' → 'DA2', 'TRN_VP2' → 'VP2'
    pn_glom = groups['pn']['cell_type'].str.extract(r'^([A-Z][A-Za-z0-9]*)_')[0].fillna('')
    brain = {
        'meta': {
            'dataset': 'FlyWire v783 (tam beyin, iki yarıküre)', 'generated': date.today().isoformat(),
            'source': 'FlyWire v783 (CC BY-NC 4.0): Dorkenwald ve ark. 2024; Schlegel ve ark. 2024; işaretler: Eckstein ve ark. 2024 / Shiu ve ark. 2024',
            'format': 'pre/post: base64 uint32, w: base64 int16 (işaretli sinaps sayısı)',
        },
        'groups': {
            k: {'type': g['cell_type'].tolist(), 'side': g['side'].tolist()}
            for k, g in groups.items()
        },
        'orn_glom': [glom(t) for t in groups['orn']['cell_type']],
        'pn_glom': pn_glom.tolist(),
        'pn_nt': groups['pn']['top_nt'].fillna('').tolist(),
        'mbon': mbon_info,
        'mats': mats,
    }
    with open(OUT, 'w') as fh:
        json.dump(brain, fh, separators=(',', ':'))
    total_n = sum(len(g) for g in groups.values())
    total_e = sum(m['n'] for m in mats.values())
    total_s = sum(m['synapses'] for m in mats.values())
    print(f"\n{OUT}: {total_n} nöron, {total_e} bağlantı, {total_s} sinaps, "
          f"{os.path.getsize(OUT) / 1e6:.1f} MB")
    v = [m['valence'] for m in mbon_info]
    print(f"MBON değerlikleri: +1 {v.count(1)}, -1 {v.count(-1)}, 0 {v.count(0)}")


if __name__ == '__main__':
    main()
