import type { ClientMessage, ServerMessage } from '../shared/protocol';

type Message<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

/** A client without a screen. Keeps every message, in order. */
export class TestClient {
  readonly log: ServerMessage[] = [];
  private read = 0;
  private wake: (() => void) | null = null;

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = (e) => {
      this.log.push(JSON.parse(String(e.data)) as ServerMessage);
      this.wake?.();
    };
  }

  static async connect(port: number): Promise<TestClient> {
    const client = new TestClient(new WebSocket(`ws://localhost:${port}/ws`));
    await client.next('hello');
    return client;
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  /** The next unread message of this type that fits. Skips the others. */
  async next<T extends ServerMessage['type']>(
    type: T,
    fits: (message: Message<T>) => boolean = () => true,
  ): Promise<Message<T>> {
    const deadline = Date.now() + 10_000;
    for (;;) {
      while (this.read < this.log.length) {
        const message = this.log[this.read++]!;
        if (message.type === type && fits(message as Message<T>)) return message as Message<T>;
      }
      if (Date.now() > deadline) throw new Error(`No '${type}' message arrived.`);
      await new Promise<void>((done) => {
        this.wake = done;
        setTimeout(done, 200);
      });
    }
  }

  close(): void {
    this.socket.close();
  }
}
