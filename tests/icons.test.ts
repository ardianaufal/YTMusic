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
  it('provides a 1024x1024 RGBA app icon PNG', () => {
    const buf = readFileSync(join(ASSETS_DIR, 'icon.png'));
    expect(readPngDimensions(buf)).toEqual({ width: 1024, height: 1024 });
  });

  it('provides Retina menu bar template PNG icons (18x18 and 36x36)', () => {
    const tray1x = readFileSync(join(ASSETS_DIR, 'trayTemplate.png'));
    const tray2x = readFileSync(join(ASSETS_DIR, 'trayTemplate@2x.png'));

    expect(readPngDimensions(tray1x)).toEqual({ width: 18, height: 18 });
    expect(readPngDimensions(tray2x)).toEqual({ width: 36, height: 36 });
  });

  it('provides a valid multi-resolution macOS .icns container', () => {
    const icns = readFileSync(join(ASSETS_DIR, 'icon.icns'));
    expect(icns.subarray(0, 4).toString('ascii')).toBe('icns');
    const totalLength = icns.readUInt32BE(4);
    expect(totalLength).toBe(icns.length);

    const expectedTypes = [
      'icp4',
      'icp5',
      'icp6',
      'ic07',
      'ic08',
      'ic09',
      'ic10',
      'ic11',
      'ic12',
      'ic13',
      'ic14',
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
