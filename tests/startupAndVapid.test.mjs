import test from 'node:test';
import assert from 'node:assert/strict';
import { generateVAPIDKeys } from 'web-push';
import {
  sanitizeVapidPublicKey,
  urlBase64ToUint8Array,
} from '../src/lib/notifications.ts';
import { runSingleFlightSessionFetch } from '../src/lib/appDataCache.ts';

test('VAPID decoding produces a standalone 65-byte P-256 buffer and rejects malformed off-curve keys', async () => {
  const { publicKey } = generateVAPIDKeys();
  const dirty = `  "${publicKey.slice(0, 20)}\n${publicKey.slice(20)}"  `;
  const cleaned = sanitizeVapidPublicKey(dirty);
  assert.equal(cleaned, publicKey);

  const bytes = urlBase64ToUint8Array(dirty);
  assert.equal(bytes.byteOffset, 0);
  assert.equal(bytes.byteLength, 65);
  assert.equal(bytes.buffer.byteLength, 65);
  assert.equal(bytes[0], 0x04);

  const imported = await crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
  assert.equal(imported.type, 'public');

  const badBytes = urlBase64ToUint8Array(
    'BFswB39xQkCbWBqv0Sj34Fc1Hg0mN4y2BjlrQo7SnDieP77cQuvwzwd0PqBcdMDPcaPLX3ogSQK8C-MqGiJ8oGM'
  );
  assert.equal(badBytes.byteLength, 65);
  assert.equal(badBytes[0], 0x04);
  await assert.rejects(
    crypto.subtle.importKey(
      'raw',
      badBytes,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    ),
    { name: 'DataError' }
  );
});

test('runSingleFlightSessionFetch clears in-flight entry after rejection so retry succeeds', async () => {
  let attempts = 0;
  const userId = 'retry-test-user';

  await assert.rejects(
    runSingleFlightSessionFetch(userId, async () => {
      attempts += 1;
      throw new Error('network down');
    }),
    /network down/
  );

  const recovered = await runSingleFlightSessionFetch(userId, async () => {
    attempts += 1;
    return {
      profile: null,
      preferences: null,
      data: { userId },
      cachedAt: Date.now(),
    };
  });

  assert.equal(attempts, 2);
  assert.equal(recovered?.data.userId, userId);
});
