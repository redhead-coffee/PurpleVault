
import { test } from "node:test";
import assert from "node:assert/strict";
import { argon2id } from "hash-wasm";

const salt = new Uint8Array([
  1, 2, 3, 4, 5, 6, 7, 8,
  9, 10, 11, 12, 13, 14, 15, 16,
]);

const password = "purplevault-test-only";

// Deliberately weak parameters.
// These are for testing only, never production.
const testParams = {
  iterations: 2,
  parallelism: 1,
  memorySize: 32,
  hashLength: 32,
  outputType: "hex",
};

async function derive(passwordInput, saltInput) {
  return argon2id({
    password: passwordInput,
    salt: saltInput,
    ...testParams,
  });
}

test("matches independently verified Argon2id output", async () => {
  const result = await derive(password, salt);

  assert.equal(
    result,
    "8e860b6f20b56c7a6dad1a01e5857ecdae0d77e2cb9efeebad0118f027169110"
  );
});

test("produces the same output for identical inputs", async () => {
  const first = await derive(password, salt);
  const second = await derive(password, salt);

  assert.equal(first, second);
});

test("different passwords produce different outputs", async () => {
  const first = await derive(password, salt);
  const second = await derive("different-password", salt);

  assert.notEqual(first, second);
});

test("different salts produce different outputs", async () => {
  const first = await derive(password, salt);
  const differentSalt = new Uint8Array(16).fill(42);
  const second = await derive(password, differentSalt);

  assert.notEqual(first, second);
});
