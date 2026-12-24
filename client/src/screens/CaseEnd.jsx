import { useGame } from '../useGame';
import Standings from '../parts/Standings';
import TopBar from '../parts/TopBar';

export default function CaseEnd() {
  const { room, send } = useGame();
  const next = room.players.find((p) => p.id === room.nextWitnessId);
  const mine = next.id === room.you;
  return (
    <main className="page scores" data-mood="paper">
      <TopBar />
      <h1 className="now">Case closed</h1>
      <Standings />
      <footer>
        {mine || room.you === room.hostId ? (
          <button className="button ink" onClick={() => send('next-case')}>
            {mine ? 'Take the stand' : `Call ${next.name} to the stand`}
          </button>
        ) : (
          <p className="waiting">{next.name} is next on the stand</p>
        )}
      </footer>
    </main>
  );
}
