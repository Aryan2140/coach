import assert from 'node:assert/strict';
import test from 'node:test';
import { detectInstallInstructions } from '../src/lib/pwaInstall.ts';

test('detectInstallInstructions hides popup when running as installed standalone PWA', () => {
  const iosStandalone = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    maxTouchPoints: 5,
    standalone: true,
  });
  assert.equal(iosStandalone.shouldShow, false);
  assert.equal(iosStandalone.isStandalone, true);

  const androidStandalone = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
    displayModeStandalone: true,
  });
  assert.equal(androidStandalone.shouldShow, false);
});

test('detectInstallInstructions returns accurate instructions per iOS browser', () => {
  const iosSafari = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    standalone: false,
  });
  assert.equal(iosSafari.shouldShow, true);
  assert.equal(iosSafari.os, 'ios');
  assert.equal(iosSafari.browser, 'safari');
  assert.equal(iosSafari.browserLabel, 'Safari · iOS');
  assert.match(iosSafari.steps.join(' '), /bottom of Safari/i);

  const iosChrome = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    standalone: false,
  });
  assert.equal(iosChrome.browser, 'chrome');
  assert.equal(iosChrome.browserLabel, 'Chrome · iOS');
  assert.match(iosChrome.steps.join(' '), /top right/i);

  const iosEdge = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/125.0.2535.61 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    standalone: false,
  });
  assert.equal(iosEdge.browser, 'edge');
  assert.equal(iosEdge.browserLabel, 'Edge · iOS');

  const iosFirefox = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/126.0 Mobile/15E148 Safari/605.1.15',
    maxTouchPoints: 5,
    standalone: false,
  });
  assert.equal(iosFirefox.browser, 'firefox');
  assert.equal(iosFirefox.browserLabel, 'Firefox · iOS');
});

test('detectInstallInstructions returns accurate instructions per Android browser', () => {
  const androidChrome = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    displayModeStandalone: false,
  });
  assert.equal(androidChrome.os, 'android');
  assert.equal(androidChrome.browser, 'chrome');
  assert.equal(androidChrome.browserLabel, 'Chrome · Android');

  const samsung = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
    displayModeStandalone: false,
  });
  assert.equal(samsung.browser, 'samsung');
  assert.equal(samsung.browserLabel, 'Samsung Internet · Android');
  assert.match(samsung.steps.join(' '), /Add page to/i);

  const androidFirefox = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Android 14; Mobile; rv:126.0) Gecko/126.0 Firefox/126.0',
    displayModeStandalone: false,
  });
  assert.equal(androidFirefox.browser, 'firefox');
  assert.equal(androidFirefox.browserLabel, 'Firefox · Android');

  const androidEdge = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36 EdgA/125.0.2535.67',
    displayModeStandalone: false,
  });
  assert.equal(androidEdge.browser, 'edge');
  assert.equal(androidEdge.browserLabel, 'Edge · Android');
});

test('detectInstallInstructions detects in-app browsers and desktop browsers', () => {
  const igIos = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 330.0.0.0',
    maxTouchPoints: 5,
    standalone: false,
  });
  assert.equal(igIos.browser, 'in_app');
  assert.match(igIos.steps.join(' '), /Open in Safari/i);

  const desktopSafari = detectInstallInstructions({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    maxTouchPoints: 0,
    displayModeStandalone: false,
  });
  assert.equal(desktopSafari.os, 'desktop');
  assert.equal(desktopSafari.browser, 'safari');
  assert.match(desktopSafari.steps.join(' '), /Add to Dock/i);
});
