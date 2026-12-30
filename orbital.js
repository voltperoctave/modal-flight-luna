'use strict';
// Use the native scene's shading equations, with WebGL 2 vertex inputs.
// A second transparent canvas receives pointer events and draws the HUD.
class FlightGPU {
  constructor(canvas) {
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,stencil:false});
    if(!gl) throw Error('WebGL 2 unavailable');
    const header='#version 300 es\nprecision highp float;\nprecision highp int;\n'+FlightGLSL.common+
      '\nuniform Scene s;\nfloat saturate(float v){return clamp(v,0.,1.);}\n';
    const shader=(type,code)=>{
      const s=gl.createShader(type);
      gl.shaderSource(s,header+code); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program=(vert,frag)=>{
      const p=gl.createProgram();
      for(const s of [shader(gl.VERTEX_SHADER,vert),shader(gl.FRAGMENT_SHADER,'out vec4 color;\n'+frag)]) {
        gl.attachShader(p,s); gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      return {p,uniforms:['eye','right','up','forward','info','realm'].map(k=>gl.getUniformLocation(p,'s.'+k))};
    };
    this.space=program('void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}',
      'vec4 space()'+FlightGLSL.sky+'\nvoid main(){color=space();}');
    this.stars=program('out float brightness; void main(){'+FlightGLSL.star+'}',
      'in float brightness; void main(){color=vec4(vec3(.8,.91,1.)*brightness*line(length(gl_PointCoord-.5),.52),1.);}');
    this.bodies=program(`
      layout(location=0) in vec4 centre;
      layout(location=1) in vec4 data;
      out vec2 vUV; out vec4 vData;
      void main(){
        vec3 p=centre.xyz-s.eye.xyz;
        float z=dot(p,s.forward.xyz);
        vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
        vUV=corner*(data.x==4.?4.2:2.25);
        vec2 xy=vec2(dot(p,s.right.xyz),dot(p,s.up.xyz))+vUV*centre.w;
        gl_Position=vec4(xy.x*s.info.y/s.info.x,xy.y,z*.37,z*.74);
        vData=vec4(data.xyz,smoothstep(.3,centre.w*1.3,z));
      }`, 'in vec2 vUV; in vec4 vData; vec4 planet()'+FlightGLSL.planet+'\nvoid main(){color=planet();}');
    this.buffer=gl.createBuffer();
    this.instances=new Float32Array(512*8);
    this.vao=gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,this.instances.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<2;i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
      gl.vertexAttribDivisor(i,1);
    }
    gl.bindVertexArray(null);
  }
  draw(scene,visible) {
    const gl=this.gl;
    const activate=program=>{
      gl.useProgram(program.p);
      program.uniforms.forEach((location,i)=>{if(location) gl.uniform4fv(location,scene[i])});
    };
    const [w,h]=scene[4];
    if(gl.canvas.width!==w || gl.canvas.height!==h) {gl.canvas.width=w; gl.canvas.height=h}
    gl.viewport(0,0,w,h);
    gl.disable(gl.BLEND);
    activate(this.space);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    activate(this.stars);
    gl.drawArrays(gl.POINTS,0,24000);
    if(!visible.length) return;
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    activate(this.bodies);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    let n=0;
    for(const {t,hit} of visible) {
      this.instances.set([t.x,t.y,t.z,t.radius,t.kind,hit,t.id,0],n*8); n++;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.instances,0,n*8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
    gl.bindVertexArray(null);
  }
}
const ink=['#66edff','#cca1ff','#ffbe74','#ff599d','#ffad56','#b4daff','#9bf5ff','#e4eafa','#60ffc1','#ffcc77','#ff7950','#81c5ff','#ffac63','#cfb7a0'];
const kinds=['Note','Melody','Chord','Morph','Black hole','Constellation','Prism','Eclipse','Tuning beacon','Key centre','Red dwarf','Pulsar','Meteor storm','Asteroid'];
class Orbital {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    const layer=document.createElement('canvas');
    layer.style.pointerEvents='none';
    canvas.before(layer);
    try {
      this.gpu=new FlightGPU(layer);
      layer.onwebglcontextlost=e=>{ e.preventDefault(); this.fallback=new Cosmos(canvas); layer.hidden=true; };
      layer.onwebglcontextrestored=()=>{
        try {this.gpu=new FlightGPU(layer); layer.hidden=false; this.fallback=null} catch(e) {console.warn(e)}
      };
    } catch(e) {
      this.reason=String(e); console.warn(e); layer.remove(); this.fallback=new Cosmos(canvas);
    }
    this.radar=document.createElement('canvas'); this.radar.id='radar';
    this.radar.style.pointerEvents='none'; this.radar.width=this.radar.height=176;
    document.body.append(this.radar);
    this.budget=matchMedia('(pointer: coarse)').matches ? 1050000 : 3600000;
    this.limit=this.budget; this.elapsed=0; this.samples=0;
    this.mouse=null;
    canvas.addEventListener('pointermove',e=>{this.mouse=e.buttons?null:[e.clientX,e.clientY]});
    canvas.addEventListener('pointerleave',()=>this.mouse=null);
  }
  shot(t) { this.hit=t; this.at=performance.now() }
  draw(p,time,targets,flash) {
    const c=this.ctx,w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w || !h) return;
    const d=Math.min(devicePixelRatio||1,2),f=h/1.48;
    if(this.fallback) this.fallback.draw(p,time,targets,flash);
    else {
      if(this.canvas.width!==Math.round(w*d) || this.canvas.height!==Math.round(h*d)) {
        this.canvas.width=Math.round(w*d); this.canvas.height=Math.round(h*d);
      }
      c.setTransform(d,0,0,d,0,0); c.clearRect(0,0,w,h);
    }
    const [x,y,z,q]=p.subarray(6,10);
    const right=[1-2*(y*y+z*z),2*(x*y+q*z),2*(x*z-q*y),0];
    const up=[2*(x*y-q*z),1-2*(x*x+z*z),2*(y*z+q*x),0];
    const front=[-2*(x*z+q*y),-2*(y*z-q*x),2*(x*x+y*y)-1,0];
    const project=t=>{
      const a=t.x-p[0],b=t.y-p[1],e=t.z-p[2];
      const dot=v=>a*v[0]+b*v[1]+e*v[2];
      const depth=dot(front); if(depth<=.3) return;
      const X=w/2+dot(right)*f/depth,Y=h/2-dot(up)*f/depth;
      return {t,X,Y,depth,dist:Math.hypot(a,b,e),hit:t===this.hit?fade:0};
    };
    const fade=Math.max(0,1-(performance.now()-this.at)/320)||0;
    const visible=[];
    const radar=this.radar.getContext('2d');
    radar.setTransform(2,0,0,2,0,0);radar.clearRect(0,0,88,88);
    radar.fillStyle='#030b1da8'; radar.strokeStyle='#5beaff63'; radar.lineWidth=.7;
    for(const r of [42,27,13]) {
      radar.beginPath();radar.arc(44,44,r,0,2*Math.PI); if(r===42) radar.fill(); radar.stroke();
    }
    const scale=41/392;
    for(const t of targets) {
      if(!(p[11]&(1<<t.kind))) continue;
      const point=project(t); if(point) visible.push(point);
      if(Math.abs(t.y-p[1])>52) continue;
      radar.fillStyle=ink[t.kind]; radar.fillRect(43+t.x*scale,43+t.z*scale,1.6,1.6);
    }
    const a=44+p[0]*scale,b=44+p[2]*scale;
    radar.strokeStyle='#85f6ff'; radar.lineWidth=1.3;radar.beginPath();radar.moveTo(a,b);radar.lineTo(a+front[0]*13,b+front[2]*13);radar.stroke();
    radar.fillStyle='#fff';radar.beginPath();radar.arc(a,b,2.4,0,Math.PI*2);radar.fill();
    if(p[23]) { const point=project({x:p[20],y:p[21],z:p[22],radius:3.5,kind:4,id:0});if(point)visible.push(point) }
    visible.sort((a,b)=>b.depth-a.depth);
    // Only scale the 3D layer. Keep the cockpit and beams at display resolution.
    const ms=performance.now(), dt=ms-this.previous; this.previous=ms;
    if(dt>0 && dt<500 && !this.fallback) {
      this.elapsed+=dt;
      if(++this.samples===45) {
        const average=this.elapsed/this.samples;
        if(average>34) this.budget=Math.max(275000,this.budget*.7);
        else if(average<20) this.budget=Math.min(this.limit,this.budget*1.16);
        this.elapsed=this.samples=0;
      }
    }
    const ratio=Math.min(d,Math.sqrt(this.budget/(w*h)));
    if(!this.fallback) this.gpu.draw([[p[0],p[1],p[2],0],right,up,front,
      [Math.round(w*ratio),Math.round(h*ratio),time,flash],[p[10],p[13],p[14],392]],visible);
    const line=(x,y,u,v,color,size=1)=>{
      c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    c.textAlign='center';c.font='600 12px -apple-system, sans-serif';
    const stars=[],cursor=this.mouse||[w/2,h/2]; let focus;
    for(const point of visible) {
      const {t,X,Y,dist,depth,hit}=point;
      if(t.kind===5) stars[t.degree]=point;
      if(t.kind===9 && dist>4 && dist<95) {
        const top=Y-h*t.radius/dist-8;
        if(top>110 && top<h-150) {
          c.fillStyle=ink[9];c.fillText(pitchName(pilot.root+((t.degree-pilot.root%12+18)%12-6)),X,top);
        }
      }
      if(Math.hypot(X-cursor[0],Y-cursor[1]) < (t.radius+Math.min(1.15,.012*depth))*f/depth) focus=point;
    }
    if(p[24] && p[16]>0) {
      const end=project({x:p[17],y:p[18],z:p[19]});
      if(end) {
        const {X,Y}=end, life=Math.min(1,p[16]/.28);
        const tint=ink[p[30]?p[29]:p[26]] || ink[0];
        c.save(); c.globalAlpha=Math.sqrt(life); c.globalCompositeOperation='lighter';
        for(const dir of [-1,1]) {
          const start=w*(.5+.31*dir);
          line(start,h,X,Y,tint+'32',13);line(start,h,X,Y,tint+'ad',4);line(start,h,X,Y,'white',1.3);
        }
        const size=Math.min(1,h/650),r=(1-life)*size;
        const glow=c.createRadialGradient(X,Y,0,X,Y,46*size);
        glow.addColorStop(0,'white');glow.addColorStop(.22,tint+'af');glow.addColorStop(1,tint+'00');
        c.fillStyle=glow;c.fillRect(X-48,Y-48,96,96);
        if(p[30]!==-1) for(let i=0;i<18;i++) {
          const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),len=r*(36+i*4);
          line(X+dx*len,Y+dy*len,X+dx*(len+8),Y+dy*(len+8),tint,2);
        }
        c.restore();
      }
    }
    if(!this.fallback) {
      stars.forEach((s,i)=>{const prev=stars[i-1]; if(prev && i%10)line(prev.X,prev.Y,s.X,s.Y,'#acd8fa45')});
      for(const dir of [-1,1]) {
        line(w/2+dir*7,h/2,w/2+dir*17,h/2,'#a4edffad');
        line(w/2,h/2+dir*7,w/2,h/2+dir*17,'#a4edffad');
      }
    }
    this.overlay?.(c,visible,time);
    if(!focus || w<700 || h<490) return;
    const {X,Y,t,dist}=focus,r=Math.min(h/3,Math.max(21,h*t.radius/dist));
    if(Y<100 || Y>h-130 || X<10 || X>w-10) return;
    const color=ink[t.kind];
    for(const i of [-1,1]) for(const j of [-1,1]) {
      const u=X+i*r,v=Y+j*r;
      line(u,v,u-i*9,v,color,1.5);line(u,v,u,v-j*9,color,1.5);
    }
    const tx=Math.max(120,Math.min(w-120,X)),ty=Y+r+62>h-125?Y-r-60:Y+r+10;
    const pitch=n=>pitchName(pilot._pitch(t.degree+n));
    const detail=t.kind===2?[0,2,4,6].map(pitch).join('  '):t.kind===8?flightScales[t.degree]?.name:
      t.kind===9?pitchName(pilot.root+((t.degree-pilot.root%12+18)%12-6)):
      t.kind===1?'8 notes from '+pitch(0):[0,3,13].includes(t.kind)?pitch(0):'';
    const height=detail?49:29;
    c.fillStyle='#030b1df0';c.beginPath();
    if(c.roundRect)c.roundRect(tx-114,ty,228,height,8);else c.rect(tx-114,ty,228,height);
    c.fill();line(tx-106,ty+8,tx-106,ty+height-8,color,3);
    c.font='12px Menlo, monospace';c.fillStyle=color;
    c.fillText(kinds[t.kind].toUpperCase()+'  ·  '+Math.round(dist)+' m',tx,ty+18);
    if(detail) {c.fillStyle='white';c.fillText(detail,tx,ty+37,200)}
  }
}
