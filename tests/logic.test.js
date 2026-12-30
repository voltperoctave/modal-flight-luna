import { describe, expect, it, vi } from 'vitest';
import { Luna } from '@uaudio/luna-builder-sdk';
globalThis.Luna = Luna;
await import('../logic.js');
const logic = globalThis.AddOnLogic;

function fixture() {
  const tickPerSecond = 192e9;
  const lane = { clips: { load: async () => {}, items: [] }, createNotes: vi.fn(async n => ({ notes: n })) };
  const track = { id: 'Keys', name: { value: 'Keys' }, trackType: { value: 'instrument' } };
  const audio = { id: 'Audio', name: { value: 'Audio' }, trackType: { value: 'audio' } };
  const session = { visibleTracks: [track,audio], tracks: { items: [track,audio] },
    readOnly: { value: false }, transport: { tick: tickPerSecond },
    musical: { timeline: { seconds: t => t/tickPerSecond, tickAtSeconds: s => s*tickPerSecond, tempoAt: () => 120 } },
    playlistFor: () => lane };
  return { session, lane, tickPerSecond };
}
describe('Flight recording logic', () => {
  it('lists playable tracks from the SDK mock', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('abc', { name: 'Demo', tracks: ['Keys'] });
    engine.addTrack('abc','Piano',{name:'Piano',trackType:'instrument'});
    await engine.settled();
    const luna = await Luna.connect({ port_: engine.port() });
    const session = await luna.session();
    expect(logic.tracks(session)).toEqual([{id:'Piano',name:'Piano'}]);
    const result=await logic.commit(session,'Piano',[{frame:24000,duration:12000,pitch:60,velocity:90}],0);
    await engine.settled();
    expect(result.notes.length).toBe(1);
    expect(result.notes[0].pitch).toBe(60);
    expect(logic.tracks(session).every(t => typeof t.id === 'string')).toBe(true);
  });
  it('writes absolute ticks and preserves duration in one batch', async () => {
    const { session, lane, tickPerSecond: s } = fixture();
    expect(logic.startTick(session)).toBe(s);
    expect(logic.bpm(session)).toBe(120);
    const result = await logic.commit(session, 'Keys', [{ frame: 24000, duration: 12000, pitch: 60, velocity: 90 }], s);
    expect(result.notes).toEqual([{ pitch: 60, velocity: 90, startTick: 1.5*s, stopTick: 1.75*s }]);
    expect(lane.createNotes).toHaveBeenCalledTimes(1);
  });
  it('rejects overlap and invalid input before writing', async () => {
    const { session, lane, tickPerSecond: s } = fixture();
    lane.clips.items.push({ start: { value: s }, stop: { value: s*2 } });
    const notes = [{ frame: 0, duration: 48000, pitch: 60, velocity: 90 }];
    await expect(logic.commit(session, 'Keys', notes, s)).rejects.toThrow('overlaps');
    await expect(logic.commit(session, 'Keys', [{ ...notes[0], pitch: 200 }], s)).rejects.toThrow('Invalid');
    expect(lane.createNotes).not.toHaveBeenCalled();
  });
});
