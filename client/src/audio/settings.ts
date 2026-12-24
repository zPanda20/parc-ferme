/** The player's choices about sound, which the browser remembers. */
export interface SoundSettings {
  on: boolean;
  /** 0..1 */
  volume: number;
}

/** What was saved, as far as it makes sense. */
export function readSettings(saved: string | null): SoundSettings {
  const usual: SoundSettings = { on: true, volume: 0.6 };
  let value: Partial<SoundSettings> | null = null;
  try {
    value = JSON.parse(saved ?? 'null') as Partial<SoundSettings> | null;
  } catch {
    // Not ours. The usual then.
  }
  const { on, volume } = value ?? {};
  return {
    on: typeof on === 'boolean' ? on : usual.on,
    volume: typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : usual.volume,
  };
}
