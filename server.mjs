import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {performance} from 'node:perf_hooks';

const page = await readFile(new URL('./index.html', import.meta.url));
const port = Number(process.env.PORT || 8080);
const now = () => performance.now();
const clockId = randomUUID();
let session = null;

// A short noise pulse followed by silence in each half-second of mono PCM.
const packets = Array.from({length: 32}, (_, index) => {
  const packet = Buffer.alloc(4000, 128);
  for (let i = 0; i < 240; i++) {
    const amplitude = (index % 4 === 0 ? 42 : 28) * (1 - i / 240);
    packet[i] = Math.round(128 + (Math.random() * 2 - 1) * amplitude);
  }
  return packet;
});

const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const path = req.url;
  if (req.method === 'GET' && path === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(page);
  }
  const packet = path.match(/^\/pcm\/(\d{1,2})$/);
  if (req.method === 'GET' && packet && Number(packet[1]) < packets.length) {
    res.setHeader('Content-Type', 'application/octet-stream');
    return res.end(packets[Number(packet[1])]);
  }
  if (req.method === 'POST' && ['/start', '/start?mode=drift', '/start?mode=wifi'].includes(path)) {
    if (!session || now() >= session.start + session.count * 500) {
      session = {start: now() + 2500, count: path.endsWith('=drift') ? 240 : 32};
      if (path.endsWith('=wifi')) session.wifi = true;
    }
  } else if (req.method !== 'GET' || path !== '/state') {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({clockId, now: now(), session}));
}).listen(port, '0.0.0.0', () => {
  const actualPort = server.address().port;
  console.log('Mac: http://127.0.0.1:' + actualPort);
  console.log('Open the same Wi-Fi address on both phones:');
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address.family === 'IPv4' && !address.internal) {
      console.log('http://' + address.address + ':' + actualPort);
    }
  }
});
