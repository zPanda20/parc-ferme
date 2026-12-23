/** The first screen: create a room, join one, or go back to one. */
import { LAPS, NAME_MAX, ROOM_CODE_LENGTH } from '../../../shared/protocol';
import { DEFAULT_TRACK, trackDef } from '../../../shared/track';
import { h } from '../dom';
import { credits } from './credits';
import type { Place } from '../net/places';
import { lapsInput, trackSelect } from './raceChoice';
import type { Watch } from './watch';

export interface HomeActions {
  create(name: string): void;
  join(code: string, name: string): void;
  rejoin(place: Place): void;
  /** On your own, with the AI in every seat. The name may be empty. */
  watch(watch: Watch, name: string): void;
}

/** Kept for the next time this screen shows. */
const choice: Watch = { trackId: DEFAULT_TRACK, laps: LAPS.default };

export function homeScreen(places: Place[], inviteCode: string, actions: HomeActions): HTMLElement {
  const name = h('input', {
    id: 'name',
    maxLength: NAME_MAX,
    autocomplete: 'username',
    required: true,
    value: places[0]?.name ?? '',
  });
  const code = h('input', {
    id: 'code',
    className: 'code-input',
    maxLength: ROOM_CODE_LENGTH,
    autocomplete: 'off',
    spellcheck: false,
    value: inviteCode,
  });

  const form = h(
    'form',
    { className: 'home-form', noValidate: true },
    h('label', { htmlFor: 'name' }, 'Your name'),
    name,
    h('label', { htmlFor: 'code' }, 'Room code'),
    h('div', { className: 'home-join' }, code, h('button', { className: 'primary', type: 'submit' }, 'Join room')),
    h(
      'button',
      { type: 'button', className: 'home-create', onclick: () => actions.create(name.value) },
      'Create a new room',
    ),
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    actions.join(code.value, name.value);
  };

  const watch = h(
    'form',
    { className: 'home-watch' },
    h('h2', {}, 'Watch on your own'),
    h('p', { className: 'small' }, 'The AI fills every seat. Nobody else has to be here.'),
    h('label', { htmlFor: 'track' }, 'Track'),
    trackSelect(choice.trackId, (trackId) => (choice.trackId = trackId)),
    h('label', { htmlFor: 'laps' }, 'Laps'),
    lapsInput(choice.laps, (laps) => (choice.laps = laps)),
    h('button', { type: 'submit' }, 'Watch a race'),
  );
  watch.onsubmit = (e) => {
    e.preventDefault();
    actions.watch({ ...choice }, name.value);
  };

  return h(
    'main',
    { className: 'home' },
    h('h1', {}, 'Parc Fermé'),
    h('p', { className: 'home-intro' }, 'Race night with friends. Run a team, drive, sponsor, bet or make the rules.'),
    form,
    watch,
    places.length > 0 &&
      h(
        'section',
        { className: 'home-places' },
        h('h2', {}, 'Your rooms'),
        ...places.map((p) =>
          h('button', { onclick: () => actions.rejoin(p) }, h('b', {}, p.code), h('span', {}, `as ${p.name}`)),
        ),
      ),
    credits(),
  );
}

/** While a race to watch alone is on its way. */
export const waitingScreen = (trackId: string, leave: () => void): HTMLElement =>
  h(
    'main',
    { className: 'home' },
    h('h1', {}, trackDef(trackId).name),
    h(
      'p',
      { className: 'home-intro', role: 'status' },
      'Getting the race ready. The first time at a circuit this can take a minute or two.',
    ),
    h('button', { onclick: leave }, 'Cancel'),
  );
