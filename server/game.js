// All the rules of Objection. Nothing here touches the network or the real
// clock: index.js calls tick() once a second and sends out viewFor().
const cfg = require('./config/gameConfig.json');
const targetText = require('./config/targets.json');
// Each case lists the targets that suit it by their name in targets.json
const allCases = require('./config/cases.json').map((c) => ({
  ...c, targets: c.targets.map((t) => targetText[t]),
}));

const OBJECTION_TYPES = ['leading', 'relevance', 'vague', 'speculation', 'compound'];

// lobby → reading → (asking ⇄ objection → claim or guess → result) per lawyer
//       → case-end → reading … → game-over
const IN_CASE = ['reading', 'asking', 'objection', 'claim', 'guess', 'result'];

const rooms = new Map();

const freshStats = () => ({
  score: 0,
  hits: 0,      // said on their turn
  guesses: 0,   // targets worked out as witness
  escapes: 0,   // the witness never worked out their target
  spotted: 0,   // targets worked out while playing along
  sustained: 0, // objections the court agreed with
});

// Everyone goes home with one title. The first that fits is the one they get.
const TITLES = [
  ['hits', 'Smooth talker'],
  ['guesses', 'Mind reader'],
  ['spotted', 'Sharp ear'],
  ['escapes', 'Poker face'],
  ['sustained', 'Loudest lawyer'],
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

const find = (room, id) => room.players.find((p) => p.id === id);
// While the host is away, the first player who is here stands in
const hostOf = (room) => (find(room, room.hostId)?.connected
  ? room.hostId
  : room.players.find((p) => p.connected)?.id ?? room.hostId);
const inCase = (room) => IN_CASE.includes(room.phase);

// First id in the queue whose player is here, preferring someone online
function firstPresent(room, queue) {
  return queue.find((id) => find(room, id)?.connected) ?? queue.find((id) => find(room, id));
}

function take(queue, id) {
  const i = queue.indexOf(id);
  if (i !== -1) queue.splice(i, 1);
}

// ── Rooms and players ────────────────────────────────────────────────────────

function createRoom(name, key, socketId) {
  const room = {
    code: newCode(),
    phase: 'lobby',
    hostId: null,
    players: [],
    departed: {}, // lower-case name → player who left mid-game and may return
    nextSeat: 1,
    usedCases: [],
    lastActivity: Date.now(),
  };
  const result = addPlayer(room, name, key, socketId);
  if (result.error) return result;
  room.hostId = result.player.id;
  rooms.set(room.code, room);
  return { room, player: result.player };
}

function addPlayer(room, rawName, key, socketId) {
  const name = String(rawName || '').trim().slice(0, 14);
  if (!name) return { error: 'Enter your name' };
  const lower = name.toLowerCase();

  // The same browser coming back
  let player = room.players.find((p) => p.key === key);
  if (!player) {
    // The same person on another device, or a returning player
    const namesake = room.players.find((p) => p.name.toLowerCase() === lower);
    if (namesake?.connected) return { error: `Someone is already called ${namesake.name}` };
    player = namesake;
  }
  if (player) {
    // First one back after everybody dropped: the others get time to return too
    if (!room.players.some((p) => p.connected)) room.players.forEach((p) => { p.offlineSince = Date.now(); });
    Object.assign(player, { key, socketId, connected: true });
    return { player };
  }

  if (room.departed[lower]) {
    player = room.departed[lower];
    delete room.departed[lower];
    Object.assign(player, { key, socketId, connected: true });
    room.players.push(player);
    room.players.sort((a, b) => a.seat - b.seat);
    if (inCase(room)) dealIn(room, player);
    return { player };
  }

  if (room.phase !== 'lobby') return { error: 'That game has already started' };
  if (room.players.length >= cfg.players.max) return { error: `That game is full (${cfg.players.max} players)` };

  const seat = room.nextSeat++;
  player = {
    id: `p${seat}`, // public; `key` is the private one that proves who you are
    seat, key, socketId, name,
    connected: true, objected: false, pastTargets: [], ...freshStats(),
  };
  room.players.push(player);
  return { player };
}

// Give a player a target nobody else has, and one they have not had before if possible
function dealTarget(room, player) {
  const spare = room.spareTargets;
  if (spare.length === 0) return false;
  const fresh = spare.findIndex((t) => !player.pastTargets.includes(t));
  const [target] = spare.splice(Math.max(0, fresh), 1);
  room.targets[player.id] = target;
  player.pastTargets.push(target);
  return true;
}

// A returning player who has no target yet joins the end of this case's queue
function dealIn(room, player) {
  if (player.id === room.witnessId || room.targets[player.id]) return;
  if (!dealTarget(room, player)) return;
  room.toAsk.push(player.id);
  player.objected = false;
}

function setOffline(room, player) {
  player.connected = false;
  player.offlineSince = Date.now();
  player.socketId = null;
  settle(room);
}

// Give up on players who have been gone too long. Phones drop the connection
// whenever someone opens another app, such as to text the invite, so be patient
// in the lobby and when nobody at all is connected.
function removeAbsent(room, now = Date.now()) {
  const playing = inCase(room) || room.phase === 'case-end';
  const patience = playing && room.players.some((p) => p.connected) ? cfg.awaySec.game : cfg.awaySec.lobby;
  const gone = room.players.filter((p) => !p.connected && now - p.offlineSince > patience * 1000);
  gone.forEach((p) => removePlayer(room, p.id));
  return gone.length > 0;
}

function removePlayer(room, id) {
  const player = find(room, id);
  if (!player) return;
  room.players = room.players.filter((p) => p !== player);
  player.connected = false;
  player.socketId = null;

  if (room.players.length === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === id) room.hostId = (room.players.find((p) => p.connected) || room.players[0]).id;
  if (room.phase === 'lobby') return;

  room.departed[player.name.toLowerCase()] = player;
  if (room.phase === 'game-over') return;

  if (room.players.length < 2) {
    endGame(room);
  } else if (inCase(room) && id === room.witnessId) {
    // Nobody has asked yet: let them take the stand later if they come back
    if (room.results.length === 0) room.toWitness.push(id);
    endCase(room);
  } else if (['asking', 'objection', 'claim', 'guess'].includes(room.phase) && id === room.askerId) {
    nextTurn(room);
  } else if (room.phase === 'objection' && id === room.objection.byId) {
    backToAsking(room);
  } else if (room.phase === 'case-end' && !firstPresent(room, room.toWitness)) {
    endGame(room);
  } else {
    settle(room);
  }
}

// ── Game flow ────────────────────────────────────────────────────────────────

function startGame(room, by) {
  if (room.phase !== 'lobby') return;
  if (by.id !== hostOf(room)) return;
  const here = room.players.filter((p) => p.connected).length;
  if (here < cfg.players.min) return;
  const laps = cfg.laps[here] || 1;
  const ids = room.players.map((p) => p.id);
  room.toWitness = Array.from({ length: laps }, () => ids).flat();
  room.turnSec = cfg.turnSec[here];
  room.caseNumber = 0;
  room.players.forEach((p) => Object.assign(p, freshStats()));
  startCase(room);
}

function startCase(room) {
  room.witnessId = firstPresent(room, room.toWitness);
  take(room.toWitness, room.witnessId);
  room.caseNumber += 1;

  let unused = allCases.filter((c) => !room.usedCases.includes(c.charge));
  if (unused.length === 0) {
    room.usedCases = [];
    unused = allCases;
  }
  const picked = shuffle(unused)[0];
  room.usedCases.push(picked.charge);
  room.case = picked;

  // Lawyers ask in seat order, starting after the witness
  const at = room.players.findIndex((p) => p.id === room.witnessId);
  const lawyers = [...room.players.slice(at + 1), ...room.players.slice(0, at)];
  const targets = shuffle(picked.targets);
  room.toAsk = lawyers.map((p) => p.id);
  room.targets = {};
  room.spareTargets = targets;
  lawyers.forEach((p) => dealTarget(room, p));
  room.players.forEach((p) => { p.objected = false; });

  room.results = [];
  room.hunches = {};
  room.askerId = null;
  room.objection = null;
  room.lastRuling = null;
  room.phase = 'reading';
}

function beginQuestions(room, by) {
  if (room.phase !== 'reading' || by.id !== room.witnessId) return;
  nextTurn(room);
}

function nextTurn(room) {
  room.objection = null;
  room.lastRuling = null;
  const id = firstPresent(room, room.toAsk);
  if (!id) return endCase(room);
  take(room.toAsk, id);
  room.askerId = id;
  room.turnLeft = room.turnSec;
  room.turnTotal = room.turnSec;
  room.phase = 'asking';
}

function endCase(room) {
  room.askerId = null;
  room.objection = null;
  if (firstPresent(room, room.toWitness)) room.phase = 'case-end';
  else endGame(room);
}

function nextCase(room, by) {
  if (room.phase !== 'case-end') return;
  if (by.id !== firstPresent(room, room.toWitness) && by.id !== hostOf(room)) return;
  startCase(room);
}

// Most points wins, then most correct guesses; anyone still level shares it
function endGame(room) {
  const best = [...room.players].sort((a, b) => b.score - a.score || b.guesses - a.guesses)[0];
  room.winnerIds = room.players
    .filter((p) => p.score === best.score && p.guesses === best.guesses)
    .map((p) => p.id);
  room.titles = giveTitles(room.players);
  room.askerId = null;
  room.phase = 'game-over';
}

function giveTitles(players) {
  const titles = {};
  for (const [stat, title] of TITLES) {
    const best = Math.max(...players.map((p) => p[stat]));
    if (best === 0) continue;
    players.filter((p) => p[stat] === best && !titles[p.id]).forEach((p) => { titles[p.id] = title; });
  }
  players.forEach((p) => { titles[p.id] ??= 'Good sport'; });
  return titles;
}

function playAgain(room, by) {
  if (room.phase !== 'game-over' || by.id !== hostOf(room)) return;
  room.phase = 'lobby';
  room.departed = {};
  room.players.forEach((p) => Object.assign(p, freshStats()));
}

// ── A lawyer's turn ──────────────────────────────────────────────────────────

function startStep(room, phase) {
  room.phase = phase;
  room.stepLeft = cfg.stepSec[phase];
  room.votes = {};
}

function finishTurn(room, outcome) {
  const asker = find(room, room.askerId);
  const witness = find(room, room.witnessId);
  if (outcome === 'hit') {
    asker.score += cfg.scoring.hit;
    asker.hits += 1;
  } else if (outcome === 'guessed' || outcome === 'refused') {
    // A thrown-out claim gives the target away, so the witness gets the point.
    // Otherwise a false claim would be a free way to dodge the guess.
    witness.score += cfg.scoring.guess;
    witness.guesses += 1;
  }
  const target = room.targets[asker.id];
  // Only a turn that went to a guess has anything for the others to spot
  const spotters = ['guessed', 'missed'].includes(outcome)
    ? room.players.filter((p) => room.hunches[p.id] === target)
    : [];
  spotters.forEach((p) => { p.spotted += 1; });
  if (outcome === 'missed') asker.escapes += 1;
  room.results.push({
    lawyerId: asker.id, name: asker.name, target, outcome, spottedBy: spotters.map((p) => p.id),
  });
  startStep(room, 'result');
}

function startGuess(room) {
  const real = room.targets[room.askerId];
  const seen = room.results.map((r) => r.target);
  const others = shuffle(room.case.targets.filter((t) => t !== real));
  // Targets already revealed this case would be easy to rule out, so use them last
  const decoys = [...others.filter((t) => !seen.includes(t)), ...others.filter((t) => seen.includes(t))];
  room.options = shuffle([real, ...decoys.slice(0, cfg.guessOptions - 1)]);
  room.hunches = {};
  startStep(room, 'guess');
}

// The other lawyers guess along for fun. It never affects the score.
function hunch(room, by, option) {
  if (room.phase !== 'guess' || by.id === room.witnessId || by.id === room.askerId) return;
  if (room.hunches[by.id] || !room.options.includes(option)) return;
  room.hunches[by.id] = option;
}

// The lawyer has no more questions, so nobody has to sit out the clock
function rest(room, by) {
  if (room.phase !== 'asking' || by.id !== room.askerId) return;
  startGuess(room);
}

function guess(room, by, option) {
  if (room.phase !== 'guess' || by.id !== room.witnessId) return;
  if (!room.options.includes(option)) return;
  finishTurn(room, option === room.targets[room.askerId] ? 'guessed' : 'missed');
}

// "They said it!" Also allowed while the witness is still guessing, so a hit in
// the last second of a turn is not lost.
function claim(room, by) {
  if (!['asking', 'guess'].includes(room.phase) || by.id !== room.askerId) return;
  startStep(room, 'claim');
}

function object(room, by, type) {
  if (room.phase !== 'asking' || !OBJECTION_TYPES.includes(type)) return;
  if (by.id === room.witnessId || by.id === room.askerId || by.objected) return;
  by.objected = true;
  startStep(room, 'objection');
  room.objection = { byId: by.id, type };
}

function backToAsking(room) {
  room.objection = null;
  room.phase = 'asking';
}

// Who decides the question on the table
function voters(room) {
  const online = room.players.filter((p) => p.connected);
  if (room.phase === 'claim') return online.filter((p) => p.id !== room.askerId);
  if (room.phase !== 'objection') return [];
  const neutral = online.filter((p) => ![room.askerId, room.witnessId, room.objection.byId].includes(p.id));
  // With three players there is no neutral lawyer, so the witness rules
  return neutral.length ? neutral : online.filter((p) => p.id === room.witnessId);
}

function vote(room, by, yes) {
  if (!voters(room).includes(by) || room.votes[by.id] !== undefined) return;
  room.votes[by.id] = Boolean(yes);
  settle(room);
}

// Close a vote once the result cannot change, or when time is up.
// Objections need a majority to be sustained. Claims need a majority to be refused.
function settle(room, timeUp = false) {
  if (room.phase !== 'objection' && room.phase !== 'claim') return;
  const who = voters(room);
  const yes = who.filter((p) => room.votes[p.id] === true).length;
  const no = who.filter((p) => room.votes[p.id] === false).length;
  const half = who.length / 2;

  if (room.phase === 'claim') {
    if (no > half) finishTurn(room, 'refused');
    else if (timeUp || yes >= half) finishTurn(room, 'hit');
    return;
  }
  const sustained = yes > half;
  if (!sustained && !timeUp && no < half) return;
  const swing = sustained ? -cfg.objectionSwingSec : cfg.objectionSwingSec;
  room.turnLeft = Math.max(0, room.turnLeft + swing);
  room.turnTotal = Math.max(room.turnTotal, room.turnLeft);
  const { byId, type } = room.objection;
  room.lastRuling = { byId, type, sustained };
  if (sustained) find(room, byId).sustained += 1;
  if (room.turnLeft === 0) startGuess(room);
  else backToAsking(room);
}

// One second passes. Returns true if anything changed.
function tick(room) {
  if (!room.players.some((p) => p.connected)) return false; // wait for somebody to come back
  if (room.phase === 'asking') {
    room.turnLeft -= 1;
    if (room.turnLeft <= 0) startGuess(room);
    return true;
  }
  if (!['objection', 'claim', 'guess', 'result'].includes(room.phase)) return false;
  room.stepLeft -= 1;
  if (room.stepLeft > 0) return true;
  if (room.phase === 'guess') finishTurn(room, 'missed');
  else if (room.phase === 'result') nextTurn(room);
  else settle(room, true);
  return true;
}

// ── What one player is allowed to see ────────────────────────────────────────

function viewFor(room, player) {
  const view = {
    code: room.code,
    phase: room.phase,
    you: player.id,
    hostId: hostOf(room),
    limits: cfg.players,
    players: room.players.map(({ id, name, score, hits, guesses, connected, objected }) => (
      { id, name, score, hits, guesses, connected, objected }
    )),
  };
  if (room.phase === 'lobby') return view;

  const here = (id) => Boolean(find(room, id));
  Object.assign(view, {
    caseNumber: room.caseNumber,
    caseCount: room.caseNumber + room.toWitness.filter(here).length,
    results: room.results,
  });
  if (room.phase === 'game-over') return { ...view, winnerIds: room.winnerIds, titles: room.titles };
  if (room.phase === 'case-end') return { ...view, nextWitnessId: firstPresent(room, room.toWitness) };

  const isWitness = player.id === room.witnessId;
  Object.assign(view, {
    witnessId: room.witnessId,
    askerId: room.askerId,
    askOrder: room.toAsk.filter(here),
    charge: room.case.charge,
    evidence: room.case.evidence.map((e) => e.item),
    // Three about the exhibits, in order, then three general ones
    questions: isWitness ? [] : [...room.case.evidence.map((e) => e.ask), ...room.case.questions],
    myTarget: isWitness ? null : room.targets[player.id] || null,
    turnLeft: room.turnLeft,
    turnTotal: room.turnTotal,
    turnSec: room.turnSec,
    stepLeft: room.stepLeft,
    stepTotal: cfg.stepSec[room.phase],
    ruling: room.lastRuling,
  });
  if (room.phase === 'objection' || room.phase === 'claim') {
    view.canVote = voters(room).includes(player) && room.votes[player.id] === undefined;
    view.hasVoted = room.votes[player.id] !== undefined;
  }
  if (room.phase === 'objection') view.objection = room.objection;
  if (room.phase === 'claim') view.claimedTarget = room.targets[room.askerId];
  if (room.phase === 'guess' && player.id !== room.askerId) {
    view.options = room.options;
    view.myHunch = room.hunches[player.id] || null;
  }
  return view;
}

function removeStaleRooms(maxAgeMs = 2 * 60 * 60 * 1000) {
  for (const [code, room] of rooms) {
    if (Date.now() - room.lastActivity > maxAgeMs) rooms.delete(code);
  }
}

module.exports = {
  cfg, allCases, rooms, OBJECTION_TYPES,
  createRoom, addPlayer, setOffline, removeAbsent, removePlayer, removeStaleRooms,
  startGame, beginQuestions, nextCase, playAgain,
  claim, rest, object, vote, guess, hunch, tick, viewFor,
};
