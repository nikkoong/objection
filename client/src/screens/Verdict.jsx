import { useGame } from '../useGame';
import Standings from '../parts/Standings';

export default function Verdict() {
  const { room, send, leave } = useGame();
  const names = room.players.filter((p) => room.winnerIds.includes(p.id)).map((p) => p.name);
  const host = room.players.find((p) => p.id === room.hostId);
  const top = Math.max(...room.players.map((p) => p.score));
  const tieBroken = room.players.some((p) => p.score === top && !room.winnerIds.includes(p.id));
  return (
    <main className="page scores" data-mood="yellow">
      <header className="bar">
        <span className="case-no">The verdict</span>
        <button className="quiet" onClick={leave}>Leave</button>
      </header>
      <h1 className="now big">
        {names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} share the win!` : `${names[0]} wins!`}
      </h1>
      {tieBroken && <p>Level on points, so the most correct guesses wins.</p>}
      <Standings winners={room.winnerIds} />
      <footer>
        {room.you === room.hostId
          ? <button className="button ink" onClick={() => send('play-again')}>Play again</button>
          : <p className="waiting">Waiting for {host.name} to play again</p>}
      </footer>
    </main>
  );
}
