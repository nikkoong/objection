import { useState } from 'react';
import { isMuted, setMuted } from '../sound';
import { useGame } from '../useGame';
import Rules from './Rules';
import Sheet from './Sheet';

export default function TopBar({ children }) {
  const { room, leave } = useGame();
  const [open, setOpen] = useState(false);
  const [quiet, setQuiet] = useState(isMuted);
  const toggleSound = () => { setMuted(!quiet); setQuiet(!quiet); };
  return (
    <header className="bar">
      <span className="case-no">Case {room.caseNumber} of {room.caseCount}</span>
      {children}
      <button className="quiet" onClick={() => setOpen(true)}>Menu</button>
      {open && (
        <Sheet title="How to play" onClose={() => setOpen(false)}>
          <Rules />
          <p className="points"><b>2 points</b> for a target said on your turn. <b>1 point</b> for guessing a lawyer's target as witness.</p>
          <p className="points">Game code <b>{room.code}</b></p>
          <div className="pair">
            <button className="button plain" onClick={toggleSound}>Sound: {quiet ? 'off' : 'on'}</button>
            <button className="button plain" onClick={leave}>Leave game</button>
          </div>
        </Sheet>
      )}
    </header>
  );
}
