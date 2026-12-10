declare module 'ws' {
  import type { EventEmitter } from 'events';
  import type http from 'http';
  import type net from 'net';

  export class WebSocket extends EventEmitter {
    static readonly CONNECTING: 0;
    static readonly OPEN: 1;
    static readonly CLOSING: 2;
    static readonly CLOSED: 3;
    readonly readyState: number;
    send(data: string | Buffer | ArrayBuffer | ArrayBufferView): void;
    close(code?: number, data?: string | Buffer): void;
  }

  export class WebSocketServer extends EventEmitter {
    constructor(options?: { noServer?: boolean; server?: http.Server; path?: string });
    handleUpgrade(
      request: http.IncomingMessage,
      socket: net.Socket | import('stream').Duplex,
      upgradeHead: Buffer,
      callback: (client: WebSocket, request: http.IncomingMessage) => void
    ): void;
    close(cb?: (err?: Error) => void): void;
  }
}
