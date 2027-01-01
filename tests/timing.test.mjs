import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];

function client({clockOffset, outputDelay, timestamp = true, packet, timers, session = {start: 1200, count: 4}}) {
  let serverTime = 1000;
  let state = {clockId: 'a', session};
  const starts = [];
  const stops = [];
  const elements = new Map(['enable', 'start', 'status', 'mode', 'diagnostics', 'trim', 'value']
    .map(name => ['#' + name, {value: '0'}]));
  let poll, context, beforeResponse;
  class AudioContext {
    state = 'running';
    constructor() { context = this; }
    resume() { this.state = 'running'; }
    get currentTime() { return serverTime / 1000; }
    getOutputTimestamp() {
      return timestamp ? {
        performanceTime: serverTime + clockOffset,
        contextTime: this.currentTime - outputDelay / 1000,
      } : {performanceTime: 0, contextTime: 0};
    }
    createOscillator() {
      let index;
      return {
        frequency: {},
        connect: node => node,
        start: at => { index = starts.length; starts.push(at); },
        stop: (at = this.currentTime) => { stops[index] = at; },
      };
    }
    createBuffer(channels, length, rate) {
      assert.equal(channels, 1);
      assert.equal(rate, 8000);
      assert.equal(length, 4000);
      const data = new Float32Array(length);
      return {getChannelData: () => data};
    }
    createBufferSource() {
      return {connect() {}, start: at => starts.push(at), stop() {}};
    }
    createGain() {
      return {gain: {setValueAtTime() {}, exponentialRampToValueAtTime() {}}, connect() {}};
    }
  }
  runInNewContext(script, {
    document: {querySelector: name => elements.get(name)},
    performance: {now: () => serverTime + clockOffset},
    fetch: async (path, {signal}) => {
      if (path.startsWith('/pcm/')) return {ok: true, arrayBuffer: () => packet(path, signal)};
      beforeResponse?.();
      if (!state) throw new Error('Network unavailable');
      return {ok: true, json: async () => ({now: serverTime, ...state})};
    },
    AudioContext,
    AbortController,
    setTimeout: timers?.setTimeout ?? setTimeout,
    clearTimeout: timers?.clearTimeout ?? clearTimeout,
    setInterval: fn => { poll = fn; return 1; },
  });
  return {
    starts,
    stops,
    trim: elements.get('#trim'),
    status: elements.get('#status'),
    start: elements.get('#start'),
    suspendDuringRequest: (fail) => {
      beforeResponse = () => {
        beforeResponse = undefined;
        context.state = 'suspended';
        context.onstatechange();
        if (fail) throw new Error('Network unavailable');
      };
    },
    diagnostics: elements.get('#diagnostics'),
    enable: () => elements.get('#enable').onclick(),
    advance: (time, nextState = state) => { serverTime = time; state = nextState; return poll(); },
  };
}

const iphone = client({clockOffset: 710, outputDelay: 42});
const android = client({clockOffset: -600, outputDelay: 16});
const fallback = client({clockOffset: 300, outputDelay: 0, timestamp: false});
await Promise.all([iphone.enable(), android.enable(), fallback.enable()]);
assert(Math.abs(iphone.starts[1] + 0.042 - 1.2) < 1e-9);
assert(Math.abs(android.starts[1] + 0.016 - 1.2) < 1e-9);
assert(Math.abs(fallback.starts[1] - 1.2) < 1e-9);
await iphone.advance(1005);
assert.equal(iphone.starts.length, 2, 'Repeat poll should not duplicate a scheduled beat');
await iphone.advance(1750);
assert.match(iphone.diagnostics.textContent, /Late beats skipped: 1/);
await iphone.advance(1000, {clockId: 'b', session: {start: 1200, count: 4}});
assert.match(iphone.diagnostics.textContent, /Late beats skipped: 0/);
assert.equal(iphone.starts.length, 3, 'A restarted clock should schedule a new session');
console.log('Simulated client timing, output compensation, fallback, duplicate protection, late beat, and restart checks passed.');

const interrupted = client({clockOffset: 100, outputDelay: 0});
await interrupted.enable();
await interrupted.advance(3300);
assert.equal(interrupted.starts.length, 2, 'Expired beats should stay silent');
assert.match(interrupted.diagnostics.textContent, /Late beats skipped: 3/);
await interrupted.advance(3500);
assert.match(interrupted.diagnostics.textContent, /Late beats skipped: 3/);

for (const requestFails of [false, true]) {
  const paused = client({clockOffset: 100, outputDelay: 0});
  await paused.enable();
  paused.suspendDuringRequest(requestFails);
  await paused.advance(1400);
  assert.equal(paused.starts.length, 2, 'A suspended speaker should not queue another beat');
  assert.equal(paused.status.textContent, 'Tap Enable speaker to resume.');
  assert.equal(paused.start.disabled, true);
  await paused.advance(1450, {clockId: 'a', now: 1550, session: {start: 1200, count: 4}});
  await paused.enable();
  assert(Math.abs(paused.starts[3] - 1.6) < 1e-9, 'Use the new clock sample after audio resumes');
  assert.equal(paused.starts.length, 4, 'A resumed speaker should schedule the next future beat');
}

const reconnecting = client({clockOffset: 100, outputDelay: 0});
await reconnecting.enable();
await reconnecting.advance(1300, null);
assert.match(reconnecting.status.textContent, /Connection lost/);
await reconnecting.advance(1450, {clockId: 'a', now: 1550, session: {start: 1200, count: 4}});
assert.equal(reconnecting.starts.length, 3);
assert(Math.abs(reconnecting.starts[2] - 1.6) < 1e-9, 'Use the new clock sample after a failed poll');

const queued = client({clockOffset: 100, outputDelay: 0});
await queued.enable();
queued.suspendDuringRequest(false);
await queued.advance(1100);
assert(queued.stops[1] < queued.starts[1], 'Cancel the future click when the audio clock pauses');
await queued.advance(1400);
await queued.enable();
assert.equal(queued.starts[3], 1.7, 'Resume on the next shared beat');
assert(queued.stops[3] > queued.starts[3], 'Leave the new beat audible');
assert.match(queued.diagnostics.textContent, /Late beats skipped: 1/);

const briefPause = client({clockOffset: 100, outputDelay: 0});
await briefPause.enable();
briefPause.suspendDuringRequest(false);
await briefPause.advance(1050);
await briefPause.enable();
assert.equal(briefPause.starts[3], 1.2, 'Restore the cancelled beat if its deadline is still ahead');
assert.match(briefPause.diagnostics.textContent, /Late beats skipped: 0/);

const reporting = client({clockOffset: 0, outputDelay: 0});
reporting.trim.value = '24';
await reporting.enable();
assert.equal(reporting.trim.disabled, true);
await reporting.advance(3300);
assert.equal(reporting.trim.disabled, false);
assert.match(reporting.status.textContent, /Test complete/);
assert.match(reporting.diagnostics.textContent, /Delay: 24 ms/);
assert.match(reporting.diagnostics.textContent, /Beats scheduled: 1 of 4/);
assert.match(reporting.diagnostics.textContent, /Late beats skipped: 3/);
const completed = reporting.diagnostics.textContent;
reporting.trim.value = '50';
await reporting.advance(4000);
assert.equal(reporting.diagnostics.textContent, completed, 'Preserve the finished run while adjusting the next delay');
await reporting.advance(4100, {clockId: 'a', session: {start: 4400, count: 32}});
assert.match(reporting.diagnostics.textContent, /Late beats skipped: 0/);
assert.match(reporting.diagnostics.textContent, /Delay: 50 ms/);

const lateArrival = client({clockOffset: 0, outputDelay: 0});
await lateArrival.enable();
await lateArrival.advance(4000, {clockId: 'b', session: {start: 1200, count: 4}});
assert.equal(lateArrival.status.textContent, 'Ready to play.');
assert.doesNotMatch(lateArrival.diagnostics.textContent, /Beats scheduled/);

const wifi = {clockId: 'a', session: {start: 4000, count: 32, wifi: true}};
const devices = [710, -600].map(clockOffset => client({
  clockOffset, outputDelay: 0, session: wifi.session, packet: () => new ArrayBuffer(4000),
}));
for (const device of devices) {
  await device.enable();
  for (let time = 1400; time <= 20000; time += 120) await device.advance(time, wifi);
  assert.equal(device.starts.length, 33, 'Enable click and 32 network packets');
  assert.match(device.diagnostics.textContent, /Missing audio at deadline: 0/);
  assert.match(device.diagnostics.textContent, /Beats scheduled: 32 of 32/);
}
assert.deepEqual(devices[0].starts.slice(1), devices[1].starts.slice(1));

let failedAttempts = 0;
const loss = client({clockOffset: 10, outputDelay: 0, session: wifi.session,
  packet: path => {
    if (path === '/pcm/0') failedAttempts++;
    return new ArrayBuffer(path === '/pcm/0' ? 0 : 4000);
  }});

await loss.enable();
await loss.advance(3000, wifi);
await loss.advance(3200);
await loss.advance(3400);
assert.equal(failedAttempts, 2, 'Limit retries for a repeatedly truncated packet');
await loss.advance(4100);
await loss.advance(4300);
assert.match(loss.diagnostics.textContent, /Missing audio at deadline: 1/);
assert.equal(loss.starts.at(-1), 4.5, 'Recover on the shared deadline after a malformed packet');

// Drive the request timeout independently of the browser's scheduling clock.
const pendingTimers = new Map();
const timers = {
  setTimeout(fn, ms) { pendingTimers.set(fn, ms); return fn; },
  clearTimeout(fn) { pendingTimers.delete(fn); },
};
let attempts = 0;
const slow = client({
  clockOffset: 100, outputDelay: 0, session: wifi.session, timers,
  packet(path, signal) {
    if (path === '/pcm/0' && ++attempts === 1) {
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    }
    return new ArrayBuffer(4000);
  },
});
await slow.enable();
await slow.advance(2500);
assert.equal(pendingTimers.size, 1);
const [[abort, wait]] = pendingTimers;
assert(wait < 1500, 'Leave time to retry a stalled audio download before playback');
await slow.advance(2500 + wait);
abort();
await new Promise(resolve => setImmediate(resolve));
await slow.advance(3300);
await slow.advance(3800);
await new Promise(resolve => setImmediate(resolve));
assert.equal(attempts, 2);
assert.equal(slow.starts[1], 4, 'The retry should preserve the first playback deadline');
assert.match(slow.diagnostics.textContent, /Missing audio at deadline: 0/);
assert.equal(pendingTimers.size, 0);
