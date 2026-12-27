export type InstallOs = 'ios' | 'android' | 'desktop';

export type InstallBrowser =
  | 'safari'
  | 'chrome'
  | 'edge'
  | 'firefox'
  | 'samsung'
  | 'opera'
  | 'in_app'
  | 'other';

export interface InstallInstructions {
  os: InstallOs;
  browser: InstallBrowser;
  isStandalone: boolean;
  shouldShow: boolean;
  heading: string;
  subtitle: string;
  browserLabel: string;
  steps: string[];
  note?: string;
}

export interface InstallEnvInput {
  userAgent?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  displayModeStandalone?: boolean;
}

const IN_APP_BROWSER_RE =
  /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\/|Snapchat|LinkedInApp|MicroMessenger/i;

export function detectInstallInstructions(env?: InstallEnvInput): InstallInstructions {
  const ua = env?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const maxTouchPoints =
    env?.maxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  const isStandalone =
    env?.standalone !== undefined || env?.displayModeStandalone !== undefined
      ? Boolean(env.standalone || env.displayModeStandalone)
      : typeof window !== 'undefined' &&
        ((typeof navigator !== 'undefined' &&
          Boolean((navigator as Navigator & { standalone?: boolean }).standalone)) ||
          (typeof window.matchMedia === 'function' &&
            (window.matchMedia('(display-mode: standalone)').matches ||
              window.matchMedia('(display-mode: fullscreen)').matches ||
              window.matchMedia('(display-mode: minimal-ui)').matches)));

  const isIos =
    /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const os: InstallOs = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let browser: InstallBrowser = 'other';
  if (IN_APP_BROWSER_RE.test(ua)) {
    browser = 'in_app';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'samsung';
  } else if (/EdgiOS|EdgA|Edg\//i.test(ua)) {
    browser = 'edge';
  } else if (/OPiOS|OPR\/|Opera/i.test(ua)) {
    browser = 'opera';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = 'firefox';
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = 'chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'safari';
  }

  const base = {
    os,
    browser,
    isStandalone,
    shouldShow: !isStandalone,
  };

  if (browser === 'in_app') {
    const targetBrowser = os === 'ios' ? 'Safari' : 'Chrome';
    return {
      ...base,
      heading: 'Open in your browser',
      subtitle: `In-app browsers can't install web apps or send push alerts.`,
      browserLabel: os === 'ios' ? 'In-App Browser · iOS' : 'In-App Browser · Android',
      steps: [
        'Tap the menu (⋯) or Share icon in this app.',
        `Choose "Open in ${targetBrowser}".`,
        `From ${targetBrowser}, add COACH to your Home Screen.`,
      ],
    };
  }

  if (os === 'ios') {
    if (browser === 'chrome') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Get fullscreen speed and push notifications.',
        browserLabel: 'Chrome · iOS',
        steps: [
          'Tap the Share icon (square with ↑) at the top right of the address bar.',
          'Scroll down and tap "Add to Home Screen".',
          'Tap "Add", then open COACH from your Home Screen.',
        ],
      };
    }
    if (browser === 'edge') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Get fullscreen speed and push notifications.',
        browserLabel: 'Edge · iOS',
        steps: [
          'Tap the menu button (⋯) at the bottom right.',
          'Tap "Share", then choose "Add to Home Screen".',
          'Tap "Add", then open COACH from your Home Screen.',
        ],
      };
    }
    if (browser === 'firefox') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Get fullscreen speed and push notifications.',
        browserLabel: 'Firefox · iOS',
        steps: [
          'Tap the menu button (☰) at the bottom right.',
          'Tap "Share", then choose "Add to Home Screen".',
          'Tap "Add", then open COACH from your Home Screen.',
        ],
      };
    }
    if (browser === 'opera') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Get fullscreen speed and push notifications.',
        browserLabel: 'Opera · iOS',
        steps: [
          'Tap the menu button (⋯) at the bottom bar.',
          'Tap "Share", then choose "Add to Home Screen".',
          'Tap "Add", then open COACH from your Home Screen.',
        ],
      };
    }
    return {
      ...base,
      heading: 'Add COACH to Home Screen',
      subtitle: 'Get fullscreen speed and push notifications.',
      browserLabel: 'Safari · iOS',
      steps: [
        'Tap the Share button (square with ↑) at the bottom of Safari.',
        'Scroll down and tap "Add to Home Screen".',
        'Tap "Add", then launch COACH from your Home Screen.',
      ],
      note: 'iOS requires the Home Screen app for Web Push notifications.',
    };
  }

  if (os === 'android') {
    if (browser === 'samsung') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Install for fullscreen access and push alerts.',
        browserLabel: 'Samsung Internet · Android',
        steps: [
          'Tap the menu button (☰) at the bottom right.',
          'Tap "Add page to", then select "Home screen".',
          'Tap "Add" to confirm.',
        ],
      };
    }
    if (browser === 'edge') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Install for fullscreen access and push alerts.',
        browserLabel: 'Edge · Android',
        steps: [
          'Tap the menu button (⋯) at the bottom bar.',
          'Tap "Add to phone" (or "Install app").',
          'Tap "Install" or "Add" to confirm.',
        ],
      };
    }
    if (browser === 'firefox') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Install for fullscreen access and push alerts.',
        browserLabel: 'Firefox · Android',
        steps: [
          'Tap the menu button (⋮) next to the address bar.',
          'Tap "Install" (or "Add to Home screen").',
          'Tap "Add" to place COACH on your Home Screen.',
        ],
      };
    }
    if (browser === 'opera') {
      return {
        ...base,
        heading: 'Add COACH to Home Screen',
        subtitle: 'Install for fullscreen access and push alerts.',
        browserLabel: 'Opera · Android',
        steps: [
          'Tap the menu button (⋮) in the top right.',
          'Tap "Home screen" (or "Install app").',
          'Tap "Add" to confirm.',
        ],
      };
    }
    return {
      ...base,
      heading: 'Install COACH App',
      subtitle: 'Get fullscreen speed and push notifications.',
      browserLabel: browser === 'chrome' ? 'Chrome · Android' : 'Android Browser',
      steps: [
        'Tap the menu button (⋮) in the top right corner.',
        'Tap "Install app" (or "Add to Home screen").',
        'Tap "Install" to add COACH to your Home Screen.',
      ],
    };
  }

  // Desktop
  if (browser === 'safari') {
    return {
      ...base,
      heading: 'Add COACH to Dock',
      subtitle: 'Run COACH like a native app with faster access.',
      browserLabel: 'Safari · macOS',
      steps: [
        'Click "File" in the macOS menu bar.',
        'Choose "Add to Dock…".',
        'Click "Add" to launch COACH as an app.',
      ],
    };
  }
  if (browser === 'chrome' || browser === 'edge' || browser === 'opera') {
    const label =
      browser === 'edge'
        ? 'Edge · Desktop'
        : browser === 'opera'
          ? 'Opera · Desktop'
          : 'Chrome · Desktop';
    return {
      ...base,
      heading: 'Install COACH',
      subtitle: 'Open in its own window for the best experience.',
      browserLabel: label,
      steps: [
        'Click the Install icon at the right side of the address bar.',
        'Or open the browser menu (⋮ / ⋯) and select "Install COACH".',
        'Click "Install" to confirm.',
      ],
    };
  }
  if (browser === 'firefox') {
    return {
      ...base,
      heading: 'Install COACH for Best Experience',
      subtitle: 'Firefox desktop does not support web app install directly.',
      browserLabel: 'Firefox · Desktop',
      steps: [
        'Open COACH in Chrome, Edge, or Safari (macOS) to install as an app.',
        'Or bookmark this tab for quick access.',
      ],
    };
  }

  return {
    ...base,
    heading: 'Add COACH to Home Screen',
    subtitle: 'Install for fullscreen access and push notifications.',
    browserLabel: 'Web Browser',
    steps: [
      'Open your browser menu.',
      'Select "Install app" or "Add to Home Screen".',
      'Launch COACH from your Home Screen or Dock.',
    ],
  };
}

export const INSTALL_PROMPT_EVENT = 'coach:show-install-prompt';

export function requestInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(INSTALL_PROMPT_EVENT));
}
