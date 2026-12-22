/** The first screen: create a room, join one, or go back to one. */
import { NAME_MAX, ROOM_CODE_LENGTH } from '../../../shared/protocol';
import { h } from '../dom';
import { credits } from './credits';
import type { Place } from '../net/places';

export interface HomeActions {
  create(name: string): void;
  join(code: string, name: string): void;
  rejoin(place: Place): void;
}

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

  return h(
    'main',
    { className: 'home' },
    h('h1', {}, 'Parc Fermé'),
    h('p', { className: 'home-intro' }, 'Race night with friends. Run a team, drive, sponsor, bet or make the rules.'),
    form,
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
