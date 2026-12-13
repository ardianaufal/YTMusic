import { describe, expect, it } from 'vitest';
import { classifyUrl } from '../src/main/navigation';

describe('classifyUrl', () => {
  it('classifies music.youtube.com URLs as ytmusic', () => {
    expect(classifyUrl('https://music.youtube.com')).toBe('ytmusic');
    expect(classifyUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'ytmusic'
    );
    expect(classifyUrl('https://MUSIC.YOUTUBE.COM/library')).toBe('ytmusic');
  });

  it('classifies Google sign-in and consent hosts as auth', () => {
    expect(
      classifyUrl(
        'https://accounts.google.com/v3/signin/identifier?continue=https%3A%2F%2Fmusic.youtube.com'
      )
    ).toBe('auth');
    expect(classifyUrl('https://accounts.youtube.com/accounts/SetSID')).toBe(
      'auth'
    );
    expect(classifyUrl('https://myaccount.google.com/')).toBe('auth');
    expect(classifyUrl('https://consent.youtube.com/m')).toBe('auth');
    expect(classifyUrl('https://consent.google.com/')).toBe('auth');
    expect(classifyUrl('https://gds.google.com/')).toBe('auth');
    expect(classifyUrl('https://signin.google.com/')).toBe('auth');
    expect(classifyUrl('https://ogs.google.com/')).toBe('auth');
    expect(classifyUrl('https://accounts.google.co.id/ServiceLogin')).toBe(
      'auth'
    );
    expect(classifyUrl('https://consent.google.co.uk/')).toBe('auth');
  });

  it('classifies youtube.com auth endpoints as auth and regular videos as external', () => {
    expect(classifyUrl('https://www.youtube.com/signin?app=desktop')).toBe(
      'auth'
    );
    expect(classifyUrl('https://www.youtube.com/logout')).toBe('auth');
    expect(classifyUrl('https://www.youtube.com/channel_switcher')).toBe('auth');
    expect(classifyUrl('https://www.youtube.com/oops')).toBe('auth');
    expect(classifyUrl('https://m.youtube.com/select_site')).toBe('auth');
    expect(classifyUrl('https://www.youtube.com/account')).toBe('auth');
    expect(classifyUrl('https://www.youtube.com/watch?v=abc123')).toBe(
      'external'
    );
    expect(classifyUrl('https://accounts.google.com.evil.example/')).toBe(
      'external'
    );
  });

  it('classifies third-party http/https URLs as external', () => {
    expect(classifyUrl('https://github.com/ardianaufal/YTMusic')).toBe(
      'external'
    );
    expect(classifyUrl('https://support.google.com/youtubemusic')).toBe(
      'external'
    );
  });

  it('blocks non-http/https schemes and malformed URLs', () => {
    expect(classifyUrl('javascript:alert(1)')).toBe('blocked');
    expect(classifyUrl('file:///etc/passwd')).toBe('blocked');
    expect(classifyUrl('data:text/html,<script>alert(1)</script>')).toBe(
      'blocked'
    );
    expect(classifyUrl('not a valid url')).toBe('blocked');
    expect(classifyUrl('')).toBe('blocked');
  });
});
