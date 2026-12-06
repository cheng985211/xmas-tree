/**
 * 极简 ZIP 打包（store 模式，不压缩）。
 *
 * 为什么要自己写：整个项目是「纯静态、零依赖」，为了导出一个配置包
 * 引入 JSZip（~100KB）不划算，而且照片已经是 WebP 压缩过的，
 * ZIP 再套一层 deflate 也省不下几个字节。
 *
 * 只实现必须的部分：CRC32 + 本地文件头 + 中央目录 + EOCD，
 * 文件名用 UTF-8（通用的 bit 11 标记），中文文件名在 Win/Mac 都能正常解开。
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** DOS 时间：ZIP 头里固定 4 字节，用当前时间即可 */
function dosDateTime(d = new Date()) {
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() / 2) & 0x1f);
  const date = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { time, date };
}

class ByteWriter {
  constructor(size = 1 << 16) {
    this.buf = new Uint8Array(size);
    this.len = 0;
  }
  ensure(n) {
    if (this.len + n <= this.buf.length) return;
    let cap = this.buf.length;
    while (cap < this.len + n) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }
  u16(v) { this.ensure(2); this.buf[this.len++] = v & 0xff; this.buf[this.len++] = (v >>> 8) & 0xff; }
  u32(v) {
    this.ensure(4);
    this.buf[this.len++] = v & 0xff;
    this.buf[this.len++] = (v >>> 8) & 0xff;
    this.buf[this.len++] = (v >>> 16) & 0xff;
    this.buf[this.len++] = (v >>> 24) & 0xff;
  }
  bytes(arr) { this.ensure(arr.length); this.buf.set(arr, this.len); this.len += arr.length; }
  result() { return this.buf.subarray(0, this.len); }
}

/**
 * @param {{name: string, data: Uint8Array}[]} files
 * @returns {Blob}
 */
export function makeZip(files) {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime();
  const out = new ByteWriter(1 << 20);
  const central = [];

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const data = file.data;
    const crc = crc32(data);
    const offset = out.len;

    out.u32(0x04034b50);       // local file header
    out.u16(20);               // version needed
    out.u16(0x0800);           // flags: UTF-8 文件名
    out.u16(0);                // method: store
    out.u16(time);
    out.u16(date);
    out.u32(crc);
    out.u32(data.length);
    out.u32(data.length);
    out.u16(nameBytes.length);
    out.u16(0);                // extra len
    out.bytes(nameBytes);
    out.bytes(data);

    central.push({ nameBytes, crc, size: data.length, offset });
  }

  const cdStart = out.len;
  for (const f of central) {
    out.u32(0x02014b50);       // central directory header
    out.u16(20);               // version made by
    out.u16(20);               // version needed
    out.u16(0x0800);
    out.u16(0);
    out.u16(time);
    out.u16(date);
    out.u32(f.crc);
    out.u32(f.size);
    out.u32(f.size);
    out.u16(f.nameBytes.length);
    out.u16(0);
    out.u16(0);
    out.u16(0);
    out.u16(0);
    out.u32(0);                // external attrs
    out.u32(f.offset);
    out.bytes(f.nameBytes);
  }
  const cdSize = out.len - cdStart;

  out.u32(0x06054b50);         // EOCD
  out.u16(0);
  out.u16(0);
  out.u16(central.length);
  out.u16(central.length);
  out.u32(cdSize);
  out.u32(cdStart);
  out.u16(0);

  return new Blob([out.result()], { type: 'application/zip' });
}

/** 给个统一入口：文件名 → Blob/Uint8Array 的数组直接打包下载 */
export function downloadZip(files, filename) {
  const blob = makeZip(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return blob;
}
