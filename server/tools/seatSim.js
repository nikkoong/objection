// Simulated win rate by seat, played through the real rules in game.js.
//   npm run sim -- [games]
// Model: equal players; a turn hits its target with chance HIT, and otherwise
// the witness guesses the target with chance GUESS. No objections.
const game = require('../game');

const HIT = 0.4;
const GUESS = 0.4;

function simulate(playerCount, games, { random = Math.random, firstSeatHit = HIT } = {}) {
  const wins = Array(playerCount).fill(0);
  let turns = 0;
  let shared = 0;
  for (let g = 0; g < games; g++) {
    const { room, player: host } = game.createRoom('P1', 'k1', 's1');
    for (let i = 2; i <= playerCount; i++) game.addPlayer(room, `P${i}`, `k${i}`, `s${i}`);
    const byId = (id) => room.players.find((p) => p.id === id);
    game.startGame(room, host);
    while (room.phase !== 'game-over') {
      if (room.phase === 'reading') game.beginQuestions(room, byId(room.witnessId));
      else if (room.phase === 'case-end') game.nextCase(room, host);
      else if (room.phase === 'result') game.tick(room);
      else if (room.phase === 'asking') {
        turns++;
        if (random() < (room.askerId === host.id ? firstSeatHit : HIT)) {
          game.claim(room, byId(room.askerId));
          room.players.forEach((p) => game.vote(room, p, true));
        } else {
          while (room.phase === 'asking') game.tick(room);
          const real = room.targets[room.askerId];
          const pick = random() < GUESS ? real : room.options.find((o) => o !== real);
          game.guess(room, byId(room.witnessId), pick);
        }
      }
    }
    if (room.winnerIds.length > 1) shared++;
    room.winnerIds.forEach((id) => { wins[Number(id.slice(1)) - 1] += 1 / room.winnerIds.length; });
    game.rooms.delete(room.code);
  }
  return {
    winPct: wins.map((w) => (100 * w) / games),
    turnsPerGame: turns / games,
    sharedPct: (100 * shared) / games,
  };
}

if (require.main === module) {
  const games = Number(process.argv[2]) || 20000;
  for (let n = game.cfg.players.min; n <= game.cfg.players.max; n++) {
    const even = simulate(n, games);
    const skilled = simulate(n, games, { firstSeatHit: HIT + 0.15 });
    console.log(
      `${n} players (fair ${(100 / n).toFixed(1)}%): ${even.winPct.map((w) => w.toFixed(1)).join('  ')}` +
      ` | ${even.turnsPerGame} turns | ${even.sharedPct.toFixed(0)}% shared wins` +
      ` | a stronger player (55% hits) wins ${skilled.winPct[0].toFixed(0)}%`
    );
  }
}

module.exports = { simulate };
