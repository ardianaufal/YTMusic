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

describe('generated desktop icon assets', () => {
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

  it('provides a valid multi-resolution Windows .ico container (DIB 16..128, PNG 256)', () => {
    const ico = readFileSync(join(ASSETS_DIR, 'icon.ico'));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(7);

    const expectedSizes = [16, 24, 32, 48, 64, 128, 256];
    const foundSizes: number[] = [];

    for (let i = 0; i < 7; i += 1) {
      const entryOffset = 6 + i * 16;
      const rawWidth = ico.readUInt8(entryOffset);
      const rawHeight = ico.readUInt8(entryOffset + 1);
      const planes = ico.readUInt16LE(entryOffset + 4);
      const bitCount = ico.readUInt16LE(entryOffset + 6);
      const bytesInRes = ico.readUInt32LE(entryOffset + 8);
      const imageOffset = ico.readUInt32LE(entryOffset + 12);

      const width = rawWidth === 0 ? 256 : rawWidth;
      const height = rawHeight === 0 ? 256 : rawHeight;
      expect(width).toBe(height);
      expect(planes).toBe(1);
      expect(bitCount).toBe(32);

      const payload = ico.subarray(imageOffset, imageOffset + bytesInRes);
      expect(payload.length).toBe(bytesInRes);

      if (width < 256) {
        const expectedAndRowBytes = ((width + 31) >> 5) * 4;
        const expectedDibSize =
          40 + width * width * 4 + expectedAndRowBytes * width;
        expect(bytesInRes).toBe(expectedDibSize);
        expect(payload.readUInt32LE(0)).toBe(40);
        expect(payload.readInt32LE(4)).toBe(width);
        expect(payload.readInt32LE(8)).toBe(width * 2);
        expect(payload.readUInt16LE(12)).toBe(1);
        expect(payload.readUInt16LE(14)).toBe(32);
      } else {
        expect(readPngDimensions(payload)).toEqual({ width: 256, height: 256 });
      }

      foundSizes.push(width);
    }

    expect(foundSizes).toEqual(expectedSizes);
  });

  it('provides 32x32 white taskbar thumbar PNG icons for Windows', () => {
    const filenames = [
      'thumbar-prev.png',
      'thumbar-play.png',
      'thumbar-pause.png',
      'thumbar-next.png',
    ];
    for (const filename of filenames) {
      const buf = readFileSync(join(ASSETS_DIR, filename));
      expect(readPngDimensions(buf)).toEqual({ width: 32, height: 32 });
    }
  });
});
