const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const game = require('./game');

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3001;

const app = express();
const server = http.createServer(app);

// The client always talks to its own origin: this server in production, and
// Vite's proxy in development. So no other origin needs access.
// Sleeping phones often vanish without saying goodbye, so check on them often.
const io = new Server(server, { pingInterval: 10_000, pingTimeout: 10_000 });

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

if (IS_PROD) {
  const dist = path.join(__dirname, '../client/dist');
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

function broadcast(room) {
  for (const player of room.players) {
    if (player.socketId) io.to(player.socketId).emit('room', game.viewFor(room, player));
  }
}

const text = (value) => (typeof value === 'string' ? value : '');

io.on('connection', (socket) => {
  let room = null;
  let player = null;

  function enter(result, ack) {
    if (result.error) return ack({ error: result.error });
    if (room && room !== result.room) leave();
    room = result.room;
    player = result.player;
    room.lastActivity = Date.now();
    ack({ code: room.code });
    broadcast(room);
  }

  function leave() {
    if (room && player && player.socketId === socket.id) {
      game.removePlayer(room, player.id);
      broadcast(room);
    }
    room = null;
    player = null;
  }

  // Run a game action for this socket's own player, then tell the room
  function on(event, action) {
    socket.on(event, (value) => {
      if (!room || player.socketId !== socket.id || !room.players.includes(player)) return;
      room.lastActivity = Date.now();
      action(room, player, value);
      broadcast(room);
    });
  }

  socket.on('create', (msg, ack) => {
    if (typeof ack !== 'function') return;
    enter(game.createRoom(text(msg?.name), text(msg?.key) || socket.id, socket.id), ack);
  });

  socket.on('join', (msg, ack) => {
    if (typeof ack !== 'function') return;
    const found = game.rooms.get(text(msg?.code).trim().toUpperCase());
    if (!found) return ack({ error: 'No game with that code', gone: true });
    const result = game.addPlayer(found, text(msg.name), text(msg.key) || socket.id, socket.id);
    enter({ ...result, room: found }, ack);
  });

  // A phone waking up asks this to find out whether its connection still works
  socket.on('hello', (ack) => { if (typeof ack === 'function') ack(); });

  on('start-game', game.startGame);
  on('begin-questions', game.beginQuestions);
  on('object', game.object);
  on('vote', game.vote);
  on('claim', game.claim);
  on('guess', game.guess);
  on('hunch', game.hunch);
  on('rest', game.rest);
  on('next-case', game.nextCase);
  on('play-again', game.playAgain);
  socket.on('leave', leave);

  // Keep the seat for a while, so a refresh or a dropped signal is harmless
  socket.on('disconnect', () => {
    if (!room || !player || player.socketId !== socket.id) return;
    game.setOffline(room, player);
    broadcast(room);
  });
});

setInterval(() => {
  for (const room of game.rooms.values()) {
    const left = game.removeAbsent(room);
    if (game.tick(room) || left) broadcast(room);
  }
}, 1000);

setInterval(() => game.removeStaleRooms(), 10 * 60 * 1000);

server.listen(PORT, () => console.log(`OBJECTION! server running on http://localhost:${PORT}`));
