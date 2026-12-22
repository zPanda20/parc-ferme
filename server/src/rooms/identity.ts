import { createHash, randomBytes, randomInt } from 'node:crypto';
import { NAME_MAX, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../../../shared/protocol';

export const newId = (): string => randomBytes(9).toString('base64url');
export const newToken = (): string => randomBytes(24).toString('base64url');
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const newRoomCode = (): string =>
  Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');

/** A display name with stray spaces and invisible characters removed, or null if nothing usable is left. */
export function cleanName(name: string): string | null {
  const clean = name
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(/\p{C}/gu, '')
    .trim();
  return clean && [...clean].length <= NAME_MAX ? clean : null;
}
