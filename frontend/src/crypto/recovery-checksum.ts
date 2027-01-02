
const CHECKSUM_LENGTH = 4;

/**
 * Generate a four-byte SHA-256 checksum of a recovery secret.
 *
 * This checksum detects accidental transcription errors.
 * It is not an authentication mechanism.
 */
export async function generateRecoveryChecksum(
  secret: Uint8Array,
): Promise<Uint8Array> {
  if (secret.length !== 32) {
    throw new Error("Recovery secret must be exactly 32 bytes.");
  }

  const input = new Uint8Array(secret.length);
  input.set(secret);

  try {
    const digest = await crypto.subtle.digest("SHA-256", input);

    return new Uint8Array(digest).slice(0, CHECKSUM_LENGTH);
  } finally {
    input.fill(0);
  }
}

/**
 * Verify a recovery-secret checksum.
 */
export async function verifyRecoveryChecksum(
  secret: Uint8Array,
  expectedChecksum: Uint8Array,
): Promise<boolean> {
  if (expectedChecksum.length !== CHECKSUM_LENGTH) {
    throw new Error("Recovery checksum must be exactly 4 bytes.");
  }

  const actualChecksum = await generateRecoveryChecksum(secret);

  let difference = 0;

  for (let i = 0; i < CHECKSUM_LENGTH; i++) {
    difference |= actualChecksum[i] ^ expectedChecksum[i];
  }

  actualChecksum.fill(0);

  return difference === 0;
}
