/** The sound button for the race's bar, with the volume next to it. */
import { h } from '../dom';
import { player } from './player';
import './sound.css';

export function soundControl(): HTMLElement {
  const button = h('button', { onclick: () => change({ on: !player.settings.on }) }, 'Sound');
  const slider = h('input', { type: 'range', min: '0', max: '100', oninput: () => change({ on: Number(slider.value) > 0, volume: Number(slider.value) / 100 }) });
  slider.setAttribute('aria-label', 'Volume');
  const show = () => {
    const { on, volume } = player.settings;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
    slider.value = String(on ? Math.round(volume * 100) : 0);
  };
  const change = (settings: Partial<typeof player.settings>) => {
    // Switching it on after sliding it to nothing should give some sound.
    if (settings.on && settings.volume === undefined && player.settings.volume === 0) settings.volume = 0.6;
    player.set(settings);
    show();
  };
  show();
  return h('div', { className: 'sound-control' }, button, slider);
}
