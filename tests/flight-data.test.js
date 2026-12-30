import { describe, expect, it } from 'vitest';
import '../flight-data.js';

const { read, poseAt, names } = globalThis.FlightData;
function fixture({ frames = 480, notes = [{ frame: 0, source: 3, pitch: 60, velocity: 100, duration: 240 }],
  poses = [{ frame: 0, value: 12 }, { frame: 200, value: 34 }] } = {}) {
  const bytes = new ArrayBuffer(24 + notes.length * 16 + poses.length * 136 + frames * 8);
  const view = new DataView(bytes);
  for (let i = 0; i < 8; i++) view.setUint8(i, 'EFAFLY01'.charCodeAt(i));
  view.setBigUint64(8, BigInt(frames), true);
  view.setUint32(16, notes.length, true);
  view.setUint32(20, poses.length, true);
  let at = 24;
  for (const n of notes) {
    view.setBigUint64(at, BigInt(n.frame), true);
    view.setUint8(at + 8, n.source);
    view.setUint8(at + 9, n.pitch);
    view.setUint8(at + 10, n.velocity);
    view.setUint32(at + 12, n.duration, true);
    at += 16;
  }
  for (const p of poses) {
    view.setBigUint64(at, BigInt(p.frame), true);
    view.setFloat32(at + 8, p.value, true);
    at += 136;
  }
  return { bytes, metadataEnd: at };
}

describe('Flight data', () => {
  it('reads notes and poses without reading the audio payload', async () => {
    const { bytes, metadataEnd } = fixture();
    const blob = new Blob([bytes]);
    const slices = [];
    const file = { size: blob.size, slice(start, end) {
      slices.push([start, end]);
      return blob.slice(start, end);
    } };
    const data = await read(file);
    expect(data.frames).toBe(480);
    expect(data.notes).toEqual([{ frame: 0, source: 3, pitch: 60, velocity: 100, duration: 240 }]);
    expect(data.poses[1].values).toBeInstanceOf(Float32Array);
    expect(poseAt(data.poses, -1)).toBeNull();
    expect(poseAt(data.poses, 199).values[0]).toBe(12);
    expect(poseAt(data.poses, 200).values[0]).toBe(34);
    expect(poseAt(data.poses, 999).frame).toBe(200);
    expect(slices.every(([, end]) => end <= metadataEnd)).toBe(true);
    expect(names).toHaveLength(13);
  });

  it('rejects invalid headers, lengths, notes, and poses', async () => {
    const badHeader = fixture().bytes;
    new Uint8Array(badHeader)[0] = 0;
    await expect(read(new Blob([badHeader]))).rejects.toThrow('Invalid');
    await expect(read(new Blob([fixture().bytes.slice(0, -1)]))).rejects.toThrow('Invalid');
    for (const changes of [{ source: 13 }, { pitch: 128 }, { velocity: 0 }, { duration: 0 }, { frame: 480 }]) {
      const n = { frame: 0, source: 0, pitch: 60, velocity: 100, duration: 24, ...changes };
      await expect(read(new Blob([fixture({ notes: [n] }).bytes]))).rejects.toThrow('Invalid');
    }
    await expect(read(new Blob([fixture({ poses: [{ frame: 0, value: NaN }] }).bytes]))).rejects.toThrow('Invalid');
    await expect(read(new Blob([fixture({ poses: [{ frame: 200, value: 0 }, { frame: 0, value: 0 }] }).bytes]))).rejects.toThrow('Invalid');
  });
});
