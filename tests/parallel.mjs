// Birbirinden bağımsız simülasyonları (farklı tohum/harita) ayrı worker thread'lerde aynı anda
// çalıştırır. Sonuçlar seri çalıştırmayla birebir aynıdır; yalnızca süre kısalır.
import os from 'node:os';
import { Worker } from 'node:worker_threads';

const SIMS = new URL('./sims.mjs', import.meta.url).href;
const WORKER = `
  import { parentPort, workerData } from 'node:worker_threads';
  const sims = await import(workerData.module);
  parentPort.postMessage(sims[workerData.name](...workerData.args));
`;

function runOne(name, args, module) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(`data:text/javascript,${encodeURIComponent(WORKER)}`),
      { workerData: { module, name, args } });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', (code) => { if (code !== 0) reject(new Error(`${name} worker çıkış kodu ${code}`)); });
  });
}

/**
 * Bir modüldeki (varsayılan: tests/sims.mjs) `name` fonksiyonunu her argüman listesi için paralel
 * çalıştırır (sıra korunur).
 */
export async function parallel(name, argsList, limit = Math.max(2, os.availableParallelism() - 1), module = SIMS) {
  const results = new Array(argsList.length);
  let next = 0;
  const lane = async () => {
    while (next < argsList.length) {
      const i = next++;
      results[i] = await runOne(name, argsList[i], module);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, argsList.length) }, lane));
  return results;
}
