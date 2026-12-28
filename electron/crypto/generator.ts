import crypto from 'node:crypto';
import type {
  PassphraseGeneratorOptions,
  PasswordGeneratorOptions,
  PasswordStrengthResult,
} from '../../shared/types';
import { PASSPHRASE_WORDS } from './wordlist';

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const UPPERCASE_NO_AMBIGUOUS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const LOWERCASE_NO_AMBIGUOUS = 'abcdefghijkmnpqrstuvwxyz';
const NUMBERS = '0123456789';
const NUMBERS_NO_AMBIGUOUS = '23456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/|~';

/**
 * Cryptographically secure uniform random integer in [0, max).
 * Uses Node.js crypto.randomInt (CSPRNG, rejection-sampled, no modulo bias).
 */
export function csprngInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) {
    throw new Error('csprngInt: max must be a positive integer');
  }
  return crypto.randomInt(0, max);
}

function pickRandomChar(pool: string): string {
  return pool[csprngInt(pool.length)];
}

/**
 * Fisher-Yates shuffle using CSPRNG.
 */
function shuffleArray<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = csprngInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generatePassword(options: PasswordGeneratorOptions): string {
  const length = Math.min(128, Math.max(8, Math.floor(options.length)));

  const pools: string[] = [];
  if (options.uppercase) {
    pools.push(options.excludeAmbiguous ? UPPERCASE_NO_AMBIGUOUS : UPPERCASE);
  }
  if (options.lowercase) {
    pools.push(options.excludeAmbiguous ? LOWERCASE_NO_AMBIGUOUS : LOWERCASE);
  }
  if (options.numbers) {
    pools.push(options.excludeAmbiguous ? NUMBERS_NO_AMBIGUOUS : NUMBERS);
  }
  if (options.symbols) {
    pools.push(SYMBOLS);
  }

  const custom = (options.customCharset ?? '').trim();
  if (custom.length > 0) {
    // Deduplicate custom charset
    const uniqueCustom = Array.from(new Set(custom.split(''))).join('');
    if (uniqueCustom.length > 0) {
      pools.push(uniqueCustom);
    }
  }

  if (pools.length === 0) {
    // Fallback to lowercase + numbers if user unchecked everything
    pools.push(LOWERCASE, NUMBERS);
  }

  const combinedPool = Array.from(new Set(pools.join('').split(''))).join('');
  const chars: string[] = [];

  // Guarantee at least one character from each enabled pool
  for (const pool of pools) {
    if (chars.length < length) {
      chars.push(pickRandomChar(pool));
    }
  }

  while (chars.length < length) {
    chars.push(pickRandomChar(combinedPool));
  }

  return shuffleArray(chars).join('');
}

export function generateMultiplePasswords(options: PasswordGeneratorOptions): string[] {
  const count = Math.min(25, Math.max(1, Math.floor(options.count || 1)));
  const results: string[] = [];
  for (let i = 0; i < count; i++) {
    results.push(generatePassword(options));
  }
  return results;
}

export function generatePassphrase(options: PassphraseGeneratorOptions): string {
  const wordCount = Math.min(12, Math.max(3, Math.floor(options.wordCount || 5)));
  const words: string[] = [];

  for (let i = 0; i < wordCount; i++) {
    let word = PASSPHRASE_WORDS[csprngInt(PASSPHRASE_WORDS.length)];
    if (options.capitalize) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
    words.push(word);
  }

  if (options.includeNumber && words.length > 0) {
    const idx = csprngInt(words.length);
    const num = csprngInt(100);
    words[idx] = `${words[idx]}${num}`;
  }

  const sep = options.separator ?? '-';
  return words.join(sep);
}

const COMMON_WEAK_PATTERNS = [
  'password',
  '123456',
  'qwerty',
  'admin',
  'letmein',
  'welcome',
  'iloveyou',
  'abc123',
  'monkey',
  'dragon',
  'passw0rd',
  'fasyvault',
];

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return {
      score: 0,
      label: 'Critical',
      entropyBits: 0,
      feedback: ['Password cannot be empty.'],
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigit) poolSize += 10;
  if (hasSymbol) poolSize += 32;
  if (poolSize === 0) poolSize = 26;

  const uniqueChars = new Set(password.split('')).size;
  const repetitionFactor = Math.min(1, uniqueChars / Math.max(1, password.length * 0.6));
  const rawEntropy = password.length * Math.log2(poolSize);
  const entropyBits = Math.round(rawEntropy * (0.5 + 0.5 * repetitionFactor));

  const feedback: string[] = [];
  let penalty = 0;

  if (password.length < 8) {
    penalty += 35;
    feedback.push('Use at least 12 characters (minimum 8).');
  } else if (password.length < 12) {
    penalty += 15;
    feedback.push('Consider increasing length to 12+ characters.');
  }

  const lower = password.toLowerCase();
  if (COMMON_WEAK_PATTERNS.some((p) => lower.includes(p))) {
    penalty += 35;
    feedback.push('Avoid common words or predictable patterns.');
  }

  if (/(.)\1{2,}/.test(password)) {
    penalty += 15;
    feedback.push('Avoid repeating the same character consecutively.');
  }

  if (/^(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|qwerty)/i.test(password)) {
    penalty += 20;
    feedback.push('Avoid sequential keyboard or numeric patterns.');
  }

  let varietyCount = 0;
  if (hasLower) varietyCount++;
  if (hasUpper) varietyCount++;
  if (hasDigit) varietyCount++;
  if (hasSymbol) varietyCount++;

  if (varietyCount < 3 && password.length < 16) {
    penalty += 10;
    feedback.push('Mix uppercase, lowercase, numbers, and symbols.');
  }

  // Map entropy (0..100+ bits) to 0..100 score minus penalties
  const baseScore = Math.min(100, Math.round((entropyBits / 90) * 100));
  const score = Math.max(0, Math.min(100, baseScore - penalty));

  let label: PasswordStrengthResult['label'];
  if (score < 25) label = 'Critical';
  else if (score < 45) label = 'Weak';
  else if (score < 65) label = 'Fair';
  else if (score < 85) label = 'Strong';
  else label = 'Very Strong';

  if (feedback.length === 0 && score >= 80) {
    feedback.push('Strong password with high entropy.');
  }

  return { score, label, entropyBits, feedback };
}
