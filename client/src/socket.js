import { io } from 'socket.io-client';

// Same origin everywhere: Vite proxies /socket.io to the server in development.
// WebSocket first, because long-polling hits a 30-second limit on Render.
export default io({ autoConnect: false, transports: ['websocket', 'polling'], reconnectionDelayMax: 2000 });
