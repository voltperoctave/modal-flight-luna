// Musical performance and spatial composition for the LUNA edition.
// All musical times are in quarter-note beats. The pilot owns the camera.
(function (root) {
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const sources=[1,2,3,6,0,4,6,6,6,6,7,8,9,10];
  const kinds={note:0,melody:1,chord:2,constellation:5,dwarf:10,pulsar:11,asteroid:13};
  const pattern=[0,1,2,1,0,-1,2,0];
  const gcdGrid={0:4,1:4,2:16,5:4,10:4,11:2,13:4};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  class FlightPerformance {
    constructor(pilot,onNote) {
      this.pilot=pilot;
      this.onNote=onNote || pilot.onNote || (()=>{});
      this.onHit=()=>{};
      this.onMorph=()=>{}; this.onPortal=()=>{};
      this.material=null; this.dwarfOctaves=2; this.pulsarOctave=0; this.pulseTiming=3;
      this.mode='free'; this.density=.35; this.influence=.45;
      this.chord=null; this.followChord=true; this.rate=1;
      this.grids={...gcdGrid}; this.loops=[]; this.pending=[];
      this.beat=0; this.hostBeat=null; this.nextAuto=0; this.nextVisit=2;
      this.nextEncounter=0; this.serial=0; this.universe=0; this.visitors=[];
      this.near=new Set(); this.pairs=new Set(); this.nextPortal=3600;
      this.seed=0x5a17c0de; this.elapsed=0;
      // A stable target ID survives movement and a universe transition.
      this.port=ensurePortal(pilot);
      this.home=pilot.targets.map(t=>[t.x,t.y,t.z]);
      this._activate=pilot._activate;
      pilot._activate=t=>this.activate(t);
      pilot.onNote=n=>this.onNote({...n,targetId:-1});
    }
    random() {
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    setMode(mode) {
      if(mode!=='free' && mode!=='observatory') return false;
      if(mode===this.mode) return true;
      this.mode=mode; this.clearLoops(); this.pending=[]; this.near.clear(); this.pairs.clear();
      this.visitors=[]; this.nextVisit=this.beat+2; this.nextEncounter=this.beat;
      this.pilot.queue=[]; return true;
    }
    setDensity(n) {if(Number.isFinite(n)) this.density=clamp(n,0,1)}
    setInfluence(n) {if(Number.isFinite(n)) this.influence=clamp(n,0,1)}
    setRate(n) {if(Number.isFinite(n)) this.rate=clamp(n,.125,4)}
    setDwarfOctaves(n) {if(Number.isFinite(n)) this.dwarfOctaves=clamp(Math.round(n),1,3)}
    setPulsarOctave(n) {if(Number.isFinite(n)) this.pulsarOctave=clamp(Math.round(n),-2,2)}
    setPulseTiming(n) {
      if(!Number.isFinite(n)) return;
      this.pulseTiming=clamp(Math.round(n),0,6);
      this.grids[11]=[.25,.5,1,2,4,8,16][this.pulseTiming];
    }
    setChord(notes) {
      this.chord=Array.isArray(notes) ? [...new Set(notes.filter(Number.isFinite).map(n=>((Math.round(n)%12)+12)%12))] : null;
      if(!this.chord?.length) this.chord=null;
    }
    setLoopGrid(kind,beats) {
      const k=typeof kind==='string' ? kinds[kind] : kind;
      if(!(k in this.grids) || !Number.isFinite(beats) || beats<.25 || beats>64) return false;
      this.grids[k]=beats;
      return true;
    }
    clearLoops() {
      const ids=new Set(this.loops.map(l=>l.id));
      this.pending=this.pending.filter(n=>!n.loop || !ids.has(n.targetId));
      this.loops=[];
    }
    reset() {
      this.clearLoops(); this.pending=[]; this.near.clear(); this.pairs.clear();
      this.visitors=[]; this.beat=0;this.hostBeat=null;this.elapsed=0;this.nextAuto=0;
      this.nextVisit=2;this.nextEncounter=0;this.nextPortal=3600;
      this.pilot.queue=[];this.pilot.reset();
    }
    pitch(degree,raw=false) {
      let p=this.pilot._pitch(degree);
      if(!raw && this.followChord && this.chord?.length) {
        let best=p, gap=Infinity;
        for(let q=Math.max(12,p-6);q<=Math.min(108,p+6);q++) if(this.chord.includes(q%12) && Math.abs(q-p)<gap) {best=q;gap=Math.abs(q-p)}
        p=best;
      }
      return p;
    }
    schedule(degree,source,delay=0,velocity=80,duration=1,targetId=-1,loop=false) {
      this.pending.push({beat:this.beat+Math.max(0,delay),degree,source,velocity,duration,targetId,loop,serial:this.serial++});
    }
    _drain() {
      this.pending.sort((a,b)=>a.beat-b.beat || a.serial-b.serial);
      while(this.pending.length && this.pending[0].beat<=this.beat+1e-8) {
        const n=this.pending.shift();
        if(n.node!=null) this.onNode?.(n.node,n.targetId);
        let pitch=this.pitch(n.degree,n.raw);
        if(n.source===8) pitch=clamp(pitch+12*this.pulsarOctave,12,108);
        this.pilot.lastPitch=pitch; this.pilot.flash=1;
        const bpm=clamp(Number(this.pilot.bpm)||80,40,240);
        this.onNote({pitch,source:n.source,velocity:clamp(Math.round(n.velocity),1,127),
          duration:Math.max(1,Math.round(n.duration*60/bpm*48000)),frame:Math.round(this.pilot.frame),targetId:n.targetId});
      }
    }
    _nodes(t) {
      if(t.kind===5) return this.pilot.targets.filter(n=>n.kind===5 && Math.floor(n.degree/10)===Math.floor(t.degree/10)).sort((a,b)=>a.degree-b.degree);
      if(t.kind===13) {
        const belt=this.pilot.targets.filter(n=>n.kind===13).sort((a,b)=>a.id-b.id);
        const at=belt.findIndex(n=>n.id===t.id), group=Math.floor(at/12)*12;
        return belt.slice(group,group+12);
      }
      return [];
    }
    _pattern(t) {
      const d=t.degree;
      if(t.kind===1) return pattern.map((n,i)=>({degree:d+n,offset:i*.5}));
      if(t.kind===2) return [0,2,4,6].map((n,i)=>({degree:d+n,offset:i*.07}));
      if(t.kind===5 || t.kind===13) {
        const nodes=this._nodes(t), start=Math.max(0,nodes.findIndex(n=>n.id===t.id));
        const count=t.kind===5?Math.min(5,nodes.length):Math.min(8,nodes.length);
        // The selected node chooses the downbeat and direction around the belt.
        return Array.from({length:count},(_,i)=>{
          const node=nodes[(start+(start%2?-i:i)+nodes.length)%nodes.length];
          return {node:node.id,degree:node.degree,offset:i*.5};
        });
      }
      return [{degree:t.kind===10?-(this.dwarfOctaves||2)*((root.flightScales?.[this.pilot.scale]?.notes.length)||5):t.kind===11?d:d,offset:0}];
    }
    _play(t,pattern=this._pattern(t),gain=1,loop=false) {
      const src=sources[t.kind] ?? 1;
      for(let i=0;i<pattern.length;i++) {
        const p=pattern[i], v=t.kind===11?100:t.kind===10?76:t.kind===12?65-i*4:88-i%3*4;
        this.schedule(p.degree,src,p.offset,Math.round(v*gain),t.kind===10?5:t.kind===2?3:t.kind===11?.45:.85,t.id,loop);
        this.pending.at(-1).node=p.node;
      }
    }
    activate(t) {
      if(!t) return;
      this.pilot.lastKind=t.kind;
      this.onHit(t);
      if(t.kind===4) {this.portal();return}
      if(t.kind===3) {
        this.material=t.id;
        this.onMorph(t);
        this._play(t);
        return;
      }
      if(t.kind===8) {this.pilot.scale=clamp(t.degree,0,(root.flightScales?.length||1)-1);return}
      if(t.kind===9) {
        this.pilot.root=clamp(this.pilot.root+((t.degree-this.pilot.root%12+18)%12-6),24,84);
        return;
      }
      if(t.kind===6 || t.kind===7) return; // Fields shape nearby events without adding notes.
      if(t.kind===11) {
        const b=this.grids[11];
        for(let i=0;i<4;i++) this.schedule(t.degree,8,i*b,100*Math.pow(.7,i),.45,t.id);
      } else if(t.kind===12) {
        for(let i=0;i<8;i++) this.schedule((i*3+t.degree)%8+5,9,i*.25,65-i*4,.6,t.id);
      } else this._play(t);
    }
    fire(x=0,y=0,options={}) {
      // Pilot performs the same nearest-target ray cast used for normal shots.
      // Route the activation through the selected loop operation.
      const old=this.pilot._activate;
      this.pilot._activate=t=>{
        if(options.loop) this.toggleLoop(t);
        else if(this.loops.some(l=>l.id===t.id)) {
          this.removeLoop(t.id); this.onHit(t);
        } else this.activate(t);
      };
      let t;
      try {t=this.pilot.fire(x,y)} finally {this.pilot._activate=old}
      this._drain(); return t;
    }
    toggleLoop(t) {
      if(!t || !(t.kind in this.grids)) return false;
      if(this.removeLoop(t.id)) {this.onHit(t);return true}
      if(this.loops.length>=16) return false;
      const pattern=this._pattern(t);
      if(!pattern.length) return false;
      const grid=this.grids[t.kind];
      const length=pattern.at(-1).offset+.5;
      const period=Math.ceil(length/grid)*grid;
      const next=Math.ceil((this.beat+length-1e-8)/grid)*grid;
      this.loops.push({id:t.id,kind:t.kind,pattern,next,anchor:next-period,period});
      this._play(t,pattern,1,true); this.onHit(t);
      return true;
    }
    removeLoop(id) {
      const i=this.loops.findIndex(l=>l.id===id);
      if(i<0) return false;
      this.loops.splice(i,1);
      this.pending=this.pending.filter(n=>!n.loop || n.targetId!==id);
      return true;
    }
    portal() {
      this.universe++;
      const scales=root.flightScales || [];
      if(scales.length>1) this.pilot.scale=(this.pilot.scale+1+Math.floor(this.random()*(scales.length-1)))%scales.length;
      this.pilot.root=clamp(this.pilot.root+[-5,2,7,-3][(this.universe-1)%4],24,84);
      this.material=null;
      const angle=this.universe*2.399963, c=Math.cos(angle),s=Math.sin(angle);
      // Rotate the original map as a whole so constellations and belts stay connected.
      this.home=this.home.map(([x,y,z])=>[x*c-z*s,y,x*s+z*c]);
      this.pilot.p=[0,0,44];this.pilot.v=[0,0,0];this.pilot.q=[0,0,0,1];
      this.clearLoops();this.pending=[];this.near.clear();this.pairs.clear();this.visitors=[];
      this.nextVisit=this.beat+2; this.nextPortal=this.elapsed+3600;
      this._moveTargets();this.pilot._sync();this.onPortal(this.universe);
      return this.universe;
    }
    _moveTargets() {
      for(const t of this.pilot.targets) {
        const [x,y,z]=this.home[t.id], phase=t.id*1.618;
        const amount=t.kind===5 || t.kind===13 ? .35 : 1.3;
        const w=this.elapsed*(.012+(t.id%7)*.002);
        t.x=x+amount*(Math.sin(w+phase)-Math.sin(phase));
        t.y=y+amount*.55*(Math.cos(w*.7+phase)-Math.cos(phase));
        t.z=z+amount*(Math.cos(w+phase)-Math.cos(phase));
      }
    }
    _loops() {
      for(const l of this.loops) {
        const period=Math.ceil((l.pattern.at(-1).offset+.5)/this.grids[l.kind])*this.grids[l.kind];
        if(period!==l.period) {l.period=period;l.next=l.anchor+Math.max(1,Math.ceil((this.beat-l.anchor)/period))*period}
        if(this.beat+1e-8<l.next) continue;
        const t=this.pilot.targets[l.id];
        if(t) {this._play(t,l.pattern,1,true);this.onHit(t)}
        const cycles=Math.max(1,Math.floor((this.beat-l.next)/period)+1);
        l.next+=cycles*period;
      }
    }
    _observe() {
      if(this.beat>=this.nextVisit && this.visitors.length<8) {
        const options=this.pilot.targets.filter(t=>[5,6,7,10,11,12].includes(t.kind));
        const t=options[Math.floor(this.random()*options.length)];
        if(t) this.visitors.push({id:t.id,start:this.beat,end:this.beat+12+this.random()*20});
        this.nextVisit=this.beat+3+this.random()*9;
      }
      this.visitors=this.visitors.filter(v=>v.end>this.beat);
      if(this.beat<this.nextEncounter || this.density<=0) return;
      this.nextEncounter=this.beat+1+this.random()*(3+8*(1-this.density));
      if(this.random()>this.density) return;
      const candidates=this.pilot.targets.filter(t=>t.kind<=2 || [5,10,11,13].includes(t.kind));
      if(!candidates.length) return;
      // Nearby interacting bodies influence note choice while note density remains bounded.
      let t=candidates[Math.floor(this.random()*candidates.length)];
      if(this.visitors.length && this.random()<this.influence) {
        const v=this.visitors[Math.floor(this.random()*this.visitors.length)];
        const body=this.pilot.targets[v.id];
        if(body) {
          const sorted=candidates.filter(x=>x.id!==body.id).sort((a,b)=>distance(a,body)-distance(b,body));
          t=sorted[0]||t;
        }
      }
      this.schedule(t.kind===10?this._pattern(t)[0].degree:t.degree,sources[t.kind],0,62+this.random()*17,1.5,t.id);
      this.onHit(t);
    }
    step(dt,input={},sessionBeat) {
      if(!Number.isFinite(dt) || dt<=0) return;
      let left=Math.min(.1,dt), host=Number.isFinite(sessionBeat) ? sessionBeat : null;
      if(host!==null) {
        if(this.hostBeat===null || Math.abs(host-this.beat)>.2) {
          this.beat=host;this.pending=[];
          for(const l of this.loops) {
            l.next=l.anchor+Math.max(1,Math.ceil((host-l.anchor)/l.period))*l.period;
          }
          this.nextAuto=host;this.nextVisit=host+2;this.nextEncounter=host;
        }
        this.hostBeat=host;
      } else this.hostBeat=null;
      const bpm=clamp(Number(this.pilot.bpm)||80,40,240);
      const auto=this.pilot.auto;
      this.pilot.auto=false;
      try {
        while(left>1e-8) {
          const h=Math.min(left,1/60);left-=h;
          this.pilot.step(h,input);
          this.elapsed+=h;this.beat+=h*bpm/60;
          this._moveTargets();
          this._loops();
          const speed=Math.hypot(...this.pilot.v), pos=this.pilot.p;
          if(this.mode==='observatory') this._observe();
          else if(auto && speed>1) {
            if(this.beat>=this.nextAuto) {
              const d=pattern[this.serial%pattern.length];
              this.schedule(d,0,0,67,1.4);
              this.nextAuto=this.beat+1.5/this.rate;
            }
            for(const t of this.pilot.targets) {
              const d=Math.hypot(t.x-pos[0],t.y-pos[1],t.z-pos[2]);
              if(d>t.radius+5) this.near.delete(t.id);
              else if(d<t.radius+2.2 && !this.near.has(t.id) && (t.kind<=2 || t.kind===5 || t.kind===13)) {
                this.activate(t);this.near.add(t.id);
              }
            }
          }
          if(this.elapsed>=this.nextPortal) {
            const portal=this.pilot.targets[this.port];
            if(portal) this.onHit(portal);
            // The rare portal appears in space. Traversal is an explicit shot.
            this.nextPortal=this.elapsed+3600;
          }
          this._drain(); this.pilot._sync();
        }
      } finally {this.pilot.auto=auto}
    }
  }
  function ensurePortal(pilot) {
    const id=pilot.targets.length;
    pilot.targets.push({id,x:42,y:12,z:-38,kind:4,degree:0,radius:3.5});
    return id;
  }
  root.FlightPerformance=FlightPerformance;
})(globalThis);
