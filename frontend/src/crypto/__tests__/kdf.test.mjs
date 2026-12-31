
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARGON2ID_CONFIG,
  generateSalt,
  derivePasswordKey,
} from "../kdf.ts";

test("generates a cryptographically random 16-byte salt", () => {
  const salt = generateSalt();

  assert.ok(salt instanceof Uint8Array);
  assert.equal(salt.length, 16);
});

test("generates different salts on separate calls", () => {
  const first = generateSalt();
  const second = generateSalt();

  assert.notDeepEqual(first, second);
});

test("derives a 32-byte password key", async () => {
  const salt = generateSalt();

  const key = await derivePasswordKey(
    "purplevault-test-only",
    salt,
  );

  assert.ok(key instanceof Uint8Array);
  assert.equal(key.length, 32);
});

test("rejects an empty password", async () => {
  const salt = generateSalt();

  await assert.rejects(
    derivePasswordKey("", salt),
    /Password cannot be empty/,
  );
});

test("rejects an invalid salt length", async () => {
  const invalidSalt = new Uint8Array(8);

  await assert.rejects(
    derivePasswordKey("test-password", invalidSalt),
    /Invalid Argon2id salt length/,
  );
});

test("uses the expected KDF configuration", () => {
  assert.equal(ARGON2ID_CONFIG.memorySize, 65536);
  assert.equal(ARGON2ID_CONFIG.iterations, 3);
  assert.equal(ARGON2ID_CONFIG.parallelism, 4);
  assert.equal(ARGON2ID_CONFIG.hashLength, 32);
});

test("supports Unicode passwords using UTF-8 encoding", async () => {
  const salt = generateSalt();

  const key = await derivePasswordKey(
    "pässword🔐",
    salt,
  );

  assert.ok(key instanceof Uint8Array);
  assert.equal(key.length, 32);
});