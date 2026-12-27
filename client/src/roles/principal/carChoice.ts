/** The team's chassis and engine: the choice for its principal, and the names everybody sees. */
import { stockTeamOf } from '../../../../liveries/stock-car/teams';
import { CHASSIS, ENGINES, type CarSetup, type Chassis, type Engine } from '../../../../shared/carSetup';
import type { RoomState } from '../../../../shared/protocol';
import { h } from '../../dom';
import { chassisPicture } from '../../lobby/carPictures';
import './carChoice.css';

export const CHASSIS_NAMES: Record<Chassis, string> = { 'high-downforce': 'High downforce', 'low-downforce': 'Low downforce' };
export const ENGINE_NAMES: Record<Engine, string> = { v10: 'V10', v12: 'V12' };

const CHASSIS_TEXT: Record<Chassis, string> = {
  'high-downforce': 'Quicker through corners. More drag, so slower on the straights.',
  'low-downforce': 'Faster on the straights. Less grip, so slower through corners.',
};
const ENGINE_TEXT: Record<Engine, string> = {
  v10: 'Lighter. Accelerates harder and is easier on its tyres.',
  v12: 'Heavier. Higher top speed, but wears its tyres sooner.',
};

/** For under a team's name. */
export const carNames = ({ chassis, engine }: CarSetup): HTMLElement =>
  h('p', { className: 'car-names' }, h('span', {}, CHASSIS_NAMES[chassis]), ' ', h('span', {}, ENGINE_NAMES[engine]));

/** Who the team races as in stock cars, and in what. */
export function stockCarNames(teamId: string): HTMLElement {
  const { name, make } = stockTeamOf(teamId);
  return h('p', { className: 'car-names' }, h('span', {}, name), ' ', h('span', {}, make.name));
}

/** `picked` null: they can't be changed now. `teamId`: whose livery the pictures show. */
export function carChoice(car: CarSetup, teamId: string, picked: ((car: CarSetup) => void) | null): HTMLElement {
  const group = <T extends string>(label: string, options: readonly T[], now: T, name: Record<T, string>, text: Record<T, string>, pick: (option: T) => void, show?: (option: T) => Node | null) =>
    h(
      'div',
      { className: 'car-options', role: 'group', ariaLabel: label },
      ...options.map((option) =>
        h(
          'button',
          {
            type: 'button',
            className: 'car-option',
            ariaPressed: String(option === now),
            disabled: !picked,
            onclick: () => {
              if (option !== now) pick(option);
            },
          },
          show?.(option) ?? null,
          h('b', {}, name[option]),
          h('span', {}, text[option]),
        ),
      ),
    );
  return h(
    'div',
    { className: 'car-choice' },
    group('Chassis', CHASSIS, car.chassis, CHASSIS_NAMES, CHASSIS_TEXT, (chassis) => picked?.({ ...car, chassis }), (chassis) => chassisPicture(teamId, chassis)),
    group('Engine', ENGINES, car.engine, ENGINE_NAMES, ENGINE_TEXT, (engine) => picked?.({ ...car, engine })),
  );
}

/** For the principal in the lobby. Everyone else gets nothing. */
export function carPanel(room: RoomState, me: string, pick: (car: CarSetup) => void): HTMLElement | null {
  const seat = room.seats.find((s) => s.role === 'principal' && s.playerId === me);
  const team = room.teams.find((t) => t.id === seat?.teamId);
  if (!team) return null;
  if (room.cars === 'stock')
    return h('section', { className: 'car-panel' }, h('h2', {}, 'Your cars'), h('p', { className: 'lobby-hint' }, `In stock cars your team races as ${stockTeamOf(team.id).name}, in the ${stockTeamOf(team.id).make.name}. They are all equally quick, so there is nothing to choose.`));
  const seasonOn = room.season && !room.season.over;
  return h(
    'section',
    { className: 'car-panel' },
    h('h2', {}, 'Your cars'),
    h(
      'p',
      { className: 'lobby-hint' },
      room.carsLocked
        ? 'Locked in until the season is over.'
        : seasonOn
          ? 'For both your cars. Locked in for the whole season once its first race starts.'
          : 'For both your cars. In a season, the choice is locked in from the first race to the last.',
      ' Every team can see it.',
    ),
    carChoice(team, team.id, room.carsLocked ? null : pick),
  );
}
