import type { AgentEvent } from './client';

export type WsStatus = 'connecting' | 'live' | 'reconnecting';

interface WsClientOptions {
  onEvent: (event: AgentEvent) => void;
  onStatusChange: (status: WsStatus) => void;
}

export function createWsClient({ onEvent, onStatusChange }: WsClientOptions): () => void {
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let retryTimer: number | undefined;

  const connect = () => {
    if (closed) return;
    onStatusChange(attempt === 0 ? 'connecting' : 'reconnecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(`${proto}//${window.location.host}/ws`);

    socket.onopen = () => {
      attempt = 0;
      onStatusChange('live');
    };

    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as AgentEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed non-JSON frames
      }
    };

    socket.onclose = () => {
      if (closed) return;
      onStatusChange('reconnecting');
      const delayMs = Math.min(15000, 1000 * Math.pow(2, attempt));
      attempt += 1;
      retryTimer = window.setTimeout(connect, delayMs);
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    socket?.close();
  };
}
