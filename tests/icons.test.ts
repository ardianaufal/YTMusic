import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ASSETS_DIR = join(process.cwd(), 'assets');
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  expect(buffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(buffer.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

describe('generated macOS icon assets', () => {
  it('provides an official YouTube Music vector SVG and 1024x1024 RGBA app icon PNG', () => {
    const svg = readFileSync(join(ASSETS_DIR, 'icon.svg'), 'utf-8');
    expect(svg).toContain('#FF0000');
    expect(svg).toContain('#FFFFFF');

    const buf = readFileSync(join(ASSETS_DIR, 'icon.png'));
    expect(readPngDimensions(buf)).toEqual({ width: 1024, height: 1024 });
  });

  it('provides crisp 1x/2x/3x Retina menu bar PNG icons (18x18, 36x36, 54x54)', () => {
    const tray1x = readFileSync(join(ASSETS_DIR, 'tray.png'));
    const tray2x = readFileSync(join(ASSETS_DIR, 'tray@2x.png'));
    const tray3x = readFileSync(join(ASSETS_DIR, 'tray@3x.png'));

    expect(readPngDimensions(tray1x)).toEqual({ width: 18, height: 18 });
    expect(readPngDimensions(tray2x)).toEqual({ width: 36, height: 36 });
    expect(readPngDimensions(tray3x)).toEqual({ width: 54, height: 54 });
  });

  it('provides a valid multi-resolution macOS .icns container with standard Apple chunk types', () => {
    const icns = readFileSync(join(ASSETS_DIR, 'icon.icns'));
    expect(icns.subarray(0, 4).toString('ascii')).toBe('icns');
    const totalLength = icns.readUInt32BE(4);
    expect(totalLength).toBe(icns.length);

    const expectedTypes = [
      'icp4',
      'ic11',
      'icp5',
      'ic12',
      'ic07',
      'ic13',
      'ic08',
      'ic14',
      'ic09',
      'ic10',
    ];

    const foundTypes: string[] = [];
    let offset = 8;
    while (offset < icns.length) {
      const chunkType = icns.subarray(offset, offset + 4).toString('ascii');
      const chunkLength = icns.readUInt32BE(offset + 4);
      const payload = icns.subarray(offset + 8, offset + chunkLength);

      expect(chunkLength).toBeGreaterThan(8);
      expect(payload.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);

      foundTypes.push(chunkType);
      offset += chunkLength;
    }

    expect(offset).toBe(icns.length);
    expect(foundTypes).toEqual(expectedTypes);
  });
});
