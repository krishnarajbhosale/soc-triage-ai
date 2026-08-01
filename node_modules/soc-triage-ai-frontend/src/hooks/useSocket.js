import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

/**
 * Connect to the Socket.io server and invoke `onNewAlert` whenever a new alert
 * is pushed. Disconnects automatically on unmount.
 *
 * The backend emits "alert:new"; the "new_alert" event is also handled so the
 * hook works regardless of which naming convention the server uses.
 *
 * @param {Function} onNewAlert - called with the new alert payload.
 * @returns {React.MutableRefObject} ref to the underlying socket instance.
 */
export default function useSocket(onNewAlert) {
  const callbackRef = useRef(onNewAlert);
  callbackRef.current = onNewAlert;

  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const handleNewAlert = (alert) => {
      if (typeof callbackRef.current === 'function') callbackRef.current(alert);
    };

    socket.on('new_alert', handleNewAlert);
    socket.on('alert:new', handleNewAlert);

    return () => {
      socket.off('new_alert', handleNewAlert);
      socket.off('alert:new', handleNewAlert);
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  return socketRef;
}
