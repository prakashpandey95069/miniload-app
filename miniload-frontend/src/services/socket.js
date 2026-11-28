import { io } from 'socket.io-client';
import { getSocketUrl } from './config';
import { getAccessToken } from './sessionStore';

let socket = null;

const SOCKET_URL = getSocketUrl();

export const connectSocket = () => {
  const token = getAccessToken();

  if (!token) return null;

  // Already connected
  if (socket?.connected) {
    return socket;
  }

  // Existing socket but disconnected
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth: {
      token,
    },
    withCredentials: true,
    autoConnect: true,
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on('connect_error', (error) => {
    const msg = error?.message || '';
    // Fall back cleanly to HTTP long-polling if reverse proxy rejects WebSocket upgrade
    if (msg.toLowerCase().includes('websocket') && socket?.io?.opts) {
      socket.io.opts.transports = ['polling'];
      return;
    }
    if (msg.toLowerCase().includes('invalid or expired token')) {
      socket.disconnect();
      return;
    }
    console.warn('Socket connection retrying:', msg);
  });

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};