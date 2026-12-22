/** The fields for choosing a race: on the home screen and in the lobby. */
import { LAPS } from '../../../shared/protocol';
import { TRACKS } from '../../../shared/track';
import { h } from '../dom';

export function trackSelect(trackId: string, changed: (trackId: string) => void): HTMLSelectElement {
  const select = h(
    'select',
    { id: 'track', onchange: () => changed(select.value) },
    ...TRACKS.map(({ id, name }) => h('option', { value: id, selected: id === trackId }, name)),
  );
  return select;
}

/** `changed` only hears numbers that are allowed. */
export function lapsInput(laps: number, changed: (laps: number) => void): HTMLInputElement {
  const input = h('input', {
    id: 'laps',
    type: 'number',
    min: String(LAPS.min),
    max: String(LAPS.max),
    required: true,
    value: String(laps),
    oninput: () => {
      if (input.checkValidity()) changed(input.valueAsNumber);
    },
  });
  return input;
}
