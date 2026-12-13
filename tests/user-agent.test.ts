import { describe, expect, it } from 'vitest';
import { buildCleanUserAgent } from '../src/main/user-agent';

describe('buildCleanUserAgent', () => {
  it('strips Electron and app tokens while preserving exact Chrome and Safari tokens', () => {
    const raw =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) YouTubeMusic/1.0.0 Chrome/146.0.7680.178 Electron/45.7.0 Safari/537.36';

    expect(buildCleanUserAgent(raw)).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.178 Safari/537.36'
    );
  });

  it('strips hyphenated package name tokens before Chrome', () => {
    const raw =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ytmusic-mac/1.0.0 Chrome/146.0.7680.178 Electron/45.7.0 Safari/537.36';

    expect(buildCleanUserAgent(raw)).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.178 Safari/537.36'
    );
  });

  it('handles multi-word app names in the User-Agent string', () => {
    const raw =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) YouTube Music/1.0.0 Chrome/146.0.7680.178 Electron/45.7.0 Safari/537.36';

    expect(buildCleanUserAgent(raw)).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.178 Safari/537.36'
    );
  });

  it('leaves an already clean Chrome User-Agent untouched', () => {
    const clean =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.7680.178 Safari/537.36';

    expect(buildCleanUserAgent(clean)).toBe(clean);
  });
});
