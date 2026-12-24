import { useState } from 'react';
import { useGame } from '../useGame';
import Rules from '../parts/Rules';

export default function Lobby() {
  const { room, send, leave } = useGame();
  const [copied, setCopied] = useState(false);
  const { players, limits } = room;
  const isHost = room.you === room.hostId;
  const host = players.find((p) => p.id === room.hostId);
  const missing = limits.min - players.filter((p) => p.connected).length;

  async function invite() {
    const url = `${location.origin}/?game=${room.code}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Objection!', url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch { /* they closed the share menu, or the browser refused; the code is on screen */ }
  }

  return (
    <main className="page lobby" data-mood="yellow">
      <header className="bar">
        <span className="case-no">Objection!</span>
        <button className="quiet" onClick={leave}>Leave</button>
      </header>
      <section className="invite">
        <div>
          <p className="label">Game code</p>
          <p className="big-code">{room.code}</p>
        </div>
        <button className="button plain" onClick={invite}>{copied ? 'Link copied' : 'Invite'}</button>
      </section>
      <section>
        <p className="label">Players ({players.length} of {limits.max})</p>
        <ul className="names">
          {players.map((p) => (
            <li key={p.id} data-off={!p.connected || undefined}>{p.name}{p.id === room.you && ' (you)'}{!p.connected && ' (away)'}</li>
          ))}
        </ul>
      </section>
      <Rules />
      <footer>
        {missing > 0 ? (
          <p className="waiting">Waiting for {missing} more {missing === 1 ? 'player' : 'players'}</p>
        ) : isHost ? (
          <button className="button ink" onClick={() => send('start-game')}>Start the game</button>
        ) : (
          <p className="waiting">Waiting for {host.name} to start</p>
        )}
      </footer>
    </main>
  );
}
