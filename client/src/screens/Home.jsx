import { useEffect, useState } from 'react';
import { invitedTo, useGame } from '../useGame';
import Burst from '../parts/Burst';

export default function Home() {
  const { create, join, error, online, savedName } = useGame();
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(invitedTo);
  const [slow, setSlow] = useState(false);
  const ready = online && name.trim();

  useEffect(() => {
    if (online) { setSlow(false); return undefined; }
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, [online]);

  function submit(e) {
    e.preventDefault();
    if (!ready) return;
    if (code) join(code, name.trim());
    else create(name.trim());
  }

  return (
    <main className="page home" data-mood="yellow">
      <Burst>Objection!</Burst>
      <p className="lead">Make the witness say your secret, before they work out what it is.</p>
      <form onSubmit={submit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={14} autoComplete="given-name" autoFocus={!savedName} />
        </label>
        <label>
          Game code <span>(only if you're joining)</span>
          <input
            className="code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            maxLength={4}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </label>
        <p className="error" role="alert">{error}</p>
        <button className="button ink" disabled={!ready || (code && code.length < 4)}>
          {!online ? 'Connecting…' : code ? 'Join game' : 'Start a new game'}
        </button>
      </form>
      <p className="small">
        {slow ? 'The court was asleep. Waking it up can take a minute.' : '3 to 8 players, one phone each, in one room or on a call.'}
      </p>
    </main>
  );
}
