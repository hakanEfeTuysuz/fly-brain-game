"""Mini 3D beyin paneli için bölge yüzeylerini çeker: docs/data/regions.json

Kaynak: Janelia FlyEM Male CNS connectome (male-cns:v1.0, neuPrint), lisans CC BY 4.0.
Bu veri setinde tüm beyin görüntülendiği için her bölgenin SOL ve SAĞ yarıküre yüzeyi ayrı ayrı,
aynı sinekten ölçülmüştür (önceki sürüm hemibrain'in yalnızca sağ yarıküresini alıp aynalıyordu;
o sürüm git geçmişindedir). Beyin modelinin devreleri ise FlyWire'dan gelir: prepare/fetch_flywire.py.

Kullanım:
  export NEUPRINT_APPLICATION_CREDENTIALS=...   (ya da .env dosyası)
  python prepare/fetch_regions.py [--cache KLASÖR]

--cache: indirilen OBJ dosyalarını bu klasöre yazar; klasörde varsa yeniden indirmez.
Beyin dış hattı, flybrains paketindeki male CNS beyin yüzeyinden (JRCFIB2022M_brain.ply) alınır:
  pip install flybrains==0.6.3   (kurulu değilse dış hat atlanır)
"""
import argparse
import json
import os
import time

import numpy as np

DATASET = 'male-cns:v1.0'
OUT = 'docs/data'
VOXEL_UM = 0.008   # neuPrint ROI yüzeyleri 8 nm voksel biriminde

# Mini beyin paneli için bölgeler: oyunun kullandığı devrelerin yaşadığı yerler.
# Mushroom Body bu veri setinde tek yüzey değil; alt bölgeleri birleştirilir.
MB_PARTS = ['CA', 'PED', "a'L", 'aL', "b'L", 'bL', 'gL']
PANEL_ROIS = {
    'AL': ['AL'],      # koku girişi
    'LH': ['LH'],      # doğuştan koku tepkileri
    'MB': MB_PARTS,    # öğrenme
    'LO': ['LO'],      # büyüyen nesne dedektörleri (LC4, LPLC2)
    'LOP': ['LOP'],
    'PVLP': ['PVLP'],  # LC4/LPLC2 aksonlarının Giant Fiber'la buluştuğu yer
}


def to_anatomical_um(v):
    """male-cns voksel → mikron, eksenler (sağ, ön, üst).

    Veri setinin eksenleri: x sağdan sola, y üstten alta, z önden arkaya. Bu, bölge merkezlerinden
    doğrulanır (bkz. check_axes): sağ AL solundakinden küçük x'te, AL arka yapılardan (PB, kaliks)
    küçük z'de, dorsal yapılar (LH, kaliks, PB) ventral yapılardan küçük y'de.
    """
    v = np.asarray(v, np.float64) * VOXEL_UM
    return np.column_stack([-v[:, 0], -v[:, 2], -v[:, 1]])


def check_axes(c):
    """c: bölge → anatomik merkez (sağ, ön, üst). Yönler beklenenden farklıysa durur."""
    assert c['AL_R'][0] > c['AL_L'][0] and c['LO_R'][0] > c['LO_L'][0], 'sağ/sol ekseni ters'
    assert c['AL_R'][1] > c['PB'][1] and c['AL_L'][1] > c['PB'][1], 'ön/arka ekseni ters'
    assert c['LH_R'][2] > c['AL_R'][2] and c['PB'][2] > c['AL_R'][2], 'üst/alt ekseni ters'


def parse_obj(data):
    v, f = [], []
    for line in data.decode().splitlines():
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '):
            f.append([int(x.split('/')[0]) - 1 for x in line.split()[1:4]])
    return np.array(v, np.float64), np.array(f, np.int64)


def merge(parts):
    vs, fs, off = [], [], 0
    for v, f in parts:
        vs.append(v)
        fs.append(f + off)
        off += len(v)
    return np.vstack(vs), np.vstack(fs)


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


def packed(v, f):
    return {'v': np.round(v, 1).ravel().tolist(), 'f': f.ravel().tolist()}


class Fetcher:
    """ROI yüzeylerini neuPrint'ten çeker; --cache verilirse diske yazar ve oradan okur."""

    def __init__(self, cache):
        self.cache = cache
        self.client = None
        if cache:
            os.makedirs(cache, exist_ok=True)

    def mesh(self, roi):
        fn = os.path.join(self.cache, roi.replace("'", 'p').replace('(', '_').replace(')', '') + '.obj') \
            if self.cache else None
        if fn and os.path.exists(fn):
            with open(fn, 'rb') as fh:
                return parse_obj(fh.read())
        data = self._client().fetch_roi_mesh(roi)
        if fn:
            with open(fn, 'wb') as fh:
                fh.write(data)
        time.sleep(0.3)
        return parse_obj(data)

    def _client(self):
        if self.client is None:
            from dotenv import load_dotenv
            from neuprint import Client
            load_dotenv('.env')
            self.client = Client('neuprint.janelia.org', dataset=DATASET,
                                 token=os.environ['NEUPRINT_APPLICATION_CREDENTIALS'])
        return self.client


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache', help='indirilen OBJ dosyaları için klasör')
    args = ap.parse_args()
    fetch = Fetcher(args.cache)

    regions, centers = {}, {}
    for name, parts in PANEL_ROIS.items():
        regions[name] = {}
        for side in 'LR':
            v, f = merge([fetch.mesh(f'{p}({side})') for p in parts])
            v = to_anatomical_um(v)
            centers[f'{name}_{side}'] = v.mean(axis=0)
            v, f = decimate(v, f, cell=7.0)
            regions[name][side] = packed(v, f)
            print(f'{name}({side}): {len(f)} üçgen')

    # Orta hat: iki yana simetrik uzanan merkezi kompleks yapılarının (EB, FB, PB) ortası.
    mids = []
    for roi in ('EB', 'FB', 'PB'):
        v, _ = fetch.mesh(roi)
        v = to_anatomical_um(v)
        centers[roi] = v.mean(axis=0)
        mids.append((v[:, 0].min() + v[:, 0].max()) / 2)
    check_axes(centers)
    midline = round(float(np.mean(mids)), 2)
    print(f'orta hat X = {midline} µm (EB/FB/PB yayılımı {np.std(mids):.2f} µm)')

    out = {
        'source': f'Janelia FlyEM Male CNS ({DATASET}), CC BY 4.0',
        'units': 'µm; eksenler: sağ, ön, üst',
        'midline_x': midline,
        'regions': regions,
    }
    try:
        import flybrains
        import trimesh
        path = os.path.join(os.path.dirname(flybrains.__file__), 'meshes', 'JRCFIB2022M_brain.ply')
        mesh = trimesh.load(path)
        # Yüzey nm biriminde, ROI'lerle aynı uzayda: önce voksele çevrilir
        v = to_anatomical_um(np.asarray(mesh.vertices) / 8.0)
        v, f = decimate(v, np.asarray(mesh.faces), cell=22.0)   # panelde neredeyse saydam: kaba yeter
        out['brain'] = packed(v, f)
        print(f'beyin dış hattı: {len(f)} üçgen')
    except Exception as e:   # noqa: BLE001 — dış hat isteğe bağlı
        print(f'UYARI: beyin dış hattı alınamadı ({e})')
    with open(f'{OUT}/regions.json', 'w') as fh:
        json.dump(out, fh, separators=(',', ':'))
    print(f'regions.json: {os.path.getsize(f"{OUT}/regions.json") / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
