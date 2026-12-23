/** The offline game: no server, no rooms, one race at a time in this browser. */
import { OFFLINE_PLAYER } from '../../../server/src/offline/messages';
import type { RoomState, ServerMessage } from '../../../shared/protocol';
import { trackDef } from '../../../shared/track';
import { h } from '../dom';
import { waitingScreen } from '../lobby/home';
import { RaceView } from '../race/raceView';
import { worldFor } from '../race/world';
import '../style.css';
import '../lobby/lobby.css';
import { offlineHome, type OfflineChoice } from './home';
import { LocalConnection } from './localConnection';
import './offline.css';

const app = document.querySelector<HTMLDivElement>('#app')!;
const notice = h('div', { className: 'notice', role: 'status', hidden: true });
document.body.append(notice);

let connection: LocalConnection | null = null;
let room: RoomState | null = null;
let race: RaceView | null = null;
let buildTimer = 0;

function showHome(problem = ''): void {
  clearTimeout(buildTimer);
  connection?.close();
  race?.dispose();
  connection = room = race = null;
  notice.textContent = problem;
  notice.hidden = !problem;
  app.replaceChildren(offlineHome(start));
}

function start(choice: OfflineChoice): void {
  notice.hidden = true;
  app.replaceChildren(waitingScreen(trackDef(choice.trackId).name, () => showHome()));
  connection = new LocalConnection(choice, receive);
  // Once the waiting screen is showing: this holds up the page for a moment.
  buildTimer = window.setTimeout(() => worldFor(choice.trackId), 100);
}

function receive(message: ServerMessage): void {
  switch (message.type) {
    case 'room':
      room = message.room;
      break;
    case 'raceStart':
      race = new RaceView(message, room!, OFFLINE_PLAYER, {
        command: (ref, car, command) => connection!.send({ type: 'command', ref, car, command }),
        // The host's buttons, and here nobody is the host.
        startRace: () => undefined,
        backToLobby: () => undefined,
        leave: () => showHome(),
        leaveText: 'Leave race',
      });
      app.replaceChildren(race.element);
      break;
    case 'error':
      showHome('The race stopped because something went wrong. Start another one.');
      break;
    case 'strategies':
      race?.setStrategies(message.strategies);
      break;
    default:
      race?.receive(message);
  }
}

showHome();
