import { useEffect } from 'react';
import { buzz, play } from './sound';

// Sounds, buzzes and a screen that stays awake while a game is on
export default function useAtmosphere(room) {
  const phase = room?.phase;
  const myTurn = phase === 'asking' && room.askerId === room.you;
  const outcome = phase === 'result' ? room.results.at(-1).outcome : null;
  const secondsLeft = myTurn && room.turnLeft <= 5 ? room.turnLeft : null;

  useEffect(() => {
    if (phase === 'reading' || phase === 'case-end') play('gavel');
    if (phase === 'objection') { play('objection'); buzz(200); }
    if (phase === 'game-over') play('win');
  }, [phase, room?.caseNumber]);

  useEffect(() => {
    if (outcome) play(outcome === 'hit' ? 'hit' : 'gavel');
  }, [outcome]);

  useEffect(() => {
    if (myTurn) { play('turn'); buzz([80, 60, 80]); }
  }, [myTurn]);

  useEffect(() => {
    if (secondsLeft) play('tick');
  }, [secondsLeft]);

  // Phones on the table should not go dark mid-game. Not every browser can do this.
  const inRoom = Boolean(room);
  useEffect(() => {
    if (!inRoom || !navigator.wakeLock) return undefined;
    let lock;
    let done = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) lock.release();
      } catch { /* low battery, or not allowed */ }
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', hold);
      lock?.release();
    };
  }, [inRoom]);
}
