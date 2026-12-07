/**
 * 图集回归：在岗工作的人要有看得见的动作。
 *
 * 姿态逻辑只能证明页面选了 desk 这一行；如果这一行的四帧完全一样，
 * 屏幕上仍然是一张静止图。这里直接解码 PNG，比较工作姿态四帧的像素差异，
 * 防止以后换图集时又把「工位摸鱼比上班还像在动」的问题带回来。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';

const ATLAS = new URL('../src/art/characters-v2.png', import.meta.url);
const FRAME = 40;
const POSES = ['idle', 'typing', 'reading', 'thinking', 'asking', 'handoff', 'walk', 'desk', 'coffee'];
const ROLES = 8;
const VARIANTS = 3;

/** 够用的 PNG 解码：只支持 Pillow 生成的 8 位 RGBA 非隔行图。 */
function decodePng(buffer) {
  assert.equal(buffer.toString('ascii', 1, 4), 'PNG', '图集必须是 PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (pos + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + length;
  }
  assert.deepEqual([bitDepth, colorType, interlace], [8, 6, 0], '图集必须是 8 位 RGBA 非隔行 PNG');

  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const line = raw.subarray(start + 1, start + 1 + stride);
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? out[x - bpp] : 0;
      const up = prev ? prev[x] : 0;
      const upLeft = prev && x >= bpp ? prev[x - bpp] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      } else assert.equal(filter, 0, '未知 PNG 行过滤 ' + filter);
      out[x] = value & 255;
    }
  }
  return { width, height, pixels };
}

test('工作姿态的四帧有明显的动作，不是一张静止图', async () => {
  const { width, height, pixels } = decodePng(await readFile(ATLAS));
  assert.equal(width, FRAME * 4 * ROLES, '图集宽度 = 8 个岗位 × 4 帧');
  assert.equal(height, FRAME * POSES.length * VARIANTS, '图集高度 = 3 套外观 × 9 个姿态');

  const changedPixels = (role, row, a, b) => {
    let changed = 0;
    for (let y = 0; y < FRAME; y++) {
      const line = row * FRAME + y;
      for (let x = 0; x < FRAME; x++) {
        const ia = (line * width + role * FRAME * 4 + a * FRAME + x) * 4;
        const ib = (line * width + role * FRAME * 4 + b * FRAME + x) * 4;
        if (pixels[ia] !== pixels[ib] || pixels[ia + 1] !== pixels[ib + 1] || pixels[ia + 2] !== pixels[ib + 2]) changed++;
      }
    }
    return changed;
  };

  // desk 是「在岗工作」的默认姿态，typing / reading 是动作词的细分。
  for (const pose of ['desk', 'typing', 'reading']) {
    for (let variant = 0; variant < VARIANTS; variant++) {
      const row = variant * POSES.length + POSES.indexOf(pose);
      for (let role = 0; role < ROLES; role++) {
        let changed = 0;
        for (let frame = 1; frame < 4; frame++) changed += changedPixels(role, row, 0, frame);
        assert.ok(changed >= 300,
          `${pose} 姿态（第 ${variant} 套外观，第 ${role} 个岗位）四帧只有 ${changed} 像素变化，屏幕上会看成静止`);
      }
    }
  }
});
