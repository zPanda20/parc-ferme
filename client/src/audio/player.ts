/** Plays the mixer in the browser: starts it once the browser allows sound, and keeps the volume. One for the whole page. */
import processorUrl from './processor.ts?worker&url';
import v12Url from '../../../assets/sounds/v12.wav?url';
import v8Url from '../../../assets/sounds/v8.wav?url';
import { readRecordings } from './cycles';
import type { MixerMessage } from './protocol';
import { readSettings, type SoundSettings } from './settings';

const KEY = 'parc-ferme.sound';

class SoundPlayer {
  settings: SoundSettings = readSettings(load());
  private context: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private volume: GainNode | null = null;
  /** The mixer needs it, and may start after the race did. */
  private grid: MixerMessage | null = null;

  /** Call it when a race opens. The second time it does nothing. */
  start(): void {
    if (this.context) return;
    // A race without sound is still a race.
    this.open().catch((error: unknown) => console.warn('No sound.', error));
  }

  readonly send = (m: MixerMessage): void => {
    if (m.type === 'grid') this.grid = m;
    // While the audio thread sleeps, messages would only pile up.
    else if (this.context?.state !== 'running') return;
    this.node?.port.postMessage(m);
  };

  set(change: Partial<SoundSettings>): void {
    this.settings = { ...this.settings, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      // Private windows may not keep anything. It still holds for now.
    }
    this.apply();
  }

  private async open(): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    // Browsers wait for a click or a key before they play anything. A hidden tab shows nothing, so it is silent too.
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, this.wake);
    document.addEventListener('visibilitychange', () => (document.hidden ? void context.suspend() : this.wake()));

    const file = async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.arrayBuffer();
    };
    const [v12, v8] = await Promise.all([file(v12Url), file(v8Url), context.audioWorklet.addModule(processorUrl)]);
    this.node = new AudioWorkletNode(context, 'race-sound', { numberOfInputs: 0, outputChannelCount: [2] });
    this.volume = context.createGain();
    this.node.connect(this.volume).connect(context.destination);
    this.node.port.postMessage({ type: 'recordings', recordings: readRecordings(v12, v8) } satisfies MixerMessage);
    if (this.grid) this.node.port.postMessage(this.grid);
    this.apply();
    this.wake();
  }

  private readonly wake = (): void => {
    if (this.context?.state === 'suspended' && !document.hidden) void this.context.resume();
  };

  private apply(): void {
    const { on, volume } = this.settings;
    // Squared, so that the slider feels even to the ear.
    if (this.volume && this.context) this.volume.gain.setTargetAtTime(on ? volume ** 2 * 1.6 : 0, this.context.currentTime, 0.03);
  }
}

function load(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export const player = new SoundPlayer();
