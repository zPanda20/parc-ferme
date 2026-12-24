/** The mixer on the browser's audio thread. */
import { RaceMixer } from './mixer';
import type { MixerMessage } from './protocol';

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class RaceSoundProcessor extends AudioWorkletProcessor {
  private readonly mixer = new RaceMixer(sampleRate);

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<MixerMessage>) => this.mixer.message(e.data);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0] ?? [];
    if (left && right) this.mixer.process(left, right, left.length);
    return true;
  }
}

registerProcessor('race-sound', RaceSoundProcessor);
