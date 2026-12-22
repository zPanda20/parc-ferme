import { PROTOCOL_VERSION, type ServerMessage } from '../../shared/protocol';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.textContent = 'Connecting…';

const socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
socket.onmessage = (e: MessageEvent<string>) => {
  const message = JSON.parse(e.data) as ServerMessage;
  if (message.type !== 'hello') return;
  app.textContent = message.protocol === PROTOCOL_VERSION ? 'Connected to Parc Fermé.' : 'Please reload the page.';
};
socket.onclose = () => (app.textContent = 'No connection to the server.');
