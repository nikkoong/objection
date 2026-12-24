import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import socket from './socket';

// While developing, each tab is its own player, so one person can test a whole game
const storage = import.meta.env.DEV ? sessionStorage : localStorage;
const store = {
  get: (k) => storage.getItem(`objection_${k}`) || '',
  set: (k, v) => (v ? storage.setItem(`objection_${k}`, v) : storage.removeItem(`objection_${k}`)),
};

// A private key that proves this browser is the same player after a refresh
function playerKey() {
  if (!store.get('key')) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    store.set('key', Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
  }
  return store.get('key');
}

export const invitedTo = (new URLSearchParams(location.search).get('game') || '').toUpperCase().slice(0, 4);

// These buttons sit in the same place on screens that follow each other, so a
// double tap would skip a whole screen
const NEXT_SCREEN = ['start-game', 'begin-questions', 'next-case', 'play-again'];

const GameContext = createContext(null);
export const useGame = () => useContext(GameContext);

export function GameProvider({ children }) {
  const [room, setRoom] = useState(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState('');
  const roomNow = useRef(null);
  const phaseSince = useRef(0);
  if (roomNow.current?.phase !== room?.phase) phaseSince.current = Date.now();
  roomNow.current = room;

  const enter = useCallback((event, msg, returning) => {
    setError('');
    socket.emit(event, { ...msg, key: playerKey() }, (reply) => {
      if (reply.error) {
        if (returning) {
          // The seat is lost, for example because the server restarted
          store.set('room', '');
          setRoom(null);
          if (roomNow.current) setError(reply.gone ? 'That game has ended. Start a new one.' : reply.error);
        } else setError(reply.error);
        return;
      }
      store.set('room', reply.code);
      if (location.search) history.replaceState(null, '', location.pathname);
    });
  }, []);

  useEffect(() => {
    socket.on('connect', () => {
      setOnline(true);
      const code = store.get('room');
      const switching = invitedTo && location.search && invitedTo !== code;
      if (code && !switching) enter('join', { code, name: store.get('name') }, true);
    });
    socket.on('disconnect', () => setOnline(false));
    socket.on('room', setRoom);
    socket.connect();
    // A phone that was asleep can hold a dead connection for most of a minute
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (!socket.connected) { socket.connect(); return; }
      socket.timeout(2500).emit('hello', (dead) => { if (dead) socket.disconnect().connect(); });
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      socket.off();
      socket.disconnect();
    };
  }, [enter]);

  const actions = useMemo(() => ({
    create: (name) => { store.set('name', name); enter('create', { name }); },
    join: (code, name) => { store.set('name', name); enter('join', { code, name }); },
    send: (event, value) => {
      if (NEXT_SCREEN.includes(event) && Date.now() - phaseSince.current < 800) return;
      socket.emit(event, value);
    },
    leave: () => {
      socket.emit('leave');
      store.set('room', '');
      setRoom(null);
    },
  }), [enter]);

  const value = { room, online, error, savedName: store.get('name'), ...actions };
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
