/** The WebSocket. Reconnects by itself, waiting longer each time. */
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../../../shared/protocol';

export interface ConnectionEvents {
  /** Connected, or connected again. */
  open(): void;
  /** Lost. A new attempt is on its way. */
  lost(): void;
  /** The server has moved on: this page must be reloaded. */
  outdated(): void;
  message(message: ServerMessage): void;
}

export class Connection {
  private socket: WebSocket | null = null;
  private attempts = 0;

  constructor(private readonly events: ConnectionEvents) {
    this.connect();
  }

  private connect(): void {
    const socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
    let outdated = false;
    this.socket = socket;
    socket.onmessage = (e: MessageEvent<string>) => {
      const message = JSON.parse(e.data) as ServerMessage;
      if (message.type !== 'hello') return this.events.message(message);
      if (message.protocol !== PROTOCOL_VERSION) {
        outdated = true;
        socket.close();
        return this.events.outdated();
      }
      this.attempts = 0;
      this.events.open();
    };
    socket.onclose = () => {
      if (outdated) return;
      this.events.lost();
      setTimeout(() => this.connect(), Math.min(5000, 300 * 2 ** this.attempts++));
    };
  }

  /** False if there is no connection: nothing is queued. */
  send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }
}
