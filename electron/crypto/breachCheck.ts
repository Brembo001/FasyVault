import crypto from 'node:crypto';
import https from 'node:https';

/**
 * Privacy-preserving k-anonymity breach check against Have I Been Pwned Pwned Passwords API.
 *
 * Security guarantees:
 * - Never transmits the plaintext password or the full SHA-1 hash.
 * - Only sends the first 5 hex characters of SHA-1(password) over HTTPS.
 * - Compares the remaining 35-character suffix locally in memory.
 */
export async function checkPasswordBreachKAnonymity(password: string): Promise<number | null> {
  if (!password) return 0;

  const sha1 = crypto.createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  try {
    const body = await fetchRange(prefix);
    const lines = body.split(/\r?\n/);
    for (const line of lines) {
      const [hashSuffix, countStr] = line.split(':');
      if (hashSuffix && hashSuffix.trim().toUpperCase() === suffix) {
        const parsed = Number.parseInt((countStr ?? '0').trim(), 10);
        return Number.isFinite(parsed) ? parsed : 1;
      }
    }
    return 0;
  } catch {
    // Network offline or API unreachable: never falsely claim a password is compromised
    return null;
  }
}

function fetchRange(prefix: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      `https://api.pwnedpasswords.com/range/${prefix}`,
      {
        headers: {
          'User-Agent': 'FasyVault-Password-Manager/1.0',
          'Add-Padding': 'true',
        },
        timeout: 4500,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HIBP returned status ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('HIBP request timed out'));
    });
    req.on('error', reject);
  });
}
