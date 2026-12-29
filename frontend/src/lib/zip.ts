const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc32 = (bytes: Uint8Array) => ~bytes.reduce((c, b) => CRC[(c ^ b) & 0xff]! ^ (c >>> 8), ~0) >>> 0;

const UTF8_NAMES = 0x0800;
const DATE_1980 = 0x21; // the format's first day: the file is the same each time

/** A zip of small text files, stored without compression. */
export function zip(files: Record<string, string>): Blob {
  const utf8 = new TextEncoder();
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const [path, text] of Object.entries(files)) {
    const name = utf8.encode(path);
    const data = utf8.encode(text);
    // The fields both headers share, from "version needed" to "extra length".
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(2, UTF8_NAMES, true);
    common.setUint16(8, DATE_1980, true);
    common.setUint32(10, crc32(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, name.length, true);

    const rest = new DataView(new ArrayBuffer(14));
    rest.setUint32(10, offset, true);
    body.push('PK\x03\x04', common.buffer, name, data);
    directory.push('PK\x01\x02', new Uint8Array([20, 0]), common.buffer, rest.buffer, name);
    offset += 30 + name.length + data.length;
    directorySize += 46 + name.length;
  }

  const count = Object.keys(files).length;
  const end = new DataView(new ArrayBuffer(18));
  end.setUint16(4, count, true);
  end.setUint16(6, count, true);
  end.setUint32(8, directorySize, true);
  end.setUint32(12, offset, true);
  return new Blob([...body, ...directory, 'PK\x05\x06', end.buffer], { type: 'application/zip' });
}
