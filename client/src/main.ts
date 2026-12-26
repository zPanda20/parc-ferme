import type { RoomState, ServerMessage } from '../../shared/protocol';
import { trackDef } from '../../shared/track';
import { h } from './dom';
import { homeScreen, waitingScreen } from './lobby/home';
import { lobbyScreen } from './lobby/lobby';
import { WATCHER, WatchStart } from './lobby/watch';
import { Connection } from './net/connection';
import { ERROR_TEXT } from './net/errors';
import { forgetPlace, savedPlaces, savePlace, tabPlace, type Place } from './net/places';
import { RaceView } from './race/raceView';
import { worldFor } from './race/world';
import { plannedCars, Planner } from './strategy/planner';
import { lookClass, lookFor } from './theme/theme';
import type { Strategy } from '../../shared/strategy';
import './style.css';
import './lobby/lobby.css';

const app = document.querySelector<HTMLDivElement>('#app')!;
const notice = h('div', { className: 'notice', role: 'status', hidden: true });
document.body.append(notice);

let room: RoomState | null = null;
let race: RaceView | null = null;
let me = '';
/** The plans this player may see: for the race that is on, or else the next one. */
let strategies: Record<string, Strategy> = {};
let planner: Planner | null = null;
/** The name typed for the room being entered. */
let myName = '';
/** The place being rejoined, until the server answers. */
let rejoining: Place | null = null;
/** A race to watch alone that is on its way. */
let watching: WatchStart | null = null;
let noticeTimer = 0;
let buildTimer = 0;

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
  strategies = {};
  updatePlanner();
  showLook();
  watching = null;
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
      watch(watch, name) {
        myName = name.trim() || WATCHER;
        watching = new WatchStart(watch);
        connection.send({ type: 'createRoom', name: myName });
      },
    }),
  );
}

const planning = () => ({ trackId: room!.trackId, laps: room!.laps, forecast: room!.weather.forecast, cars: plannedCars(room!, me), strategies });

function planStrategy(): void {
  planner = new Planner(planning(), {
    choose: (driverId, strategy) => connection.send({ type: 'setStrategy', driverId, strategy }),
    closed: () => (planner = null),
  });
  planner.open();
}

/** Closes with the start of the race, and with the room. */
function updatePlanner(): void {
  if (!room || room.phase === 'racing') planner?.element.close();
  else planner?.update(planning());
}

/** On the whole page, so that dialogs and notices get the look too. */
function showLook(): void {
  document.body.className = lookClass(room ? lookFor(room.seats.find((s) => s.playerId === me)?.role) : 'plain');
}

function showRoom(): void {
  if (!room) return;
  showLook();
  if (room.phase !== 'lobby') {
    watching = null;
    return race?.setRoom(room); // The race itself follows in 'raceStart'.
  }
  closeRace();
  if (watching) {
    const next = watching.next(room);
    if (next) connection.send(next);
    const { watch } = watching;
    // The first circuit of a season is known once the server has drawn it.
    const trackId = 'trackId' in watch ? watch.trackId : room.season && room.trackId;
    const title = trackId ? trackDef(trackId).name : !('races' in watch) || typeof watch.races === 'number' ? 'A new season' : watch.races === 'stock' ? 'A new Stock Car championship' : 'A new speedway championship';
    app.replaceChildren(waitingScreen(title, () => connection.send({ type: 'leaveRoom' })));
    if (trackId) buildAhead(trackId);
    return;
  }
  app.replaceChildren(
    lobbyScreen(room, me, {
      pickSeat: (seat) => connection.send({ type: 'pickSeat', seat }),
      pickTrack: (trackId, cars) => connection.send({ type: 'pickTrack', trackId, ...(cars && { cars }) }),
      pickTeams: (teams) => connection.send({ type: 'pickTeams', teams }),
      pickCar: (car) => connection.send({ type: 'pickCar', car }),
      planStrategy,
      pickLaps: (laps) => connection.send({ type: 'pickLaps', laps }),
      pickWeather: (weather) => connection.send({ type: 'pickWeather', weather }),
      startRace: (laps) => connection.send({ type: 'startRace', laps }),
      startSeason: (races, laps) => connection.send({ type: 'startSeason', races, laps }),
      endSeason: () => connection.send({ type: 'endSeason' }),
      removePlayer: (playerId) => connection.send({ type: 'removePlayer', playerId }),
      leave: () => connection.send({ type: 'leaveRoom' }),
    }),
  );
  buildAhead(room.trackId);
}

/** Builds the track while people are still in the lobby, once the lobby is on screen. */
function buildAhead(trackId: string): void {
  clearTimeout(buildTimer);
  buildTimer = window.setTimeout(() => worldFor(trackId), 300);
}

function showRace(start: Extract<ServerMessage, { type: 'raceStart' }>): void {
  if (race?.raceId === start.raceId) return race.reconnected(start.past);
  closeRace();
  race = new RaceView(start, room!, me, {
    command: (ref, car, command) => connection.send({ type: 'command', ref, car, command }),
    startRace: (laps) => connection.send({ type: 'startRace', laps }),
    planStrategy,
    backToLobby: () => connection.send({ type: 'backToLobby' }),
    leave: () => connection.send({ type: 'leaveRoom' }),
  });
  race.setStrategies(strategies);
  app.replaceChildren(race.element);
}

/** The forecast is lap by lap, so it changes along. */
const onlyLapsChanged = (a: RoomState, b: RoomState) => {
  const rest = (r: RoomState) => JSON.stringify({ ...r, laps: 0, weather: r.weather.choice });
  return a.laps !== b.laps && rest(a) === rest(b);
};

function receive(message: ServerMessage): void {
  switch (message.type) {
    case 'joined':
      rejoining = null;
      me = message.playerId;
      savePlace({ code: message.code, token: message.token, name: myName });
      history.replaceState(null, '', `#${message.code}`);
      break;
    case 'room': {
      const before = room;
      room = message.room;
      // Someone at a team gets theirs right after this.
      if (!room.seats.some((s) => s.teamId && s.playerId === me)) strategies = {};
      updatePlanner();
      // Drawing the lobby again would take the field away while the host is typing in it.
      if (before && room.phase === 'lobby' && room.hostId === me && onlyLapsChanged(before, room)) break;
      showRoom();
      break;
    }
    case 'strategies':
      strategies = message.strategies;
      updatePlanner();
      if (room?.phase === 'racing') race?.setStrategies(strategies);
      break;
    case 'raceStart':
      showRace(message);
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
      if (watching) {
        // Into the lobby, where the race can still be started by hand.
        watching = null;
        showRoom();
      }
      if (rejoining) {
        if (message.code === 'bad-token' || message.code === 'no-such-room') forgetPlace(rejoining.token);
        rejoining = null;
        showHome();
      }
      say(ERROR_TEXT[message.code]);
      break;
  }
}
