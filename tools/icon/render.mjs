// Renders the Android launcher icon PNGs from background.svg and foreground.svg.
// Run from the repository root:
//   npm install --no-save --legacy-peer-deps sharp && node tools/icon/render.mjs
// The themed (single-colour) icon is drawn by hand in res/drawable/ic_launcher_monochrome.xml.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const layer = (name) => readFileSync(new URL(`${name}.svg`, import.meta.url));
const background = layer('background');
const foreground = layer('foreground');

const png = (svg, size) => sharp(svg, { density: 288 }).resize(size, size).png().toBuffer();

// Android 7 and older show a ready-cut icon: crop to the 72dp a launcher shows, then cut the shape.
async function legacy(size, round) {
  const inset = Math.round(size / 24);
  const shape = size - inset * 2;
  const full = Math.round(shape * 1.5);
  const offset = Math.round((full - shape) / 2);
  const flat = await sharp(await png(background, full))
    .composite([{ input: await png(foreground, full) }])
    .png()
    .toBuffer();
  const radius = round ? shape / 2 : shape * 0.22;
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${shape}" height="${shape}"><rect width="${shape}" height="${shape}" rx="${radius}"/></svg>`,
  );
  const cropped = await sharp(flat)
    .extract({ left: offset, top: offset, width: shape, height: shape })
    .png()
    .toBuffer();
  return sharp(cropped)
    .composite([{ input: mask, blend: 'dest-in' }])
    .extend({ top: inset, bottom: inset, left: inset, right: inset, background: '#0000' })
    .png()
    .toBuffer();
}

for (const [name, scale] of Object.entries(DENSITIES)) {
  const write = async (file, data) => sharp(await data).toFile(`${RES}/mipmap-${name}/${file}.png`);
  await write('ic_launcher_background', png(background, 108 * scale));
  await write('ic_launcher_foreground', png(foreground, 108 * scale));
  await write('ic_launcher', legacy(48 * scale, false));
  await write('ic_launcher_round', legacy(48 * scale, true));
}
