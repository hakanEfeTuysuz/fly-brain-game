// Sürüm etiketini (?v=) içerikten üretir ve docs/index.html'e yazar.
//
// Tarayıcı önbelleği eski ve yeni modülleri karıştırmasın diye JS modülleri ve veri dosyaları
// ?v=<etiket> ile yüklenir. Etiket elle değil, docs/js/ ve docs/data/ içeriğinin özetinden (SHA-256)
// üretilir: dosyalar değişmedikçe aynı kalır, herhangi biri değişince kendiliğinden değişir.
//
//   npm run surum            index.html'i günceller
//   npm run surum -- --kontrol   güncel değilse hata verir (testler ve CI bunu çalıştırır)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const HTML = path.join(ROOT, 'index.html');
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.160.0';

// Alt kaynak bütünlüğü (SRI): CDN'den gelen dosyanın SHA-384 özeti. CDN ele geçirilir ya da dosya
// değişirse tarayıcı onu çalıştırmaz. three sürümü ya da kullanılan bir eklenti değişirse bu özetler
// yeniden hesaplanmalı:  curl -s URL | openssl dgst -sha384 -binary | openssl base64 -A
export const INTEGRITY = {
  [`${THREE}/build/three.module.js`]: 'sha384-61S/Nu32S3E5+n+KpCOTb2eRYps6fVKm+9Gz1QBvSePFthb46f063Aa/qe/lykFZ',
  [`${THREE}/examples/jsm/controls/OrbitControls.js`]: 'sha384-qlO/ZugKPxAQUAvTlQoo0QECzxJIJySZmCF/DHdb2Xn/hHndFwX/vfUAC9Hbk6LP',
};

const list = (dir, ext) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).sort();

export function versionTag() {
  const h = crypto.createHash('sha256');
  for (const [dir, ext] of [['js', '.js'], ['data', '.json']]) {
    for (const f of list(dir, ext)) {
      h.update(`${dir}/${f}\0`);
      h.update(fs.readFileSync(path.join(ROOT, dir, f)));
    }
  }
  return h.digest('hex').slice(0, 10);
}

export function render(html, tag = versionTag()) {
  // game.js sayfadan yüklenir; diğer tüm modüller import map üzerinden etiketlenir.
  const modules = list('js', '.js').filter((f) => f !== 'game.js');
  const entries = [
    `  "three": "${THREE}/build/three.module.js"`,
    `  "three/addons/": "${THREE}/examples/jsm/"`,
    ...modules.map((f) => `  "./js/${f}": "./js/${f}?v=${tag}"`),
  ];
  const integrity = Object.entries(INTEGRITY).map(([url, hash]) => `  "${url}": "${hash}"`);
  const map = `<script type="importmap">\n{ "imports": {\n${entries.join(',\n')}\n},\n`
    + `"integrity": {\n${integrity.join(',\n')}\n} }\n</script>`;
  const out = html
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, map)
    .replace(/js\/game\.js\?v=[^"]*/, `js/game.js?v=${tag}`);
  if (!out.includes(map) || !out.includes(`js/game.js?v=${tag}`)) {
    throw new Error('index.html içinde import map ya da game.js betiği bulunamadı');
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = fs.readFileSync(HTML, 'utf8');
  const tag = versionTag();
  const out = render(html, tag);
  if (process.argv.includes('--kontrol')) {
    if (out !== html) {
      console.error(`docs/index.html sürüm etiketi güncel değil (olması gereken: ${tag}). Çalıştır: npm run surum`);
      process.exit(1);
    }
    console.log(`sürüm etiketi güncel: ${tag}`);
  } else {
    if (out !== html) fs.writeFileSync(HTML, out);
    console.log(`sürüm etiketi: ${tag}${out === html ? ' (değişiklik yok)' : ' → docs/index.html güncellendi'}`);
  }
}
