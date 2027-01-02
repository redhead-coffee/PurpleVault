
import { argon2id } from "hash-wasm";

export const ARGON2ID_CONFIG = {
  version: 1,
  algorithm: "argon2id",
  memorySize: 65_536,
  iterations: 3,
  parallelism: 4,
  saltLength: 16,
  hashLength: 32,
} as const;

export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(
    new Uint8Array(ARGON2ID_CONFIG.saltLength),
  );
}

export async function derivePasswordKey(
  password: string,
  salt: Uint8Array,
): Promise<Uint8Array> {
  if (password.length === 0) {
    throw new Error("Password cannot be empty.");
  }

  if (salt.length !== ARGON2ID_CONFIG.saltLength) {
    throw new Error("Invalid Argon2id salt length.");
  }

  const passwordBytes = new TextEncoder().encode(password);

  return argon2id({
    password: passwordBytes,
    salt,
    iterations: ARGON2ID_CONFIG.iterations,
    parallelism: ARGON2ID_CONFIG.parallelism,
    memorySize: ARGON2ID_CONFIG.memorySize,
    hashLength: ARGON2ID_CONFIG.hashLength,
    outputType: "binary",
  });
}
