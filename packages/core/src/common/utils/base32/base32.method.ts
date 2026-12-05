import { ApplicationError } from '../../definitions/common.errors.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE32_CHARACTER_MASK = 0x1f;
const BITS_BUFFER_MASK = 0xffff;
const BITS_PER_BASE32_CHARACTER = 5;
const BITS_PER_BYTE = 8;
const BYTE_MASK = 0xff;

const regExps = {
  padding: new RegExp(/=+$/u)
};

export function base32Decode(value: string): Buffer {
  const normalizedValue = value.toUpperCase().replace(regExps.padding, '');
  const bytes: number[] = [];
  let bits = 0;
  let bitsCount = 0;
  for (const character of normalizedValue) {
    const characterValue = BASE32_ALPHABET.indexOf(character);
    if (characterValue === -1) {
      throw new ApplicationError(`Invalid base32 character "${character}".`);
    }
    bits =
      ((bits << BITS_PER_BASE32_CHARACTER) | characterValue) & BITS_BUFFER_MASK;
    bitsCount += BITS_PER_BASE32_CHARACTER;
    if (bitsCount >= BITS_PER_BYTE) {
      bitsCount -= BITS_PER_BYTE;
      bytes.push((bits >>> bitsCount) & BYTE_MASK);
    }
  }
  return Buffer.from(bytes);
}

export function base32Encode(value: Buffer): string {
  let bits = 0;
  let bitsCount = 0;
  let result = '';
  for (const byte of value) {
    bits = ((bits << BITS_PER_BYTE) | byte) & BITS_BUFFER_MASK;
    bitsCount += BITS_PER_BYTE;
    while (bitsCount >= BITS_PER_BASE32_CHARACTER) {
      bitsCount -= BITS_PER_BASE32_CHARACTER;
      result += BASE32_ALPHABET[(bits >>> bitsCount) & BASE32_CHARACTER_MASK];
    }
  }
  if (bitsCount > 0) {
    result +=
      BASE32_ALPHABET[
        (bits << (BITS_PER_BASE32_CHARACTER - bitsCount)) &
          BASE32_CHARACTER_MASK
      ];
  }
  return result;
}
