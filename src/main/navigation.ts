import {
  AUTH_HOSTS,
  YTMUSIC_HOST,
  YOUTUBE_AUTH_PATH_PREFIXES,
} from '../shared/constants';
import type { NavigationDisposition } from '../shared/types';

const REGIONAL_GOOGLE_AUTH_HOST_REGEX =
  /^(accounts|consent)\.google\.[a-z]{2,3}(\.[a-z]{2})?$/i;

export function classifyUrl(rawUrl: string): NavigationDisposition {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return 'blocked';
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return 'blocked';
  }

  const hostname = parsed.hostname.toLowerCase();

  if (hostname === YTMUSIC_HOST) {
    return 'ytmusic';
  }

  if (
    AUTH_HOSTS.has(hostname) ||
    REGIONAL_GOOGLE_AUTH_HOST_REGEX.test(hostname)
  ) {
    return 'auth';
  }

  if (
    hostname === 'www.youtube.com' ||
    hostname === 'youtube.com' ||
    hostname === 'm.youtube.com'
  ) {
    const pathname = parsed.pathname.toLowerCase();
    const isAuthPath = YOUTUBE_AUTH_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
    if (isAuthPath) {
      return 'auth';
    }
  }

  return 'external';
}
