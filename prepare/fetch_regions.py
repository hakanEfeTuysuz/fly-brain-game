"""Mini 3D beyin paneli için hemibrain bölge yüzeylerini neuPrint'ten çeker: docs/data/regions.json

(Beyin modelinin devreleri FlyWire'dan gelir: prepare/fetch_flywire.py. Bu betiğin ilk sürümü
devreleri de hemibrain'den çekiyordu; o sürüm git geçmişindedir.)

Kullanım:
  export NEUPRINT_APPLICATION_CREDENTIALS=...   (ya da .env dosyası)
  python prepare/fetch_regions.py
"""
import json
import os
import time

import numpy as np
from dotenv import load_dotenv
from neuprint import Client

load_dotenv('.env')
DATASET = 'hemibrain:v1.2.1'
OUT = 'docs/data'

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

    # Bölge yüzeyleri (mikron, anatomik eksenler)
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
