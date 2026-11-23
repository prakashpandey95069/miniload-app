import { io } from 'socket.io-client';

let socket = null;

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const connectSocket = () => {
  const token = localStorage.getItem('miniload_token');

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
    autoConnect: true,
    transports: ['websocket'],
  });

  socket.on('connect_error', (error) => {
    console.error('Socket connection error:', error.message);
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