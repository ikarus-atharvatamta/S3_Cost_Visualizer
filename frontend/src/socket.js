import { io } from 'socket.io-client';

let _socket = null;

export const getSocket = (serverUrl) => {
  if (!_socket) {
    _socket = io(serverUrl, { autoConnect: false });
  }
  return _socket;
};
