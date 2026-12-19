import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  sanitizeNextPath,
  validateEmail,
  validatePassword,
} from '../src/lib/auth-helpers.ts';

test('sanitizeNextPath allows safe relative paths and blocks open-redirect vectors', () => {
  assert.equal(sanitizeNextPath('/reset-password'), '/reset-password');
  assert.equal(sanitizeNextPath('/settings?section=account'), '/settings?section=account');
  assert.equal(sanitizeNextPath('/'), '/');

  // Open-redirect / invalid inputs must fall back to '/'
  assert.equal(sanitizeNextPath(null), '/');
  assert.equal(sanitizeNextPath(''), '/');
  assert.equal(sanitizeNextPath('https://evil.example/phish'), '/');
  assert.equal(sanitizeNextPath('http://evil.example'), '/');
  assert.equal(sanitizeNextPath('//evil.example/reset-password'), '/');
  assert.equal(sanitizeNextPath('/\\evil.example'), '/');
  assert.equal(sanitizeNextPath('javascript:alert(1)'), '/');
  assert.equal(sanitizeNextPath('/reset-password\r\nLocation: https://evil.example'), '/');
});

test('validateEmail trims, lowercases, and rejects invalid formats', () => {
  assert.deepEqual(validateEmail('  User@Example.COM '), {
    valid: true,
    normalized: 'user@example.com',
  });
  assert.equal(validateEmail('').valid, false);
  assert.equal(validateEmail('not-an-email').valid, false);
  assert.equal(validateEmail('a@b').valid, false);
  assert.equal(validateEmail(null).valid, false);
});

test('validatePassword enforces minimum 8 characters for password reset', () => {
  assert.equal(validatePassword('short7').valid, false);
  assert.equal(validatePassword('longenough').valid, true);
});

test('PKCE callback, proxy public paths, and reset password flow are wired securely', () => {
  const callbackSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/app/auth/callback/route.ts'),
    'utf8'
  );
  assert.match(callbackSrc, /exchangeCodeForSession\(code\)/);
  assert.match(callbackSrc, /sanitizeNextPath/);
  assert.match(callbackSrc, /\/login\?error=invalid_or_expired_link/);

  const proxySrc = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/supabase/proxy.ts'),
    'utf8'
  );
  assert.match(proxySrc, /'\/auth\/callback'/);
  assert.match(proxySrc, /'\/reset-password'/);

  const resetFormSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/auth/ResetPasswordForm.tsx'),
    'utf8'
  );
  assert.match(resetFormSrc, /updateUser\(\{\s*password\s*,?\s*\}\)/);
  assert.match(resetFormSrc, /signOut\(\{\s*scope:\s*'others'\s*\}\)/);
  assert.match(resetFormSrc, /Safari/i);
});
