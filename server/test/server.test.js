// Runs the real server and plays the start of a game over the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');

const PORT = 3999;

async function until(check, what, ms = 5000) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > ms) throw new Error(`Timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

test('create, join, refresh and play over the network', async (t) => {
  const server = spawn(process.execPath, [path.join(__dirname, '../index.js')], {
    env: { ...process.env, PORT },
  });
  const sockets = [];
  t.after(() => { sockets.forEach((s) => s.close()); server.kill(); });
  let output = '';
  server.stdout.on('data', (d) => { output += d; });
  await until(() => output.includes('running'), 'server start');

  const connect = () => {
    const socket = io(`http://localhost:${PORT}`, { transports: ['websocket'] });
    sockets.push(socket);
    const p = { socket, room: null };
    socket.on('room', (r) => { p.room = r; });
    return p;
  };
  const a = connect();
  const { code } = await a.socket.emitWithAck('create', { name: 'A', key: 'ka' });
  const b = connect();
  await b.socket.emitWithAck('join', { code: code.toLowerCase(), name: 'B', key: 'kb' });
  const c = connect();
  assert.ok((await c.socket.emitWithAck('join', { code: 'ZZZZZ', name: 'C', key: 'kc' })).gone);
  assert.ok((await c.socket.emitWithAck('join', { code, name: 'B', key: 'kc' })).error);
  await c.socket.emitWithAck('join', { code, name: 'C', key: 'kc' });

  b.socket.emit('start-game'); // not the host
  a.socket.emit('start-game');
  await until(() => c.room?.phase === 'reading', 'start');
  a.socket.emit('begin-questions');
  await until(() => c.room.phase === 'asking' && c.room.turnLeft < c.room.turnTotal, 'clock runs');

  // C refreshes the page: same key, new connection, same target
  const target = c.room.myTarget;
  c.socket.close();
  await until(() => a.room.players[2].connected === false, 'C goes offline');
  const c2 = connect();
  await c2.socket.emitWithAck('join', { code, name: 'C', key: 'kc' });
  await until(() => c2.room, 'C is back');
  assert.equal(c2.room.myTarget, target);

  c2.socket.emit('object', 'leading');
  await until(() => a.room.phase === 'objection' && a.room.canVote, 'witness is asked to rule');
  a.socket.emit('vote', true);
  await until(() => a.room.phase === 'asking' && a.room.ruling?.sustained, 'ruling');

  b.socket.emit('claim');
  await until(() => a.room.phase === 'claim', 'claim');
  a.socket.emit('vote', true);
  await until(() => a.room.phase === 'result', 'hit');
  assert.equal(a.room.players[1].score, 2);
});
