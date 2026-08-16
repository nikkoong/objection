const cfg = require('./config/gameConfig.json');

// In-memory store of all rooms
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createRoom(hostId, hostName) {
  const code = generateRoomCode();
  const room = {
    code,
    hostId,
    phase: 'waiting', // waiting | playing | round-end
    round: 0,
    witnessIndex: 0,
    activeLawyerIndex: 0,
    scenario: null,
    targets: {}, // { playerId: targetText }
    pendingObjection: null, // { lawyerId, lawyerName } while an objection is awaiting ruling
    lastActivity: Date.now(),
    usedScenarios: [], // track which scenarios have been played this session
    departedPlayers: {}, // { nameLower: playerSnapshot } — departed mid-game, can rejoin by name
    players: [
      {
        id: hostId,
        name: hostName,
        score: 0,
        objectionTokens: cfg.tokens.defaultPerLawyer,
        role: 'lawyer', // assigned on start
        socketId: hostId,
        connected: true,
      },
    ],
    timer: {
      durationSec: 60, // waiting-room default: 1 minute per lawyer (minimum 1 lawyer)
      remainingSec: 60,
      isAuto: true,
      running: false,
    },
    timerInterval: null,
  };
  rooms.set(code, room);
  return room;
}

function getRoom(code) {
  return rooms.get(code) || null;
}

function addPlayer(code, playerId, playerName, socketId) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found' };

  // Validate name
  const name = (playerName || '').trim().slice(0, 20);
  if (!name) return { error: 'Name cannot be empty' };

  // 1. Reconnect by playerId (same browser/device)
  const existingById = room.players.find((p) => p.id === playerId);
  if (existingById) {
    if (existingById._reconnectTimeout) {
      clearTimeout(existingById._reconnectTimeout);
      delete existingById._reconnectTimeout;
    }
    existingById.socketId = socketId;
    existingById.connected = true;
    existingById.name = name;
    return { room };
  }

  // 2. Reconnect by username (different device / lost playerId) — allowed at any phase
  const existingByName = room.players.find(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  );
  if (existingByName) {
    if (existingByName._reconnectTimeout) {
      clearTimeout(existingByName._reconnectTimeout);
      delete existingByName._reconnectTimeout;
    }
    const oldId = existingByName.id;
    // Re-bind to new socket and playerId so targets/scores/tokens follow
    existingByName.socketId = socketId;
    existingByName.connected = true;
    existingByName.id = playerId;
    // Migrate targets map key if needed
    if (room.targets && room.targets[oldId] !== undefined) {
      room.targets[playerId] = room.targets[oldId];
      delete room.targets[oldId];
    }
    // Migrate hostId
    if (room.hostId === oldId) room.hostId = playerId;
    return { room };
  }

  // 3. Restore a player who explicitly left mid-game — matched by name
  const departedKey = name.toLowerCase();
  const departed = room.departedPlayers && room.departedPlayers[departedKey];
  if (departed) {
    const oldId = departed.id;
    departed.id = playerId;
    departed.socketId = socketId;
    departed.connected = true;
    delete room.departedPlayers[departedKey];
    room.players.push(departed);
    // Migrate targets map key
    if (room.targets && room.targets[oldId] !== undefined) {
      room.targets[playerId] = room.targets[oldId];
      delete room.targets[oldId];
    }
    if (room.hostId === oldId) room.hostId = playerId;
    return { room };
  }

  // 4. Truly new player — only allowed in waiting phase
  if (room.phase !== 'waiting') return { error: 'Game already in progress' };
  if (room.players.length >= cfg.players.max) {
    return { error: `Room is full (max ${cfg.players.max} players)` };
  }

  room.players.push({
    id: playerId,
    name,
    score: 0,
    objectionTokens: cfg.tokens.defaultPerLawyer,
    role: 'lawyer',
    socketId,
    connected: true,
  });
  return { room };
}

// Remove a player by their persistent playerId (used after grace-period expires)
function removePlayerById(code, playerId) {
  const room = rooms.get(code);
  if (!room) return null;

  const leaving = room.players.find((p) => p.id === playerId);

  // During an active game, preserve the player's data so they can rejoin by name
  if (leaving && room.phase !== 'waiting') {
    room.departedPlayers = room.departedPlayers || {};
    room.departedPlayers[leaving.name.toLowerCase()] = {
      ...leaving,
      socketId: null,
      connected: false,
      _reconnectTimeout: undefined,
    };
  }

  room.players = room.players.filter((p) => p.id !== playerId);

  if (room.players.length === 0) {
    clearTimerInterval(room);
    rooms.delete(code);
    return null;
  }

  if (!room.players.find((p) => p.id === room.hostId)) {
    room.hostId = room.players[0].id;
  }

  if (room.witnessIndex >= room.players.length) {
    room.witnessIndex = 0;
  }

  if (leaving && leaving.role === 'witness' && room.phase === 'playing') {
    room._witnessDisconnected = true;
  }

  return room;
}

function startGame(code, scenarios, targets, timerSec) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found' };
  if (room.phase !== 'waiting') return { error: 'Game already started' };
  if (room.players.length < cfg.players.min) {
    return { error: `Need at least ${cfg.players.min} players` };
  }
  if (room.players.length > cfg.players.max) {
    return { error: `Too many players (max ${cfg.players.max})` };
  }

  // Clamp timer to configured range
  const rawTimer = Number(timerSec) || 0;
  const clampedTimer =
    rawTimer >= cfg.timer.minSec && rawTimer <= cfg.timer.maxSec ? rawTimer : null;

  // Assign witness: player at witnessIndex
  const witnessIdx = room.witnessIndex % room.players.length;
  const isLargeGame = room.players.length >= cfg.tokens.largeGameThreshold;
  const tokenCount = isLargeGame
    ? cfg.tokens.largeGamePerLawyer
    : cfg.tokens.defaultPerLawyer;

  // Default timer: 1 minute per lawyer (everyone except the witness)
  const lawyerCount = room.players.length - 1;
  const autoTimerSec = Math.min(
    Math.max(lawyerCount * 60, cfg.timer.minSec),
    cfg.timer.maxSec
  );
  const timerDuration = clampedTimer || autoTimerSec;

  room.players.forEach((p, i) => {
    p.role = i === witnessIdx ? 'witness' : 'lawyer';
    p.objectionTokens = p.role === 'lawyer' ? tokenCount : 0;
    p.score = p.score || 0;
  });
  // Pick a scenario not yet used this session; reset pool when all have been used
  let available = scenarios.filter((s) => !room.usedScenarios.includes(s));
  if (available.length === 0) {
    room.usedScenarios = [];
    available = [...scenarios];
  }
  const scenario = available[Math.floor(Math.random() * available.length)];
  room.usedScenarios.push(scenario);
  room.scenario = scenario;

  // Assign targets to lawyers — no duplicates within a round
  const lawyers = room.players.filter((p) => p.role === 'lawyer');
  const shuffledTargets = shuffle(targets);
  room.targets = {};
  lawyers.forEach((lawyer, i) => {
    room.targets[lawyer.id] = shuffledTargets[i % shuffledTargets.length];
  });

  // First active lawyer: first lawyer in player order
  const firstLawyerIdx = room.players.findIndex((p) => p.role === 'lawyer');
  room.activeLawyerIndex = firstLawyerIdx;

  room.phase = 'playing';
  room.round += 1;
  room.pendingObjection = null;
  room._timerPausedByObjection = false;
  room.roundResult = null;
  room.departedPlayers = {}; // clear departed roster at start of each round
  room.timer = {
    ...room.timer,
    durationSec: timerDuration,
    remainingSec: timerDuration,
    running: false,
  };

  return { room };
}

function rotateLawyer(code) {
  const room = rooms.get(code);
  if (!room || room.phase !== 'playing') return null;

  const lawyers = room.players
    .map((p, i) => ({ ...p, idx: i }))
    .filter((p) => p.role === 'lawyer');

  if (lawyers.length === 0) return room;

  const currentPos = lawyers.findIndex((l) => l.idx === room.activeLawyerIndex);
  const nextPos = (currentPos + 1) % lawyers.length;
  room.activeLawyerIndex = lawyers[nextPos].idx;

  return room;
}

function spendToken(code, playerId) {
  const room = rooms.get(code);
  if (!room) return null;
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return null;
  if (player.objectionTokens > 0) player.objectionTokens -= 1;
  return room;
}

function awardPoints(code, playerId, points) {
  const room = rooms.get(code);
  if (!room) return null;
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return null;
  player.score += points;
  return room;
}

function endRound(code, reason, winnerLawyerId) {
  const room = rooms.get(code);
  if (!room) return null;
  if (room.phase !== 'playing') return null;
  clearTimerInterval(room);
  room.timer.running = false;
  room.phase = 'round-end';
  room._timerPausedByObjection = false;
  room.pendingObjection = null;

  // Check if anyone has reached the win score
  const winScore = cfg.scoring.winScore;
  const gameWinner = room.players.reduce(
    (best, p) => (p.score > (best?.score ?? -1) ? p : best),
    null
  );
  const gameOver = winScore > 0 && gameWinner && gameWinner.score >= winScore;

  room.roundResult = {
    reason,
    winnerLawyerId: winnerLawyerId || null,
    gameOver: gameOver ? { winnerId: gameWinner.id } : null,
  };
  return room;
}

function nextRound(code, scenarios, targets) {
  const room = rooms.get(code);
  if (!room) return { error: 'Room not found' };

  // Don't start another round if the game has already been won
  if (room.roundResult?.gameOver) return { error: 'Game over' };

  // Rotate witness clockwise
  room.witnessIndex = (room.witnessIndex + 1) % room.players.length;
  // Reset to 'waiting' so startGame's phase guard passes
  room.phase = 'waiting';
  return startGame(code, scenarios, targets, room.timer.isAuto ? null : room.timer.durationSec);
}

function setTimer(code, action) {
  const room = rooms.get(code);
  if (!room || room.phase !== 'playing') return null;

  if (action === 'start') {
    room.timer.running = true;
  } else if (action === 'pause') {
    room.timer.running = false;
    clearTimerInterval(room);
  } else if (action === 'reset') {
    clearTimerInterval(room);
    room.timer.remainingSec = room.timer.durationSec;
    room.timer.running = false;
  }

  return room;
}

function tickTimer(code) {
  const room = rooms.get(code);
  if (!room || !room.timer.running) return null;
  if (room.timer.remainingSec > 0) {
    room.timer.remainingSec -= 1;
  }
  return room;
}

function clearTimerInterval(room) {
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
}

// Build a sanitized room state safe to send to a specific player
function getRoomStateFor(room, playerId) {
  const state = {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    round: room.round,
    witnessIndex: room.witnessIndex,
    scenario: room.scenario,
    activeLawyerIndex: room.activeLawyerIndex,
    roundResult: room.roundResult || null,
    pendingObjection: room.pendingObjection || null,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      objectionTokens: p.objectionTokens,
      role: p.role,
      connected: p.connected !== false, // true unless explicitly marked false
    })),
    timer: { ...room.timer },
    winScore: cfg.scoring.winScore,
    myTarget: room.targets[playerId] || null,
    // During round-end, reveal all targets
    allTargets: room.phase === 'round-end' ? room.targets : null,
  };
  return state;
}

function cleanupStaleRooms(maxAgeMs = 2 * 60 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  for (const [code, room] of rooms) {
    if ((room.lastActivity || 0) < cutoff) {
      clearTimerInterval(room);
      rooms.delete(code);
      console.log('Expired stale room:', code);
    }
  }
}

function findRoomBySocketId(socketId) {
  for (const room of rooms.values()) {
    if (room.players.find((p) => p.socketId === socketId)) {
      return room;
    }
  }
  return null;
}

module.exports = {
  cfg,
  createRoom,
  getRoom,
  addPlayer,
  removePlayerById,
  startGame,
  rotateLawyer,
  spendToken,
  awardPoints,
  endRound,
  nextRound,
  deleteRoom: (code) => {
    const room = rooms.get(code);
    if (room) { clearTimerInterval(room); rooms.delete(code); }
  },
  setTimer,
  tickTimer,
  clearTimerInterval,
  getRoomStateFor,
  findRoomBySocketId,
  cleanupStaleRooms,
};
