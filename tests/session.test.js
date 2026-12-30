import {describe, expect, it, vi} from 'vitest';
import {Luna} from '@uaudio/luna-builder-sdk';
globalThis.Luna=Luna;
await import('../logic.js');
const L=globalThis.AddOnLogic;
const notes=[{source:0,frame:0,duration:12000,pitch:60,velocity:90},
             {source:2,frame:24000,duration:12000,pitch:67,velocity:100}];
function fixture() {
  const tracks=['Keys','Bass'].map(id=>({id,name:{value:id},trackType:{value:'instrument'}}));
  const lanes=tracks.map(t=>({clips:{items:[],load:async()=>{}},createNotes:vi.fn(async batch=>({
    clip:{id:t.id+' clip',start:{value:0}},notes:batch
  }))}));
  const session={visibleTracks:tracks,tracks:{items:tracks},readOnly:{value:false},
    transport:{tick:0,seconds:0,playing:{value:true}},
    musical:{timeline:{seconds:t=>t/48000,tickAtSeconds:s=>s*48000,tempoAt:()=>120},
      chords:{sorted:[{location:{value:0},name:{value:'Am'},parsed:{root:'A',type:'m',bass:null}},
      {location:{value:96000},name:{value:'F'},parsed:{root:'F',type:'',bass:null}}]}},
    playlistFor:t=>lanes[tracks.indexOf(t)]};
  return {session,lanes};
}
describe('LUNA session routing',()=>{
  it('reads transport and chord positions',()=>{
    const {session}=fixture();
    expect(L.transport(session)).toEqual({playing:true,tick:0,seconds:0,bpm:120});
    const chords=L.chords(session);
    expect(L.chordAt(chords,96000).name).toBe('F');
    expect(L.chordAt(chords,95999).parsed.root).toBe('A');
  });
  it('preflights every destination before any write',async()=>{
    const {session,lanes}=fixture();
    lanes[1].clips.items.push({start:{value:0},stop:{value:48000}});
    await expect(L.commitMulti(session,{0:'Keys',2:'Bass'},notes,0)).rejects.toThrow('overlaps');
    expect(lanes[0].createNotes).not.toHaveBeenCalled();
  });
  it('groups sources, writes once per track, verifies note readback',async()=>{
    const {session,lanes}=fixture();
    expect(await L.plan(session,{0:'Keys',2:'Bass'},notes,0)).toHaveLength(2);
    const done=await L.commitMulti(session,{0:'Keys',2:'Bass'},notes,0);
    expect(done.map(d=>d.count)).toEqual([1,1]);
    expect(lanes[0].createNotes).toHaveBeenCalledTimes(1);
    expect(lanes[1].createNotes).toHaveBeenCalledTimes(1);
  });
  it('reports partial completion and uncertain writes',async()=>{
    const {session,lanes}=fixture();
    lanes[1].createNotes.mockResolvedValue({clip:{start:{value:0}},notes:[{pitch:20}]});
    const err=await L.commitMulti(session,{0:'Keys',2:'Bass'},notes,0).catch(e=>e);
    expect(err.completed).toHaveLength(1);
    expect(err.mayHaveWritten).toBe(true);
  });
  it('refuses unknown routes and read-only sessions',async()=>{
    const {session}=fixture();
    await expect(L.plan(session,{0:'Keys'},notes,0)).rejects.toThrow('every source');
    session.readOnly.value=true;
    await expect(L.commitMulti(session,{'*':'Keys'},notes,0)).rejects.toThrow('read-only');
  });
});

it('uses LUNA chord spellings, including flat keys and slash bass',()=>{
  expect(L.tones(Luna.parseChord('Ebm7'))).toEqual([3,6,10,1]);
  expect(L.tones(Luna.parseChord('C/D'))).toEqual([0,4,7,2]);
  expect(L.tones(null)).toBeNull();
});
it('maps flight headings to bounded, absolute automation points',()=>{
  const poses=[0,1].map(i=>({frame:i*48000,values:[0,0,0,0,0,0,0,i*Math.SQRT1_2,0,Math.SQRT1_2]}));
  const s={musical:{timeline:{seconds:t=>t/100,tickAtSeconds:v=>100*v}}};
  expect(L.motion(s,poses,1000,false)).toEqual([{tick:1000,value:0},{tick:1100,value:-.9}]);
  expect(L.motion(s,poses,1000,true)[1].value).toBeCloseTo(.05);
});
