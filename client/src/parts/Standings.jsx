import { useGame } from '../useGame';

export default function Standings({ winners = [] }) {
  const { room } = useGame();
  const sorted = [...room.players].sort((a, b) => b.score - a.score || b.guesses - a.guesses);
  return (
    <ol className="standings">
      {sorted.map((p) => (
        <li key={p.id} data-win={winners.includes(p.id) || undefined}>
          <span>{p.name}{p.id === room.you && ' (you)'}</span>
          <small>{room.titles?.[p.id] ?? `${p.hits} said, ${p.guesses} guessed`}</small>
          <b>{p.score}</b>
        </li>
      ))}
    </ol>
  );
}
