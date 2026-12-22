import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const rootBuildDir = path.join(repoRoot, 'build');
const userPngPath = path.join(rootBuildDir, 'icon.png');
const sourceSvgPath = path.join(rootBuildDir, 'icon.svg');
const outDir = path.join(desktopDir, 'build');
const outPngPath = path.join(outDir, 'icon.png');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24) return null;
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  if (fs.existsSync(userPngPath)) {
    const dims = readPngDimensions(userPngPath);
    if (dims && dims.width >= 512 && dims.height >= 512) {
      fs.copyFileSync(userPngPath, outPngPath);
      console.log(
        `[icon] Using uploaded build/icon.png (${dims.width}x${dims.height}) -> desktop/build/icon.png`,
      );
      return;
    }
    console.warn(
      `[icon] build/icon.png was smaller than 512x512 or unreadable (${dims ? `${dims.width}x${dims.height}` : 'invalid PNG'}). Generating from build/icon.svg instead.`,
    );
  }

  if (!fs.existsSync(sourceSvgPath)) {
    throw new Error(`Missing icon source file: ${sourceSvgPath}`);
  }

  const { default: sharp } = await import('sharp');
  await sharp(sourceSvgPath, { density: 300 })
    .resize(1024, 1024, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(outPngPath);

  console.log('[icon] Generated desktop/build/icon.png (1024x1024) from build/icon.svg');
}

main().catch((err) => {
  console.error('[icon] Failed:', err.message || err);
  process.exit(1);
});
