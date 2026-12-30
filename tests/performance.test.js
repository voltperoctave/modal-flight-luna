import {describe,it,expect} from 'vitest';
import '../scales.js';
import '../pilot.js';
import '../performance.js';

function setup() {
  const notes=[],hits=[];
  const pilot=new globalThis.Pilot();
  const perf=new globalThis.FlightPerformance(pilot,n=>notes.push(n));
  perf.onHit=t=>hits.push(t.id);
  pilot.auto=false;
  return {pilot,perf,notes,hits};
}
function advance(p,seconds,beat) {
  for(let t=0;t<seconds-1e-8;t+=1/60) p.step(Math.min(1/60,seconds-t),{},beat===undefined?undefined:beat+t*p.pilot.bpm/60);
}
describe('LUNA flight performance',()=>{
  it('cycles up to sixteen independent loops and removes them without leaving scheduled notes',()=>{
    const {pilot,perf,notes}=setup();
    const targets=pilot.targets.filter(t=>t.kind===1);
    for(const t of targets.slice(0,16)) expect(perf.toggleLoop(t)).toBe(true);
    expect(perf.loops).toHaveLength(16);
    expect(perf.toggleLoop(targets[16])).toBe(false);
    expect(perf.removeLoop(targets[0].id)).toBe(true);
    expect(perf.loops).toHaveLength(15);
    perf.clearLoops();
    const count=notes.length;
    advance(perf,10);
    expect(notes).toHaveLength(count);
  });
  it('follows chord pitch classes and respects separate grids',()=>{
    const {pilot,perf,notes}=setup();
    perf.setChord([0,4,7]);
    perf.setLoopGrid('note',1);perf.setLoopGrid('chord',16);
    const note=pilot.targets.find(t=>t.kind===0), chord=pilot.targets.find(t=>t.kind===2);
    perf.toggleLoop(note);perf.toggleLoop(chord);
    expect(perf.loops.map(l=>l.period)).toEqual([1,16]);
    advance(perf,4);
    expect(notes.length).toBeGreaterThan(5);
    expect(notes.every(n=>[0,4,7].includes(n.pitch%12))).toBe(true);
    expect(perf.setLoopGrid('chord',0)).toBe(false);
  });
  it('quantizes repeated notes to the host beat and recues after a locate',()=>{
    const {pilot,perf,notes}=setup();
    perf.step(.01,{},.6);
    perf.setLoopGrid('note',4);
    perf.toggleLoop(pilot.targets.find(t=>t.kind===0));
    expect(perf.loops[0].next).toBe(4);
    perf.step(.01,{},32);
    expect(perf.loops[0].next).toBe(36);
    expect(notes.length).toBe(1);
  });
  it('generates bounded autonomous music, with no additional flight-triggered notes',()=>{
    const {pilot,perf,notes,hits}=setup();
    perf.setMode('observatory');perf.setDensity(0);
    advance(perf,15);
    expect(notes).toHaveLength(0);
    perf.setDensity(1);perf.setInfluence(1);
    advance(perf,60);
    expect(notes.length).toBeGreaterThan(1);
    expect(notes.length).toBeLessThan(70);
    expect(hits.length).toBeGreaterThan(1);
    expect(pilot.targets.some(t=>t.kind===4)).toBe(true);
  });
  it('plays distinct node sequences and preserves object IDs across a portal',()=>{
    const {pilot,perf}=setup();
    const stars=pilot.targets.filter(t=>t.kind===5 && Math.floor(t.degree/10)===0);
    expect(perf._pattern(stars[0]).map(n=>n.degree)).not.toEqual(perf._pattern(stars[1]).map(n=>n.degree));
    const ids=pilot.targets.map(t=>t.id);
    perf.toggleLoop(stars[0]);expect(perf.portal()).toBe(1);
    expect(perf.loops).toHaveLength(0);
    expect(pilot.targets.map(t=>t.id)).toEqual(ids);
    expect(pilot.p).toEqual([0,0,44]);
  });
  it('repeats red dwarfs, pulsars and asteroids',()=>{
    const {pilot,perf,notes}=setup();
    for(const kind of [10,11,13]) perf.toggleLoop(pilot.targets.find(t=>t.kind===kind));
    advance(perf,20);
    expect(new Set(notes.map(n=>n.source))).toEqual(new Set([7,8,10]));
  });
});
