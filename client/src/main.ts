import type { RoomState, ServerMessage } from '../../shared/protocol';
import type { RaceSetup } from '../../shared/race';
import { h } from './dom';
import { homeScreen } from './lobby/home';
import { lobbyScreen } from './lobby/lobby';
import { Connection } from './net/connection';
import { ERROR_TEXT } from './net/errors';
import { forgetPlace, savedPlaces, savePlace, tabPlace, type Place } from './net/places';
import { RaceView } from './race/raceView';
import './style.css';
import './lobby/lobby.css';

const app = document.querySelector<HTMLDivElement>('#app')!;
const notice = h('div', { className: 'notice', role: 'status', hidden: true });
document.body.append(notice);

let room: RoomState | null = null;
let race: RaceView | null = null;
let me = '';
/** The name typed for the room being entered. */
let myName = '';
/** The place being rejoined, until the server answers. */
let rejoining: Place | null = null;
let noticeTimer = 0;

function say(text: string, stay = false): void {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.hidden = !text;
  if (text && !stay) noticeTimer = window.setTimeout(() => (notice.hidden = true), 5000);
}

const connection = new Connection({
  open() {
    say('');
    const place = tabPlace();
    if (place) rejoin(place);
    else showHome();
  },
  lost: () => say('Connection lost. Trying again…', true),
  outdated: () => say('Parc Fermé has been updated. Please reload the page.', true),
  message: receive,
});

function rejoin(place: Place): void {
  rejoining = place;
  myName = place.name;
  connection.send({ type: 'rejoin', code: place.code, token: place.token });
}

function closeRace(): void {
  race?.dispose();
  race = null;
}

function showHome(): void {
  closeRace();
  room = null;
  app.replaceChildren(
    homeScreen(savedPlaces(), location.hash.slice(1).toUpperCase(), {
      create(name) {
        myName = name.trim();
        connection.send({ type: 'createRoom', name });
      },
      join(code, name) {
        myName = name.trim();
        connection.send({ type: 'joinRoom', code, name });
      },
      rejoin,
    }),
  );
}

function showRoom(): void {
  if (!room) return;
  if (room.phase !== 'lobby') return race?.setRoom(room); // The race itself follows in 'raceStart'.
  closeRace();
  app.replaceChildren(
    lobbyScreen(room, me, {
      pickSeat: (seat) => connection.send({ type: 'pickSeat', seat }),
      pickTeams: (teams) => connection.send({ type: 'pickTeams', teams }),
      startRace: (laps) => connection.send({ type: 'startRace', laps }),
      removePlayer: (playerId) => connection.send({ type: 'removePlayer', playerId }),
      leave: () => connection.send({ type: 'leaveRoom' }),
    }),
  );
}

function showRace(raceId: string, setup: RaceSetup): void {
  if (race?.raceId === raceId) return race.reconnected();
  closeRace();
  race = new RaceView(raceId, setup, room!, me, {
    command: (ref, car, command) => connection.send({ type: 'command', ref, car, command }),
    backToLobby: () => connection.send({ type: 'backToLobby' }),
    leave: () => connection.send({ type: 'leaveRoom' }),
  });
  app.replaceChildren(race.element);
}

function receive(message: ServerMessage): void {
  switch (message.type) {
    case 'joined':
      rejoining = null;
      me = message.playerId;
      savePlace({ code: message.code, token: message.token, name: myName });
      history.replaceState(null, '', `#${message.code}`);
      break;
    case 'room':
      room = message.room;
      showRoom();
      break;
    case 'raceStart':
      showRace(message.raceId, message.setup);
      break;
    case 'snapshot':
    case 'events':
    case 'commandResult':
    case 'raceEnd':
      race?.receive(message);
      break;
    case 'left': {
      const place = tabPlace();
      if (place) forgetPlace(place.token);
      history.replaceState(null, '', location.pathname);
      showHome();
      break;
    }
    case 'error':
      if (rejoining) {
        if (message.code === 'bad-token' || message.code === 'no-such-room') forgetPlace(rejoining.token);
        rejoining = null;
        showHome();
      }
      say(ERROR_TEXT[message.code]);
      break;
  }
}
