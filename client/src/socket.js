import { io } from 'socket.io-client';

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:3001');

const socket = io(SERVER_URL, {
  autoConnect: false,
  transports: ['websocket', 'polling'], // WebSocket first — avoids Render's 30s polling timeout
  upgradeTimeout: 10000,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

export default socket;
