// Shared, host-independent flight simulation. Coordinates match the Mac cockpit.
(function (root) {
  'use strict';
  const RATE = 48000, RADIUS = 392;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const unit = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0;
  const mul = (a, b) => [
    a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
    a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
    a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
    a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
  ];
  function basis(q) {
    const [x,y,z,w] = q;
    return [
      [1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)],
      [2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x)],
      [-2*(x*z+w*y), -2*(y*z-w*x), -(1-2*(x*x+y*y))]
    ];
  }
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  function makeTargets() {
    const targets=[];
    const add=(x,y,z,kind,degree,radius) => targets.push({x,y,z,kind,degree,radius,id:targets.length});
    [[.2,.1,27,0,0,1],[-7,3.8,23,1,2,1.5],[8,3,21,2,4,1.5],
      [2.5,-7,17,3,1,1.6],[-15,-6,8,0,3,1.2],[17,-5,4,1,5,1.5]].forEach(a=>add(...a));
    let seed=0x5A17C0DEn;
    function random() {
      seed=BigInt.asUintN(64,2862933555777941757n*seed+3037000493n);
      return Number((seed>>33n)&0x7fffffffn)/0x7fffffff;
    }
    const launch={x:0,y:0,z:44}, landmarks=targets.slice();
    function clearLaunch(p) {
      if(distance(p,launch)<13) return false;
      for(const l of landmarks) {
        const v=[l.x,l.y,l.z-44], d=[p.x,p.y,p.z-44], along=dot(d,v)/dot(v,v);
        if(along>0 && along<1.1 && Math.hypot(d[0]-v[0]*along,d[1]-v[1]*along,d[2]-v[2]*along)<5) return false;
      }
      return true;
    }
    for(let i=0;i<104;i++) {
      let p;
      for(let j=0;j<500;j++) {
        const y=random()*2-1, a=random()*2*Math.PI, r=i%3===0?154+random()*34:38+random()*120;
        const h=Math.sqrt(Math.max(0,1-y*y))*r;
        p={x:Math.cos(a)*h,y:y*r,z:Math.sin(a)*h};
        if(targets.every(t=>distance(t,p)>10) && clearLaunch(p) && Math.hypot(p.x,p.y,p.z)>13) break;
      }
      const kind=i%4, degree=Math.floor(random()*9.999);
      add(p.x,p.y,p.z,kind,degree,.9+kind*.19+random()*.35);
    }
    [[-26,11,1],[80,-29,52],[-110,45,-75],[23,84,-92]].forEach(([x,y,z],g)=>{
      for(let i=0;i<5;i++) add(x-i*6,y+4*Math.sin(i*1.6),z-i*8,5,g*10+i,1.1);
    });
    const fields=[
      [[29,12,2],[-65,-35,-46],[94,45,-82],[-87,83,64]],
      [[-30,-19,-16],[70,-77,-65],[24,42,128],[-127,11,82]],
      [[32,-14,-8],[-86,52,-18],[13,-59,102],[91,6,-107]]
    ], tuning=[13,11,21,3];
    fields.forEach((row,k)=>row.forEach(([x,y,z],i)=>add(x,y,z,6+k,k===2?tuning[i]:i,k===2?2.1:3.3)));
    [[-54,-32,65],[94,53,91],[10,20,-3],[-134,-50,26],[-43,82,-21],[43,-64,5],
      [-62,-79,-115],[62,11,-58],[121,-59,58],[-41,14,-90],[44,128,55],[-24,4,153]]
      .forEach(([x,y,z],i)=>add(x,y,z,9,i,2.25));
    for(let g=0;g<3;g++) for(let i=0;i<12;i++) {
      const a=g*2.0944+(i-6)*.043, r=270+random()*5;
      add(r*Math.cos(a),39*Math.sin(a*2)+random()*4,r*Math.sin(a),13,(i*5+g)%12,1.6+random()*1.25);
    }
    function outer(clearance) {
      let best=[0,0,0], gap=-1;
      for(let n=0;n<80;n++) {
        const y=random()*2-1,a=random()*2*Math.PI,r=207+random()*171,h=Math.sqrt(Math.max(0,1-y*y));
        const p=[r*Math.cos(a)*h,r*y,r*Math.sin(a)*h], obj={x:p[0],y:p[1],z:p[2]};
        let d=Infinity;
        for(const t of targets) d=Math.min(d,distance(t,obj)-t.radius);
        if(d>gap) { gap=d; best=p; }
        if(d>clearance) break;
      }
      return best;
    }
    [[-51,0,-22],[-16,30,-33],[40,-35,-39]].forEach((p,k)=>{
      for(let i=0;i<5;i++) add(...(i===0?p:outer(58)),10+k,i,[7,5,6][k]);
    });
    const have=new Set(targets.filter(t=>t.kind===8).map(t=>t.degree));
    for(let i=0;i<65;i++) if(!have.has(i)) add(...outer(55),8,i,3.1);
    for(let i=0;i<144;i++) add(...outer(20),i%4,Math.floor(i/4)%12,1.45+random()*.9);
    return targets;
  }
  class Pilot {
    constructor(onNote) {
      this.onNote=typeof onNote==='function'?onNote:()=>{};
      this.targets=makeTargets();
      this.pose=new Float32Array(32);
      this.root=48; this.scale=0; this.bpm=80; this.auto=true; this.rate=1;
      this.reset();
    }
    reset() {
      this.p=[0,0,44]; this.v=[0,0,0]; this.q=[0,0,0,1];
      this.frame=0; this.flash=0; this.queue=[]; this.next=0; this.index=0;
      this.lastPitch=48; this.lastKind=0; this.pose.fill(0);
      this.cooldowns=new Float64Array(this.targets.length);
      this._sync();
    }
    silence() { this.queue=[]; this.flash=0; }
    look(yaw=0,pitch=0) {
      if(!Number.isFinite(yaw)||!Number.isFinite(pitch)) return;
      yaw=clamp(yaw,-2,2); pitch=clamp(pitch,-2,2);
      const a=[0,-Math.sin(yaw/2),0,Math.cos(yaw/2)];
      const b=[Math.sin(pitch/2),0,0,Math.cos(pitch/2)];
      this.q=mul(mul(this.q,a),b);
      const n=Math.hypot(...this.q); this.q=this.q.map(v=>v/n);
      this._sync();
    }
    _sync() {
      this.pose.set([...this.p,...this.v,...this.q],0);
      this.pose[10]=0; this.pose[11]=16383; this.pose[12]=(this.frame/RATE)%600;
      this.pose[15]=this.flash;
      this.pose[25]=this.lastPitch||48;
      this.pose[26]=this.lastKind||0;
    }
    _pitch(degree) {
      const scales=root.flightScales || [];
      const scale=scales[clamp(Math.floor(this.scale)||0,0,scales.length-1)];
      const notes=scale?scale.notes:[0,3,5,7,10];
      const i=((degree%notes.length)+notes.length)%notes.length;
      let p=clamp(Math.floor(this.root)||48,12,108)+12*Math.floor(degree/notes.length)+notes[i];
      while(p<12) p+=12;
      while(p>108) p-=12;
      return p;
    }
    _schedule(degree,source,delay=0,velocity=85,duration=RATE*.8) {
      this.queue.push({at:Math.round(this.frame)+Math.round(delay*RATE),pitch:this._pitch(degree),
        velocity:clamp(Math.round(velocity),1,127),source,duration:Math.round(duration)});
      this.queue.sort((a,b)=>a.at-b.at);
    }
    _flush() {
      while(this.queue.length && this.queue[0].at<=this.frame) {
        const {at,pitch,velocity,source,duration}=this.queue.shift();
        this.lastPitch=pitch; this.flash=1;
        this.onNote({pitch,velocity,source,duration,frame:at});
      }
    }
    _phrase(d,source=2) {
      const beat=60/clamp(Number(this.bpm)||80,40,240);
      [0,1,2,1,0,-1,2,0].forEach((n,i)=>this._schedule(d+n,source,i*beat*.5,82-i%3*5,RATE*beat*.65));
    }
    _activate(t) {
      this.lastKind=t.kind;
      const d=t.degree, beat=60/clamp(Number(this.bpm)||80,40,240);
      if(t.kind===0) this._schedule(d,1,0,92,RATE*1.1);
      else if(t.kind===1) this._phrase(d);
      else if(t.kind===2) [0,2,4,6].forEach((n,i)=>this._schedule(d+n,3,i*.055,84,RATE*1.7));
      else if(t.kind===3) this._schedule(d,1,0,82,RATE*1.2);
      else if(t.kind===5) {
        for(let i=0;i<5;i++) this._schedule(d%10+i,4,i*beat*.5,85,RATE*beat*.7);
      } else if(t.kind===8) { this.scale=clamp(d,0,64); this._schedule(0,1); }
      else if(t.kind===9) { this.root=clamp(this.root+((d-this.root%12+18)%12-6),12,108); this._schedule(0,1); }
      else if(t.kind===10) this._schedule(-5,7,0,76,RATE*3);
      else if(t.kind===11) for(let i=0;i<4;i++) this._schedule(2,8,i*beat,100*Math.pow(.62,i),RATE*beat*.7);
      else if(t.kind===12) for(let i=0;i<8;i++) this._schedule((i*3+d)%8+5,9,i*beat*.25,65-i*4,RATE*.6);
      else if(t.kind===13) this._schedule(d,10,0,95,RATE*.35);
    }
    fire(x=0,y=0) {
      const [right,up,forward]=basis(this.q);
      let ray=forward.map((v,i)=>v+right[i]*clamp(x,-5,5)*1.48+up[i]*clamp(y,-5,5)*1.48);
      const n=Math.hypot(...ray); ray=ray.map(v=>v/n);
      let target=null,closest=Infinity;
      for(const t of this.targets) {
        const d=[t.x-this.p[0],t.y-this.p[1],t.z-this.p[2]], z=dot(d,ray);
        if(z<=.1) continue;
        const radius=t.radius+Math.min(1.15,z*.012), lateral=dot(d,d)-z*z;
        if(lateral>radius*radius) continue;
        const entry=Math.max(0,z-Math.sqrt(Math.max(0,radius*radius-lateral)));
        if(entry<closest) { closest=entry; target=t; }
      }
      // Match the Mac recorder's beam lifetime, endpoint and visibility fields.
      this.pose[16]=.28;
      this.pose.set(target ? [target.x,target.y,target.z] : ray.map((v,i)=>this.p[i]+v*150),17);
      this.pose[24]=1;
      this.lastKind=target?.kind ?? 0;
      this.pose[29]=this.lastKind;
      this.pose[30]=target ? 1 : -1;
      if(target) this._activate(target); else this._schedule(0,1,0,82,RATE*.9);
      this._flush(); this._sync();
      return target;
    }
    step(dt,input={}) {
      if(!Number.isFinite(dt)||dt<=0) return;
      let left=Math.min(dt,.1);
      while(left>1e-8) {
        const h=Math.min(left,1/60); left-=h;
        this.look(unit(input.yaw)*h*1.8,unit(input.pitch)*h*1.8);
        const [right,up,forward]=basis(this.q);
        const thrust=unit(input.thrust), strafe=unit(input.strafe), lift=unit(input.lift);
        const mag=Math.max(1,Math.hypot(thrust,strafe,lift)), accel=input.boost?72:32;
        const drag=Math.exp(-1.35*h);
        for(let i=0;i<3;i++) this.v[i]=(this.v[i]+(forward[i]*thrust+right[i]*strafe+up[i]*lift)*accel*h/mag)*drag;
        let speed=Math.hypot(...this.v), limit=input.boost?42:22;
        if(speed>limit) { this.v=this.v.map(v=>v*limit/speed); speed=limit; }
        for(let i=0;i<3;i++) this.p[i]+=this.v[i]*h;
        const r=Math.hypot(...this.p);
        if(r>RADIUS) {
          const normal=this.p.map(v=>v/r), out=dot(this.v,normal);
          this.p=normal.map(v=>v*RADIUS);
          if(out>0) this.v=this.v.map((v,i)=>v-normal[i]*out);
        }
        this.pose[16]=Math.max(0,this.pose[16]-h);
        if(!this.pose[16]) this.pose[24]=0;
        this.frame+=h*RATE; this.flash*=Math.exp(-5*h);
        if(this.auto && speed>1 && this.frame>=this.next) {
          const motif=[0,2,3,1,0,-1,2,0];
          this._schedule(motif[this.index++%motif.length],0,0,67,RATE*1.4);
          this.next=this.frame+RATE*60/clamp(Number(this.bpm)||80,40,240)*1.5/this.rate;
        }
        for(const t of this.targets) {
          const d=Math.hypot(t.x-this.p[0],t.y-this.p[1],t.z-this.p[2]);
          if(d>t.radius+5) this.cooldowns[t.id]=0;
          else if(this.auto && speed>1 && d<t.radius+2.2 && !this.cooldowns[t.id] &&
                  (t.kind<=2 || t.kind===5 || t.kind===13)) {
            this._activate(t); this.cooldowns[t.id]=1;
          }
        }
        this._flush(); this._sync();
      }
    }
  }
  root.Pilot=Pilot;
})(globalThis);
