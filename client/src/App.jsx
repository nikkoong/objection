import { GameProvider, useGame } from './useGame';
import useAtmosphere from './useAtmosphere';
import Home from './screens/Home';
import Lobby from './screens/Lobby';
import Courtroom from './screens/Courtroom';
import CaseEnd from './screens/CaseEnd';
import Verdict from './screens/Verdict';

function Screen() {
  const { room, online } = useGame();
  useAtmosphere(room);
  let screen;
  if (!room) screen = <Home />;
  else if (room.phase === 'lobby') screen = <Lobby />;
  else if (room.phase === 'case-end') screen = <CaseEnd />;
  else if (room.phase === 'game-over') screen = <Verdict />;
  else screen = <Courtroom />;
  return (
    <>
      {screen}
      {room && !online && <p className="offline" role="status">Connection lost. Reconnecting…</p>}
    </>
  );
}

export default function App() {
  return <GameProvider><Screen /></GameProvider>;
}
