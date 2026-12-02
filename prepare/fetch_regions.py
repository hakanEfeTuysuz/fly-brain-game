"""Oyunun beyin modeli için hemibrain devrelerini neuPrint'ten çeker.

Çıktılar:
  docs/data/brain.json    — nöron listeleri ve sinaps ağırlıkları (simülasyon için)
  docs/data/regions.json  — mini 3D beyin paneli için sadeleştirilmiş bölge yüzeyleri

Kullanım:
  export NEUPRINT_APPLICATION_CREDENTIALS=...   (ya da .env dosyası)
  python prepare/fetch_circuits.py
"""
import json
import os
import re
import time
from datetime import date

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from neuprint import Client, NeuronCriteria as NC, fetch_adjacencies, fetch_neurons

load_dotenv('.env')
DATASET = 'hemibrain:v1.2.1'
OUT = 'docs/data'

# Mushroom Body bölmeleri (hemibrain ROI adları)
MB_COMPARTMENTS = ["a1(R)", "a2(R)", "a3(R)", "a'1(R)", "a'2(R)", "a'3(R)",
                   "b1(R)", "b2(R)", "b'1(R)", "b'2(R)",
                   "g1(R)", "g2(R)", "g3(R)", "g4(R)", "g5(R)"]

# Mini beyin paneli için bölgeler: oyunun kullandığı devrelerin yaşadığı yerler
PANEL_ROIS = {
    'AL': 'AL(R)',   # koku girişi
    'LH': 'LH(R)',   # doğuştan koku tepkileri
    'MB': 'MB(R)',   # öğrenme
    'LO': 'LO(R)',   # büyüyen nesne dedektörleri (LC4, LPLC2)
    'LOP': 'LOP(R)',
    'PVLP': 'PVLP(R)',  # LC4/LPLC2 aksonlarının Giant Fiber'la buluştuğu yer
}


def connect():
    for attempt in range(8):
        try:
            return Client('neuprint.janelia.org', dataset=DATASET,
                          token=os.environ['NEUPRINT_APPLICATION_CREDENTIALS'])
        except Exception as e:
            print(f"Bağlantı başarısız ({e}), tekrar deneniyor...")
            time.sleep(5)
    raise RuntimeError("neuPrint'e bağlanılamadı")


def neurons(pattern, **kw):
    df, roi_df = fetch_neurons(NC(type=pattern, regex=True, status='Traced', **kw))
    return df.sort_values('bodyId').reset_index(drop=True), roi_df


def edges(pre_ids, post_ids, by_roi=False):
    """Sinaps ağırlıkları; by_roi=False ise nöron çifti başına toplanır.
    by_roi=True: MB bölmeleri (g1, b'2...) birincil olmayan ROI'ler olduğundan onlar da dahil edilir."""
    _, conn = fetch_adjacencies(list(map(int, pre_ids)), list(map(int, post_ids)),
                                include_nonprimary=by_roi)
    if by_roi:
        return conn
    return conn.groupby(['bodyId_pre', 'bodyId_post'], as_index=False)['weight'].sum()


def sparse(conn, pre_index, post_index):
    conn = conn[conn['bodyId_pre'].isin(pre_index) & conn['bodyId_post'].isin(post_index)]
    return {'pre': conn['bodyId_pre'].map(pre_index).astype(int).tolist(),
            'post': conn['bodyId_post'].map(post_index).astype(int).tolist(),
            'w': conn['weight'].astype(int).tolist()}


def index_of(df):
    return {b: i for i, b in enumerate(df['bodyId'])}


# ----------------------------------------------------------------------------
# Mesh yardımcıları (mini beyin paneli)
# ----------------------------------------------------------------------------

def parse_obj(data):
    v, f = [], []
    for line in data.decode().splitlines():
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '):
            f.append([int(x.split('/')[0]) - 1 for x in line.split()[1:4]])
    return np.array(v, np.float32), np.array(f, np.int64)


def decimate(v, f, cell):
    """Vertex clustering ile sadeleştirme (bkz. fly-connectome-viz/atlas_plot.py)."""
    keys = np.floor(v / cell).astype(np.int64)
    _, inv = np.unique(keys, axis=0, return_inverse=True)
    inv = inv.ravel()
    n = inv.max() + 1
    nv = np.zeros((n, 3))
    np.add.at(nv, inv, v)
    nv /= np.bincount(inv, minlength=n)[:, None]
    nf = inv[f]
    ok = (nf[:, 0] != nf[:, 1]) & (nf[:, 1] != nf[:, 2]) & (nf[:, 0] != nf[:, 2])
    nf = nf[ok]
    _, first = np.unique(np.sort(nf, axis=1), axis=0, return_index=True)
    return nv, nf[np.sort(first)]


def to_anatomical_um(v):
    """Hemibrain voksel (8 nm) -> mikron, eksenler (sağ, ön, üst)."""
    v = v * 0.008
    return np.column_stack([-v[:, 0], v[:, 1], -v[:, 2]])


# ----------------------------------------------------------------------------

def main():
    client = connect()
    os.makedirs(OUT, exist_ok=True)

    # 1) Uniglomerüler projeksiyon nöronları (eksitatör, kolinerjik).
    #    vPN'ler GABAerjik olduğu için, M_/MZ_/Z_ multiglomerüler PN'ler ise tek koku
    #    kanalını temsil etmediği için dışarıda bırakılır.
    pn, _ = neurons(r'[A-Z][A-Za-z0-9+]*_(adPN|lPN|l2PN|ilPN|lvPN)[0-9]*')
    pn = pn[~pn['type'].str.match(r'^(M|MZ|Z)_')].reset_index(drop=True)
    pn['glomerulus'] = pn['type'].str.extract(r'^([A-Z0-9a-z]+)')[0]
    glomeruli = sorted(pn['glomerulus'].unique())
    print(f"{len(pn)} uniglomerüler PN, {len(glomeruli)} glomerül")

    # 2) Mushroom Body: Kenyon hücreleri, APL, MBON'lar, dopamin nöronları
    kc, _ = neurons('KC.*')
    apl, _ = neurons('APL')
    mbon, _ = neurons('MBON.*')
    dan, dan_roi = neurons('(PAM|PPL1).*')
    print(f"{len(kc)} KC, {len(apl)} APL, {len(mbon)} MBON, {len(dan)} DAN")

    # 3) Lateral Horn nöronları: PN'lerden en az 20 sinaps alan LH tipleri
    lh_all, _ = neurons('LH.*')
    pn_lh = edges(pn['bodyId'], lh_all['bodyId'])
    strong = pn_lh.groupby('bodyId_post')['weight'].sum()
    lhn = lh_all[lh_all['bodyId'].isin(strong[strong >= 20].index)].reset_index(drop=True)
    print(f"{len(lhn)} Lateral Horn nöronu")

    # 4) Büyüyen nesne dedektörleri ve inen nöronlar
    lc, _ = neurons('(LC4|LPLC2)')
    dn_all, _ = neurons('(Giant Fiber|DNp.*)')
    lc_dn = edges(lc['bodyId'], dn_all['bodyId'])
    dn_in = lc_dn.groupby('bodyId_post')['weight'].sum().sort_values(ascending=False)
    dn = dn_all[dn_all['bodyId'].isin(dn_in[dn_in >= 50].index)].reset_index(drop=True)
    print(f"{len(lc)} LC4/LPLC2, hedef inen nöronlar: "
          + ', '.join(f"{t}({int(dn_in[b])})" for t, b in zip(dn['type'], dn['bodyId'])))

    # Bağlantılar
    print("Bağlantılar çekiliyor...")
    pn_kc = edges(pn['bodyId'], kc['bodyId'])
    kc_apl = edges(kc['bodyId'], apl['bodyId'])
    apl_kc = edges(apl['bodyId'], kc['bodyId'])
    kc_mbon_roi = edges(kc['bodyId'], mbon['bodyId'], by_roi=True)   # bölme bilgisi için
    kc_mbon = edges(kc['bodyId'], mbon['bodyId'])                      # toplam ağırlık

    # 5) MBON değerliği — veriden: her MBON'un KC girdisinin en çok olduğu bölme ve o bölmeye
    #    en çok çıktı veren dopamin sınıfı. PAM (ödül) bölmelerindeki MBON'lar kaçınmayı,
    #    PPL1 (ceza) bölmelerindekiler yaklaşmayı teşvik eder (Aso ve ark. 2014).
    dan_roi = dan_roi[dan_roi['roi'].isin(MB_COMPARTMENTS)].copy()
    dan_roi['cls'] = dan_roi['bodyId'].map(dict(zip(dan['bodyId'], dan['type'].str[:3])))
    dan_out = dan_roi.pivot_table(index='roi', columns='cls', values='pre', aggfunc='sum').fillna(0)
    comp_dan = (dan_out.idxmax(axis=1)).to_dict()  # bölme -> 'PAM' | 'PPL'

    comp_w = kc_mbon_roi[kc_mbon_roi['roi'].isin(MB_COMPARTMENTS)]
    comp_w = comp_w.groupby(['bodyId_post', 'roi'])['weight'].sum().reset_index()
    main_comp = comp_w.sort_values('weight').drop_duplicates('bodyId_post', keep='last')
    main_comp = dict(zip(main_comp['bodyId_post'], main_comp['roi']))
    mbon_info = []
    for b, t in zip(mbon['bodyId'], mbon['type']):
        comp = main_comp.get(b)
        cls = comp_dan.get(comp)
        valence = {'PAM': -1, 'PPL': 1}.get(cls, 0)
        mbon_info.append({'type': t, 'compartment': comp, 'dan': cls, 'valence': valence})
    print("Bölme → dopamin sınıfı:", comp_dan)

    # 6) Ağırlık matrisleri (seyrek)
    ip, ik, im, il, ic, idn = map(index_of, (pn, kc, mbon, lhn, lc, dn))
    kc_apl_w = np.zeros(len(kc))
    apl_kc_w = np.zeros(len(kc))
    for _, r in kc_apl.iterrows():
        kc_apl_w[ik[r['bodyId_pre']]] += r['weight']
    for _, r in apl_kc.iterrows():
        apl_kc_w[ik[r['bodyId_post']]] += r['weight']

    brain = {
        'meta': {
            'dataset': DATASET, 'generated': date.today().isoformat(),
            'source': 'neuPrint (Janelia FlyEM), CC-BY',
        },
        'glomeruli': glomeruli,
        'pn': {'type': pn['type'].tolist(),
               'glomerulus': [glomeruli.index(g) for g in pn['glomerulus']]},
        'kc': {'type': kc['type'].tolist()},
        'mbon': mbon_info,
        'lhn': {'type': lhn['type'].fillna('').tolist()},
        'lc': {'type': lc['type'].tolist()},
        'dn': {'type': dn['type'].tolist()},
        'pn_kc': sparse(pn_kc, ip, ik),
        'kc_apl': kc_apl_w.astype(int).tolist(),
        'apl_kc': apl_kc_w.astype(int).tolist(),
        'kc_mbon': sparse(kc_mbon, ik, im),
        'pn_lhn': sparse(pn_lh, ip, il),
        'lc_dn': sparse(lc_dn, ic, idn),
    }
    with open(f'{OUT}/brain.json', 'w') as fh:
        json.dump(brain, fh, separators=(',', ':'))
    nnz = sum(len(brain[k]['w']) for k in ('pn_kc', 'kc_mbon', 'pn_lhn', 'lc_dn'))
    print(f"brain.json: {nnz} bağlantı, {os.path.getsize(f'{OUT}/brain.json') / 1e6:.1f} MB")

    # 7) Mini beyin paneli için bölge yüzeyleri (mikron, anatomik eksenler)
    regions = {}
    for name, roi in PANEL_ROIS.items():
        v, f = parse_obj(client.fetch_roi_mesh(roi))
        v, f = decimate(to_anatomical_um(v), f, cell=7.0)
        regions[name] = {'v': np.round(v, 1).ravel().tolist(), 'f': f.ravel().tolist()}
        print(f"{name}: {len(f)} üçgen")
    try:
        import flybrains
        mesh = flybrains.JRCFIB2018Fraw.mesh
        v, f = decimate(to_anatomical_um(np.asarray(mesh.vertices, np.float32)),
                        np.asarray(mesh.faces), cell=14.0)
        regions['brain'] = {'v': np.round(v, 1).ravel().tolist(), 'f': f.ravel().tolist()}
        print(f"beyin dış hattı: {len(f)} üçgen")
    except Exception as e:
        print(f"UYARI: beyin dış hattı alınamadı ({e})")
    with open(f'{OUT}/regions.json', 'w') as fh:
        json.dump(regions, fh, separators=(',', ':'))
    print(f"regions.json: {os.path.getsize(f'{OUT}/regions.json') / 1e6:.2f} MB")


if __name__ == '__main__':
    main()
