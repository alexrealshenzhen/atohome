'use strict';

// Store-only ZIP keeps binary files and relative paths intact without a dependency.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DownloadArchive = api;
})(typeof window === 'object' ? window : globalThis, () => {
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function zip(entries) {
    const encoder = new TextEncoder(), chunks = [], directory = [];
    let offset = 0, centralSize = 0;
    for (const [path, value] of entries) {
      if (!path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) throw new Error('Invalid archive path.');
      const name = encoder.encode(path), bytes = typeof value === 'string' ? encoder.encode(value) : value;
      if (!(bytes instanceof Uint8Array)) throw new TypeError('Invalid archive content.');
      const crc = crc32(bytes), header = new Uint8Array(30 + name.length), view = new DataView(header.buffer);
      view.setUint32(0, 0x04034b50, true);view.setUint16(4, 20, true);view.setUint16(6, 0x800, true);view.setUint16(12, 33, true);
      view.setUint32(14, crc, true);view.setUint32(18, bytes.length, true);view.setUint32(22, bytes.length, true);view.setUint16(26, name.length, true);header.set(name, 30);
      chunks.push(header, bytes);
      const central = new Uint8Array(46 + name.length), meta = new DataView(central.buffer);
      meta.setUint32(0, 0x02014b50, true);meta.setUint16(4, 20, true);meta.setUint16(6, 20, true);meta.setUint16(8, 0x800, true);meta.setUint16(14, 33, true);
      meta.setUint32(16, crc, true);meta.setUint32(20, bytes.length, true);meta.setUint32(24, bytes.length, true);meta.setUint16(28, name.length, true);meta.setUint32(42, offset, true);central.set(name, 46);
      directory.push(central);centralSize += central.length;offset += header.length + bytes.length;
    }
    const end = new Uint8Array(22), view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true);view.setUint16(8, entries.length, true);view.setUint16(10, entries.length, true);view.setUint32(12, centralSize, true);view.setUint32(16, offset, true);
    return new Blob([...chunks, ...directory, end], {type: 'application/zip'});
  }
  return {zip};
});
