
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateRecoverySalt,
  deriveRecoveryWrappingKey,
} from "../recovery-kdf.ts";

import {
  wrapVaultMasterKey,
} from "../key-wrap.ts";

const secret = new Uint8Array(32).fill(42);
const salt = new Uint8Array(32).fill(7);
const vaultId = new Uint8Array(16).fill(9);
const vmk = new Uint8Array(32).fill(11);

test("generates a random 32-byte recovery salt", () => {
  const generated = generateRecoverySalt();

  assert.ok(generated instanceof Uint8Array);
  assert.equal(generated.length, 32);
});

test("generates different salts on separate calls", () => {
  assert.notDeepEqual(
    generateRecoverySalt(),
    generateRecoverySalt(),
  );
});

test("derives a non-extractable AES-256-KW key", async () => {
  const key = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  assert.equal(key.algorithm.name, "AES-KW");
  assert.equal(key.algorithm.length, 256);
  assert.equal(key.extractable, false);
  assert.deepEqual(key.usages, ["wrapKey", "unwrapKey"]);
});

test("derives the same key for identical inputs", async () => {
  const first = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  const second = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  const firstWrapped = await wrapVaultMasterKey(vmk, first);
  const secondWrapped = await wrapVaultMasterKey(vmk, second);

  assert.deepEqual(
    new Uint8Array(firstWrapped),
    new Uint8Array(secondWrapped),
  );
});

test("different salts produce different wrapping keys", async () => {
  const first = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  const second = await deriveRecoveryWrappingKey(
    secret,
    new Uint8Array(32).fill(8),
    vaultId,
  );

  const firstWrapped = await wrapVaultMasterKey(vmk, first);
  const secondWrapped = await wrapVaultMasterKey(vmk, second);

  assert.notDeepEqual(
    new Uint8Array(firstWrapped),
    new Uint8Array(secondWrapped),
  );
});

test("different vault IDs produce different wrapping keys", async () => {
  const first = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  const second = await deriveRecoveryWrappingKey(
    secret,
    salt,
    new Uint8Array(16).fill(10),
  );

  const firstWrapped = await wrapVaultMasterKey(vmk, first);
  const secondWrapped = await wrapVaultMasterKey(vmk, second);

  assert.notDeepEqual(
    new Uint8Array(firstWrapped),
    new Uint8Array(secondWrapped),
  );
});

test("different recovery secrets produce different wrapping keys", async () => {
  const first = await deriveRecoveryWrappingKey(
    secret,
    salt,
    vaultId,
  );

  const second = await deriveRecoveryWrappingKey(
    new Uint8Array(32).fill(43),
    salt,
    vaultId,
  );

  const firstWrapped = await wrapVaultMasterKey(vmk, first);
  const secondWrapped = await wrapVaultMasterKey(vmk, second);

  assert.notDeepEqual(
    new Uint8Array(firstWrapped),
    new Uint8Array(secondWrapped),
  );
});

test("rejects an incorrectly sized recovery secret", async () => {
  await assert.rejects(
    deriveRecoveryWrappingKey(
      new Uint8Array(16),
      salt,
      vaultId,
    ),
    /32 bytes/,
  );
});

test("rejects an incorrectly sized salt", async () => {
  await assert.rejects(
    deriveRecoveryWrappingKey(
      secret,
      new Uint8Array(16),
      vaultId,
    ),
    /32 bytes/,
  );
});

test("rejects an incorrectly sized vault ID", async () => {
  await assert.rejects(
    deriveRecoveryWrappingKey(
      secret,
      salt,
      new Uint8Array(32),
    ),
    /16 bytes/,
  );
});

test("matches independently verified HKDF-SHA-256 and AES-KW vector", async () => {
  const key = await deriveRecoveryWrappingKey(
    new Uint8Array(32).fill(42),
    new Uint8Array(32).fill(7),
    new Uint8Array(16).fill(9),
  );

  const wrapped = await wrapVaultMasterKey(
    new Uint8Array(32).fill(11),
    key,
  );

  const actual = Buffer.from(wrapped).toString("hex");

  const expected =
    "1ba3a62c3a341dbe7e608095b7dd0be4" +
    "dfc2557f2d5f4bc653d51cfa8f8cc7e3" +
    "24e2b76c0829c36b";

  assert.equal(actual, expected);
});
