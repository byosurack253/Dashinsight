import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function bundle() {
  const esbuild = await import('/tmp/esbuild-p001/node_modules/esbuild/lib/main.js').catch(() => null);
  if (!esbuild) throw new Error('esbuild bundle missing');
  await esbuild.build({
    entryPoints: [join(root, 'tests/browser-entry.ts')],
    bundle: true,
    format: 'esm',
    outfile: join(root, 'tests/browser-bundle.js'),
    platform: 'browser',
  });
}

const html = `<!doctype html><html><body><script type="module" src="/tests/browser-bundle.js"></script></body></html>`;

function startServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      if (req.url?.startsWith('/tests/browser-bundle.js')) {
        res.writeHead(200, { 'content-type': 'text/javascript' });
        res.end(readFileSync(join(root, 'tests/browser-bundle.js')));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function withChrome(fn) {
  const child = spawn('google-chrome', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9223',
    '--user-data-dir=/tmp/dashinsight-chrome-p001-debug', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve) => setTimeout(resolve, 900));
  try {
    return await fn();
  } finally {
    child.kill('SIGKILL');
  }
}

async function openTab(origin) {
  const created = await fetch('http://127.0.0.1:9223/json/new?' + encodeURIComponent(origin), { method: 'PUT' }).then((r) => r.json());
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  let id = 0;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const messageId = ++id;
    const onMessage = (event) => {
      const payload = JSON.parse(String(event.data));
      if (payload.id === messageId) {
        ws.removeEventListener('message', onMessage);
        if (payload.error) reject(new Error(payload.error.message));
        else resolve(payload.result);
      }
    };
    ws.addEventListener('message', onMessage);
    ws.send(JSON.stringify({ id: messageId, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: origin });
  for (let i = 0; i < 20; i++) {
    const ready = await send('Runtime.evaluate', { expression: 'Boolean(window.dashinsightTest)', returnByValue: true });
    if (ready.result.value) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return {
    async call(expr) {
      const result = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'evaluate failed');
      return result.result.value;
    },
    close() { ws.close(); },
  };
}

await bundle();
const server = await startServer();
const origin = `http://127.0.0.1:${server.address().port}/`;
const report = { passed: [], failed: [] };

try {
  await withChrome(async () => {
    const tab1 = await openTab(origin);
    await tab1.call('dashinsightTest.reset()');
    await tab1.call('dashinsightTest.seedLegacy()');
    const legacy = await tab1.call('dashinsightTest.load()');
    if (legacy.status !== 'legacy') report.failed.push({ name: 'legacy import', legacy });
    else report.passed.push('web legacy import stays legacy on open');

    try {
      await tab1.call(`dashinsightTest.migrate(${JSON.stringify(legacy.raw)})`);
    } catch (error) {
      const after = await tab1.call('dashinsightTest.load()');
      report.failed.push({ name: 'migrate', error: String(error), after });
      throw error;
    }
    await tab1.call('dashinsightTest.add(10)');
    const tab2 = await openTab(origin);
    await Promise.all([tab1.call('dashinsightTest.add(20)'), tab2.call('dashinsightTest.add(30)')]);
    const loaded = await tab2.call('dashinsightTest.load()');
    const sum = loaded.data.deliveries.reduce((a, d) => a + d.total, 0);
    const preexisting = loaded.data.deliveries.some((d) => d.id === 'pre-1');
    if (loaded.status === 'ok' && sum === 65 && preexisting) report.passed.push('two tabs cold reader sees $60 plus preexisting $5');
    else report.failed.push({ name: 'two tabs', loaded, sum, preexisting });

    const interrupted = await tab1.call('dashinsightTest.interrupt()');
    if (interrupted.rolledBack) report.passed.push('idb interruption rolled back');
    else report.failed.push({ name: 'interrupt', interrupted });

    const dump = await tab1.call('dashinsightTest.exportDump()');
    await tab1.call(`dashinsightTest.restore(${JSON.stringify(dump)})`);
    const restored = await tab1.call('dashinsightTest.loadRestore()');
    const restoredSum = restored.data.deliveries.reduce((a, d) => a + d.total, 0);
    if (restored.status === 'ok' && restoredSum === 65) report.passed.push('export/restore compatible reader');
    else report.failed.push({ name: 'restore', restored, restoredSum });

    tab1.close();
    tab2.close();
  });
  await withChrome(async () => {
    const cold = await openTab(origin);
    const loaded = await cold.call('dashinsightTest.load()');
    const sum = loaded.data.deliveries.reduce((a, d) => a + d.total, 0);
    const preexisting = loaded.data.deliveries.some((d) => d.id === 'pre-1');
    if (loaded.status === 'ok' && sum === 65 && preexisting) report.passed.push('web cold restart retained $60 plus preexisting row');
    else report.failed.push({ name: 'cold restart', loaded, sum, preexisting });
    cold.close();
  });
} catch (error) {
  report.failed.push({ name: 'chrome', error: String(error) });
}

server.close();
writeFileSync('/tmp/p0-01-idb-browser-output.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.failed.length) process.exit(1);
