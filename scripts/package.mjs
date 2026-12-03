// Packs the production build (dist/) into one zip file, ready to upload to any static host,
// storage bucket or games portal:
//
//   npm run package        → release/desi-kanchay-v<version>.zip
//
// The zip holds the contents of dist/ (index.html at the top level), so it can be unpacked
// straight into any folder. Every path in the build is relative, so the folder name does not matter.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

/** For the checksums every zip entry carries. */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const { name, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

let files;
try {
  files = listFiles(dist);
} catch {
  console.error('No dist/ folder. Run "npm run build" first (or use "npm run package", which builds).');
  process.exit(1);
}
if (!files.some((f) => relative(dist, f) === 'index.html')) {
  console.error('dist/ has no index.html. Run "npm run build" first.');
  process.exit(1);
}

const entries = files.map((file) => ({
  name: relative(dist, file).split(sep).join('/'),
  data: readFileSync(file),
  modified: statSync(file).mtime,
}));
const zip = makeZip(entries);
const outDir = join(root, 'release');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, `${name}-v${version}.zip`);
writeFileSync(out, zip);

const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
const raw = entries.reduce((sum, e) => sum + e.data.length, 0);
console.log(`${relative(root, out)}: ${entries.length} files, ${kb(raw)} → ${kb(zip.length)}`);

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? listFiles(join(dir, d.name)) : [join(dir, d.name)],
  );
}

/** A standard zip (deflate), readable by Windows, macOS, Linux, S3 consoles and hosting tools. */
function makeZip(items) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name: path, data, modified } of items) {
    const nameBytes = Buffer.from(path, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const crc = crc32(data);
    const [time, date] = dosTime(modified);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  }
  const centralSize = centrals.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(items.length, 8);
  end.writeUInt16LE(items.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return [time, date];
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
