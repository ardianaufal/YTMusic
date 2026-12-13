/**
 * Strip Electron and application-name tokens from Chromium's User-Agent string
 * while preserving the exact embedded Chrome and Safari tokens so Google Sign-In
 * treats the embedded browser session as standard Chrome.
 */
export function buildCleanUserAgent(rawUserAgent: string): string {
  return rawUserAgent
    .replace(/\bElectron\/[^\s]+/gi, '')
    .replace(/\b(?:ytmusic-mac|YouTubeMusic|YouTube\s+Music)\/[^\s]+/gi, '')
    .replace(/(\(KHTML,\s*like\s*Gecko\))\s+[^()]+?(?=\bChrome\/)/i, '$1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
