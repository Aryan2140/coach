import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('PWA manifest declares valid Home Screen shortcuts with existing icons', () => {
  const manifestPath = path.join(ROOT, 'public', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.ok(Array.isArray(manifest.shortcuts), 'manifest.shortcuts should be an array');
  assert.equal(manifest.shortcuts.length, 3);

  const byName = new Map(manifest.shortcuts.map((s) => [s.name, s]));
  assert.equal(byName.get('Start Workout')?.url, '/workout');
  assert.equal(byName.get('Log Food')?.url, '/nutrition?action=log');
  assert.equal(byName.get('Start Cardio')?.url, '/cardio');

  for (const shortcut of manifest.shortcuts) {
    assert.ok(shortcut.short_name, `${shortcut.name} must have short_name`);
    assert.ok(Array.isArray(shortcut.icons) && shortcut.icons.length > 0);
    for (const icon of shortcut.icons) {
      const cleanSrc = icon.src.split('?')[0].replace(/^\//, '');
      const iconPath = path.join(ROOT, 'public', cleanSrc);
      assert.ok(fs.existsSync(iconPath), `Missing shortcut icon: ${iconPath}`);
    }
  }
});

test('OfflineStatusBanner uses plain language with no em dashes and wires Retry/Dismiss', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'shell', 'OfflineStatusBanner.tsx'),
    'utf8'
  );
  assert.match(src, /couldn't sync/);
  assert.match(src, /waiting to sync/);
  assert.match(src, /Changes save on device/);
  assert.match(src, /retryDeadLetterOps/);
  assert.match(src, /dismissDeadLetterOps/);
  assert.doesNotMatch(src, /\u2014/);
});
