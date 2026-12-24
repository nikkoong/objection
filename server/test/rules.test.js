const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../game');
const { simulate } = require('../tools/seatSim');

const who = (room, name) => room.players.find((p) => p.name === name);
const nameOf = (room, id) => room.players.find((p) => p.id === id)?.name;
const witness = (room) => who(room, nameOf(room, room.witnessId));
const asker = (room) => who(room, nameOf(room, room.askerId));
const ticks = (room, n) => { for (let i = 0; i < n; i++) game.tick(room); };

function lobby(names) {
  const { room } = game.createRoom(names[0], names[0], names[0]);
  names.slice(1).forEach((n) => game.addPlayer(room, n, n, n));
  return room;
}
function newGame(names = ['A', 'B', 'C', 'D']) {
  const room = lobby(names);
  game.startGame(room, room.players[0]);
  return room;
}
function questioning(names) {
  const room = newGame(names);
  game.beginQuestions(room, witness(room));
  return room;
}
// Let the current turn run out with no guess, and move on
function passTurn(room) {
  ticks(room, room.turnLeft);
  ticks(room, game.cfg.stepSec.guess + game.cfg.stepSec.result);
}
function passCase(room) {
  const id = room.witnessId;
  if (room.phase === 'reading') game.beginQuestions(room, witness(room));
  while (room.witnessId === id && !['case-end', 'game-over'].includes(room.phase)) passTurn(room);
}

test('everyone is witness once and every lawyer asks once per case', () => {
  const room = newGame();
  const seen = [];
  while (room.phase !== 'game-over') {
    const w = witness(room).name;
    game.beginQuestions(room, witness(room));
    let order = '';
    while (room.phase === 'asking') { order += asker(room).name; passTurn(room); }
    seen.push(`${w}:${order}`);
    if (room.phase === 'case-end') game.nextCase(room, room.players[0]);
  }
  assert.deepEqual(seen, ['A:BCD', 'B:CDA', 'C:DAB', 'D:ABC']);
});

test('three players go round twice', () => {
  const room = newGame(['A', 'B', 'C']);
  assert.equal(game.viewFor(room, room.players[0]).caseCount, 6);
});

test('a hit scores 2 for the lawyer and ends the turn', () => {
  const room = questioning();
  game.claim(room, who(room, 'B'));
  assert.equal(room.phase, 'claim');
  game.vote(room, who(room, 'A'), true);
  game.vote(room, who(room, 'C'), true);
  assert.equal(room.phase, 'result');
  assert.equal(who(room, 'B').score, 2);
  assert.equal(who(room, 'A').score, 0);
});

test('a claim stands if nobody votes, and is refused only by a majority', () => {
  const quiet = questioning();
  game.claim(quiet, who(quiet, 'B'));
  ticks(quiet, game.cfg.stepSec.claim);
  assert.equal(who(quiet, 'B').score, 2);

  const refused = questioning();
  game.claim(refused, who(refused, 'B'));
  game.vote(refused, who(refused, 'A'), false);
  assert.equal(refused.phase, 'claim');
  game.vote(refused, who(refused, 'C'), false);
  assert.equal(refused.results[0].outcome, 'refused');
  assert.equal(who(refused, 'B').score, 0);
  assert.equal(who(refused, 'A').score, 1, 'a false claim cannot be used to dodge the guess');
});

test('only the lawyer whose turn it is can claim', () => {
  const room = questioning();
  game.claim(room, who(room, 'C'));
  game.claim(room, who(room, 'A'));
  assert.equal(room.phase, 'asking');
});

test('after a miss the witness picks from six targets and scores 1 if right', () => {
  const room = questioning();
  ticks(room, 60);
  assert.equal(room.phase, 'guess');
  assert.equal(new Set(room.options).size, 6);
  const real = room.targets[who(room, 'B').id];
  assert.ok(room.options.includes(real));
  game.guess(room, who(room, 'C'), real); // not the witness
  assert.equal(room.phase, 'guess');
  game.guess(room, who(room, 'A'), real);
  assert.equal(who(room, 'A').score, 1);
  assert.equal(room.results[0].outcome, 'guessed');
});

test('a hit in the last second can still be claimed during the guess', () => {
  const room = questioning();
  ticks(room, 60);
  game.claim(room, who(room, 'B'));
  assert.equal(room.phase, 'claim');
});

test('even the last turn of an 8-player case offers six unrevealed targets', () => {
  const room = questioning(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  for (let i = 0; i < 6; i++) passTurn(room);
  ticks(room, room.turnLeft);
  assert.equal(room.phase, 'guess');
  const revealed = room.results.map((r) => r.target);
  assert.equal(room.options.length, 6);
  assert.ok(room.options.every((o) => !revealed.includes(o)));
});

test('neutral lawyers rule: sustained costs 10 seconds, overruled gives 10', () => {
  for (const [yes, left] of [[true, 50], [false, 70]]) {
    const room = questioning();
    game.object(room, who(room, 'C'), 'leading');
    assert.equal(room.phase, 'objection');
    ticks(room, 3);
    assert.equal(room.turnLeft, 60, 'the clock is stopped');
    game.vote(room, who(room, 'A'), yes); // witness: no say with 4 players
    game.vote(room, who(room, 'B'), yes); // questioner: no say
    assert.equal(room.phase, 'objection');
    game.vote(room, who(room, 'D'), yes);
    assert.equal(room.phase, 'asking');
    assert.equal(room.turnLeft, left);
  }
});

test('with three players the witness rules on objections', () => {
  const room = questioning(['A', 'B', 'C']);
  game.object(room, who(room, 'C'), 'vague');
  game.vote(room, who(room, 'A'), true);
  assert.equal(room.turnLeft, 50);
});

test('objections: one each per case, not on your own turn, and silence overrules', () => {
  const room = questioning();
  game.object(room, who(room, 'B'), 'leading');
  game.object(room, who(room, 'A'), 'leading');
  game.object(room, who(room, 'C'), 'nonsense');
  assert.equal(room.phase, 'asking');
  game.object(room, who(room, 'C'), 'leading');
  ticks(room, game.cfg.stepSec.objection);
  assert.equal(room.turnLeft, 70);
  game.object(room, who(room, 'C'), 'leading');
  assert.equal(room.phase, 'asking');
});

test('a sustained objection in the last seconds ends the turn', () => {
  const room = questioning();
  ticks(room, 55);
  game.object(room, who(room, 'C'), 'leading');
  game.vote(room, who(room, 'D'), true);
  assert.equal(room.phase, 'guess');
});

test('players never receive anyone else\'s target or private key', () => {
  const room = questioning();
  for (const p of room.players) {
    const view = JSON.stringify(game.viewFor(room, p));
    assert.ok(!view.includes('"key"') && !view.includes('socketId'));
    for (const [id, target] of Object.entries(room.targets)) {
      if (id !== p.id) assert.ok(!view.includes(target), `${p.name} can see ${nameOf(room, id)}'s target`);
    }
  }
  ticks(room, 60);
  assert.equal(game.viewFor(room, who(room, 'B')).options, undefined, 'the questioner cannot see the choices');
});

test('ties go to the better guesser, then are shared', () => {
  const room = newGame();
  Object.assign(who(room, 'A'), { score: 4, guesses: 0 });
  Object.assign(who(room, 'B'), { score: 4, guesses: 2 });
  Object.assign(who(room, 'C'), { score: 4, guesses: 2 });
  while (room.phase !== 'game-over') { passCase(room); game.nextCase(room, room.players[0]); }
  assert.deepEqual(room.winnerIds.map((id) => nameOf(room, id)), ['B', 'C']);
});

test('names: no duplicates while online, and at most 8 players', () => {
  const room = lobby(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  assert.match(game.addPlayer(room, 'a', 'other', 's').error, /already called/);
  assert.match(game.addPlayer(room, 'I', 'I', 's').error, /full/);
  game.startGame(room, room.players[0]);
  assert.match(game.addPlayer(room, 'I', 'I', 's').error, /already started/);
});

test('if the questioner leaves, the next lawyer asks', () => {
  for (const during of ['asking', 'objection', 'claim', 'guess']) {
    const room = questioning();
    if (during === 'objection') game.object(room, who(room, 'C'), 'vague');
    if (during === 'claim') game.claim(room, who(room, 'B'));
    if (during === 'guess') ticks(room, 60);
    assert.equal(room.phase, during);
    game.removePlayer(room, who(room, 'B').id);
    assert.equal(room.phase, 'asking');
    assert.equal(asker(room).name, 'C');
    assert.equal(room.turnLeft, 60);
  }
});

test('if the objector leaves the turn resumes; if a voter leaves the vote settles', () => {
  const room = questioning(['A', 'B', 'C', 'D', 'E']);
  game.object(room, who(room, 'C'), 'vague');
  game.vote(room, who(room, 'D'), true);
  game.removePlayer(room, who(room, 'E').id);
  assert.equal(room.phase, 'asking');
  game.object(room, who(room, 'D'), 'vague');
  game.removePlayer(room, who(room, 'D').id);
  assert.equal(room.phase, 'asking');
});

test('a player who leaves and returns keeps their score, seat and turns', () => {
  const room = newGame(['A', 'B', 'C', 'D', 'E']);
  who(room, 'B').score = 3;
  game.removePlayer(room, who(room, 'B').id);
  passCase(room);
  game.nextCase(room, room.players[0]);
  assert.equal(witness(room).name, 'C', 'B is skipped while away');
  const { player } = game.addPlayer(room, 'b', 'new-phone', 's');
  assert.deepEqual(room.players.map((p) => p.name), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(player.score, 3);
  assert.ok(room.targets[player.id]);
  assert.ok(room.toAsk.includes(player.id));
  passCase(room);
  game.nextCase(room, room.players[0]);
  assert.equal(witness(room).name, 'B', 'B still gets a witness turn');
});

test('if the witness leaves, the case ends and the game carries on', () => {
  const room = questioning();
  game.removePlayer(room, who(room, 'A').id);
  assert.equal(room.phase, 'case-end');
  game.nextCase(room, room.players[0]);
  assert.equal(witness(room).name, 'B');
});

test('the game ends when one player is left', () => {
  const room = questioning(['A', 'B', 'C']);
  game.removePlayer(room, who(room, 'B').id);
  game.removePlayer(room, who(room, 'C').id);
  assert.equal(room.phase, 'game-over');
});

test('play again keeps the players and clears the scores', () => {
  const room = newGame();
  while (room.phase !== 'game-over') { passCase(room); game.nextCase(room, room.players[0]); }
  who(room, 'A').score = 5;
  game.playAgain(room, room.players[0]);
  assert.equal(room.phase, 'lobby');
  game.startGame(room, room.players[0]);
  assert.equal(room.phase, 'reading');
  assert.equal(who(room, 'A').score, 0);
});

test('a claim made during an objection waits, and works once the turn resumes', () => {
  const room = questioning();
  game.object(room, who(room, 'C'), 'vague');
  game.claim(room, who(room, 'B'));
  assert.equal(room.phase, 'objection', 'the objection is settled first');
  game.vote(room, who(room, 'D'), false);
  assert.equal(room.phase, 'asking');
  game.claim(room, who(room, 'B'));
  assert.equal(room.phase, 'claim');
});

test('a lawyer can rest early, which goes straight to the guess', () => {
  const room = questioning();
  game.rest(room, who(room, 'C'));
  assert.equal(room.phase, 'asking', 'only the questioner can rest');
  game.rest(room, who(room, 'B'));
  assert.equal(room.phase, 'guess');
});

test('other lawyers can guess along once, in secret, for no points', () => {
  const room = questioning();
  game.rest(room, who(room, 'B'));
  const real = room.targets[who(room, 'B').id];
  const wrong = room.options.find((o) => o !== real);
  game.hunch(room, who(room, 'C'), real);
  game.hunch(room, who(room, 'C'), wrong); // no second try
  game.hunch(room, who(room, 'D'), wrong);
  game.hunch(room, who(room, 'B'), real); // it is their own secret
  assert.equal(game.viewFor(room, who(room, 'B')).options, undefined);
  assert.equal(game.viewFor(room, who(room, 'A')).myHunch, null);
  assert.equal(game.viewFor(room, who(room, 'C')).myHunch, real);
  game.guess(room, witness(room), wrong);
  assert.deepEqual(room.results[0].spottedBy, [who(room, 'C').id]);
  assert.equal(who(room, 'C').spotted, 1);
  assert.equal(who(room, 'B').escapes, 1);
  assert.deepEqual(room.players.map((p) => p.score), [0, 0, 0, 0]);
});

test('everyone gets one title at the end', () => {
  const room = questioning();
  Object.assign(who(room, 'A'), { hits: 3, guesses: 3 });
  Object.assign(who(room, 'B'), { hits: 1, guesses: 3 });
  Object.assign(who(room, 'C'), { sustained: 1 });
  room.toWitness = [];
  room.toAsk = [];
  game.removePlayer(room, room.askerId === who(room, 'B').id ? who(room, 'D').id : who(room, 'B').id);
  while (room.phase !== 'game-over') passTurn(room);
  const t = game.viewFor(room, who(room, 'A')).titles;
  assert.equal(t[who(room, 'A').id], 'Smooth talker');
  assert.equal(t[who(room, 'B').id], 'Mind reader');
  assert.equal(t[who(room, 'C').id], 'Loudest lawyer');
});

test('nobody is dealt the same target twice in a game', () => {
  for (let i = 0; i < 50; i++) {
    const room = newGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    while (room.phase !== 'game-over') {
      if (room.phase === 'case-end') game.nextCase(room, room.players[0]);
      else passCase(room);
    }
    room.players.forEach((p) => assert.equal(new Set(p.pastTargets).size, 7, p.name));
  }
});

test('every case has 3 pieces of evidence, 3 questions and 12 targets from the pool', () => {
  assert.equal(new Set(game.allCases.map((c) => c.charge)).size, game.allCases.length);
  for (const c of game.allCases) {
    assert.equal(c.evidence.length, 3, c.charge);
    assert.ok(c.evidence.every((e) => e.item && e.ask), c.charge);
    assert.equal(c.questions.length, 3, c.charge);
    assert.equal(new Set(c.targets).size, 12, c.charge);
    assert.ok(c.targets.every(Boolean), `${c.charge}: a target is missing from targets.json`);
  }
});

test('simulated win rates are within 2 points of fair for every seat', () => {
  let seed = 2026; // fixed, so the result does not vary between runs
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (const n of [3, 4, 6, 8]) {
    simulate(n, 5000, { random }).winPct.forEach((pct, seat) => {
      assert.ok(Math.abs(pct - 100 / n) < 2, `${n} players, seat ${seat + 1}: ${pct.toFixed(1)}%`);
    });
  }
});

test('the host can leave the lobby to send the invite without losing the game', () => {
  const room = lobby(['A']);
  game.setOffline(room, who(room, 'A'));
  game.removeAbsent(room, Date.now() + 9 * 60 * 1000);
  assert.ok(game.rooms.has(room.code));
  game.addPlayer(room, 'B', 'B', 'B');
  assert.equal(game.viewFor(room, who(room, 'B')).hostId, who(room, 'B').id, 'B stands in as host');
  game.addPlayer(room, 'A', 'A', 'A');
  assert.equal(game.viewFor(room, who(room, 'B')).hostId, who(room, 'A').id, 'A is host again');
  game.setOffline(room, who(room, 'A'));
  game.removeAbsent(room, Date.now() + 11 * 60 * 1000);
  assert.equal(room.players.length, 1);
});

test('an away player is dropped mid-game, but not when everyone loses signal', () => {
  const room = questioning();
  game.setOffline(room, who(room, 'D'));
  game.removeAbsent(room, Date.now() + 40_000);
  assert.equal(room.players.length, 4);
  game.removeAbsent(room, Date.now() + 50_000);
  assert.equal(room.players.length, 3);

  room.players.forEach((p) => { game.setOffline(room, p); p.offlineSince -= 60_000; });
  const { turnLeft } = room;
  ticks(room, 10);
  assert.equal(room.turnLeft, turnLeft, 'the clock waits');
  game.addPlayer(room, 'A', 'A', 'A');
  game.removeAbsent(room);
  assert.equal(room.players.length, 3, 'the others get time to come back');
});

test('away players do not count towards starting', () => {
  const room = lobby(['A', 'B', 'C']);
  game.setOffline(room, who(room, 'C'));
  game.startGame(room, who(room, 'A'));
  assert.equal(room.phase, 'lobby');
});
