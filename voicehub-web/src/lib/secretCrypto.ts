import crypto from 'crypto';

/**
 * Encrypts small secrets (Apollo API keys, and anything similar added
 * later) before they're stored in the database. Uses AES-256-GCM with a
 * random IV per value — the IV and auth tag are stored alongside the
 * ciphertext (all base64, single string) so decrypt() is self-contained.
 *
 * The key comes from APOLLO_KEY_ENCRYPTION_SECRET — 32 raw bytes, base64
 * encoded. Generate one with: `openssl rand -base64 32`. Rotating this key
 * invalidates every stored secret encrypted with the old one, so treat it
 * like any other production credential: set once, back it up securely.
 */
function getKey(): Buffer {
  const secret = process.env.APOLLO_KEY_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error('APOLLO_KEY_ENCRYPTION_SECRET is not set — cannot encrypt/decrypt stored credentials.');
  }
  const key = Buffer.from(secret, 'base64');
  if (key.length !== 32) {
    throw new Error('APOLLO_KEY_ENCRYPTION_SECRET must decode to exactly 32 bytes — generate with `openssl rand -base64 32`.');
  }
  return key;
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12); // 96-bit IV, standard for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // iv (12) + authTag (16) + ciphertext, all concatenated then base64'd as one string.
  return Buffer.concat([iv, authTag, ciphertext]).toString('base64');
}

export function decryptSecret(stored: string): string {
  const raw = Buffer.from(stored, 'base64');
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
