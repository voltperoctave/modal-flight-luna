// Read the metadata in an EventField Audio .flight file. Audio remains in the
// file and is never copied into the LUNA web view.
(function (root) {
  'use strict';
  const names = Object.freeze([
    'Flight', 'Notes', 'Melodies', 'Chords', 'Constellations', 'Loops',
    'Harmony', 'Red dwarfs', 'Pulsars', 'Meteor storms', 'Asteroids',
    'External MIDI', 'Drift'
  ]);
  const maxFrames = 48000 * 1800;
  const magic = 'EFAFLY01';
  function fail() { throw new Error('Invalid or unsupported .flight file.'); }
  function frameAt(view, offset) {
    const value = view.getBigUint64(offset, true);
    if (value > BigInt(maxFrames)) fail();
    return Number(value);
  }
  async function section(file, start, length) {
    const buffer = await file.slice(start, start + length).arrayBuffer();
    if (buffer.byteLength !== length) fail();
    return new DataView(buffer);
  }
  async function read(file) {
    if (!file || !Number.isSafeInteger(file.size) || file.size < 24 ||
        typeof file.slice !== 'function') fail();
    const header = await section(file, 0, 24);
    for (let i = 0; i < magic.length; i++)
      if (header.getUint8(i) !== magic.charCodeAt(i)) fail();
    const frames = frameAt(header, 8);
    const noteCount = header.getUint32(16, true);
    const poseCount = header.getUint32(20, true);
    if (!frames || noteCount > 2000000 || poseCount > 500000) fail();
    const metadataEnd = 24 + noteCount * 16 + poseCount * 136;
    if (file.size !== metadataEnd + frames * 8) fail();
    const notes = [];
    const poses = [];
    let offset = 24;
    // Bound each read so large recordings do not require a single huge buffer.
    for (let i = 0; i < noteCount;) {
      const count = Math.min(4096, noteCount - i);
      const view = await section(file, offset, count * 16);
      for (let j = 0; j < count; j++) {
        const at = j * 16;
        const frame = frameAt(view, at);
        const source = view.getUint8(at + 8);
        const pitch = view.getUint8(at + 9);
        const velocity = view.getUint8(at + 10);
        const duration = view.getUint32(at + 12, true);
        if (frame >= frames || source >= names.length || pitch > 127 ||
            velocity < 1 || velocity > 127 || !duration || duration > maxFrames ||
            (notes.length && frame < notes[notes.length - 1].frame)) fail();
        notes.push({ frame, source, pitch, velocity, duration });
      }
      i += count;
      offset += count * 16;
    }
    for (let i = 0; i < poseCount;) {
      const count = Math.min(1024, poseCount - i);
      const view = await section(file, offset, count * 136);
      for (let j = 0; j < count; j++) {
        const at = j * 136;
        const frame = frameAt(view, at);
        if (frame > frames || (poses.length && frame < poses[poses.length - 1].frame)) fail();
        const values = new Float32Array(32);
        for (let k = 0; k < 32; k++) {
          const value = view.getFloat32(at + 8 + 4 * k, true);
          if (!Number.isFinite(value) || Math.abs(value) > 1e7) fail();
          values[k] = value;
        }
        poses.push({ frame, values });
      }
      i += count;
      offset += count * 136;
    }
    return { frames, notes, poses };
  }
  function poseAt(poses, frame) {
    if (!poses || !poses.length || !Number.isFinite(frame)) return null;
    let low = 0, high = poses.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (poses[mid].frame <= frame) low = mid + 1;
      else high = mid;
    }
    return low ? poses[low - 1] : null;
  }
  root.FlightData = Object.freeze({ names, read, poseAt });
})(globalThis);
