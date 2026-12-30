// A camera-space canvas renderer shared by the browser and the LUNA page.
// All sky features are fixed in world space, so they remain stable during turns.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function generator(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function hash(x, y, s) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 69069);
    n = Math.imul(n ^ n >>> 13, 1274126177);
    return ((n ^ n >>> 16) >>> 0) / 4294967295;
  }
  function noise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u*u*(3-2*u); v = v*v*(3-2*v);
    const a = hash(ix,iy,seed), b = hash(ix+1,iy,seed);
    const c = hash(ix,iy+1,seed), d = hash(ix+1,iy+1,seed);
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
  }
  function fractal(x,y,s) {
    let result=0, gain=.55;
    for (let i=0;i<5;i++) {
      result+=gain*noise(x,y,s+i*31);
      const nx=1.73*x-1.01*y+13.7;
      y=1.01*x+1.73*y+9.2; x=nx; gain*=.48;
    }
    return result;
  }
  function surface(w,h) {
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    return c;
  }
  function cloudTexture(seed, color) {
    const n=192, c=surface(n,n), ctx=c.getContext('2d'), image=ctx.createImageData(n,n);
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const u=(x+.5)/n*2-1, v=(y+.5)/n*2-1;
      const edge=clamp(1-u*u-v*v,0,1);
      if (!edge) continue;
      const q=fractal(u*2.6+8,v*3.1+8,seed);
      const f=fractal(u*4+q*2.6+20,v*4-q*2.6+20,seed+91);
      const density=clamp((f-.27)*2.5,0,1)*Math.pow(edge,1.8);
      const light=clamp(.55+q*.8,0,1);
      const i=(y*n+x)*4;
      image.data[i]=color[0]*light; image.data[i+1]=color[1]*light;
      image.data[i+2]=color[2]*light; image.data[i+3]=Math.round(205*density);
    }
    ctx.putImageData(image,0,0); return c;
  }
  function planetTexture(kind, seed, color) {
    const n=144, c=surface(n,n), ctx=c.getContext('2d'), image=ctx.createImageData(n,n);
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const nx=(x+.5)/n*2-1, ny=(y+.5)/n*2-1, rr=nx*nx+ny*ny;
      if (rr>=1) continue;
      const nz=Math.sqrt(1-rr);
      const a=fractal(nx*3.8+nz*1.1+12,ny*4.1+nz*.8+12,seed);
      let detail;
      if (kind===2) {
        const bands=Math.sin(ny*39+a*7)+.42*Math.sin(ny*87+a*11);
        detail=.70+.15*bands+.20*a;
      } else {
        const b=noise(nx*24+nz*4+40,ny*24+40,seed+21);
        detail=.53+.70*a+.13*b;
      }
      const light=clamp(-.51*nx-.49*ny+.69*nz,0,1);
      const rim=Math.pow(1-nz,2.5)*clamp(.68-.5*nx-.3*ny,0,1);
      const shade=(.15+.89*light)*detail;
      const spec=Math.pow(light,18)*.30;
      const i=(y*n+x)*4;
      for (let k=0;k<3;k++) image.data[i+k]=clamp(color[k]*shade+rim*(k===2?105:70)+255*spec,0,255);
      image.data[i+3]=clamp((1-Math.sqrt(rr))*n/1.1,0,1)*255;
    }
    ctx.putImageData(image,0,0); return c;
  }
  const palettes=[
    [[19,99,154],[65,43,129],[10,103,114]],
    [[141,53,26],[132,39,76],[30,74,111]],
    [[21,111,84],[40,75,143],[65,119,74]],
    [[88,39,148],[39,67,137],[127,45,102]]
  ];
  const colors=[
    [65,220,248],[163,91,250],[255,177,65],[246,69,167],
    [255,167,65],[199,224,255],[65,225,229],[173,194,230],
    [94,226,175],[252,197,104],[255,93,48],[147,140,255],
    [245,181,104],[167,178,198]
  ];
  const rgba=(c,a)=>'rgba('+c[0]+','+c[1]+','+c[2]+','+clamp(a,0,1)+')';
  // The same spherical coordinates used for the distant wire mesh in Metal.
  // Keep the vertices in world space so the mesh moves naturally with the ship.
  function shellGrid() {
    const paths=[], radius=396;
    for(let j=-11;j<=11;j++) {
      const lat=j/24*Math.PI, points=[];
      for(let i=0;i<=96;i++) {
        const a=i/96*TAU;
        points.push([radius*Math.cos(lat)*Math.sin(a),radius*Math.sin(lat),radius*Math.cos(lat)*Math.cos(a)]);
      }
      paths.push(points);
    }
    for(let j=0;j<48;j++) {
      const a=j/48*TAU, points=[];
      for(let i=0;i<=48;i++) {
        const lat=(i/48-.5)*Math.PI;
        points.push([radius*Math.cos(lat)*Math.sin(a),radius*Math.sin(lat),radius*Math.cos(lat)*Math.cos(a)]);
      }
      paths.push(points);
    }
    return paths;
  }
  class Cosmos {
    constructor(canvas) {
      this.canvas=canvas; this.ctx=canvas.getContext('2d',{alpha:false});
      this.clouds=palettes.map((p,r)=>p.map((c,i)=>cloudTexture(71+r*91+i*23,c)));
      this.planets=colors.map((c,i)=>planetTexture(i,83+i*17,c));
      this.grid=shellGrid();
      const rand=generator(0x16eab5);
      this.stars=[];
      for(let i=0;i<3400;i++) {
        const angle=rand()*TAU;
        // A denser galactic band crosses the otherwise uniform star field.
        const y=i<1700 ? rand()*2-1 : clamp((rand()+rand()+rand()-1.5)*.24+.33*Math.sin(angle*2)-.07,-.99,.99);
        const h=Math.sqrt(1-y*y), mag=rand();
        this.stars.push([Math.cos(angle)*h,y,Math.sin(angle)*h,mag,rand()*TAU,rand()]);
      }
      this.patches=[];
      for(let i=0;i<72;i++) {
        const angle=i*2.399963+rand()*.35;
        const y=clamp((rand()-.5)*.42+.33*Math.sin(angle*2)-.07,-.95,.95);
        const h=Math.sqrt(1-y*y);
        this.patches.push([Math.cos(angle)*h,y,Math.sin(angle)*h,.36+rand()*.53,rand()*TAU,i%3]);
      }
    }
    draw(pose,timeSeconds=0,targets=[],flash=0) {
      const canvas=this.canvas, ctx=this.ctx;
      // A hidden LUNA panel has no client size. Keep its backing store intact
      // until it is visible again.
      const w=canvas.clientWidth, h=canvas.clientHeight;
      if (!w || !h) return;
      const dpr=clamp(root.devicePixelRatio || 1,1,2);
      const pw=Math.round(w*dpr), ph=Math.round(h*dpr);
      if(canvas.width!==pw || canvas.height!==ph) { canvas.width=pw; canvas.height=ph; }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      const realm=clamp(Math.round(pose?.[10] || 0),0,3);
      const px=pose?.[0] || 0, py=pose?.[1] || 0, pz=pose?.[2] ?? 44;
      let qx=pose?.[6]||0, qy=pose?.[7]||0, qz=pose?.[8]||0, qw=pose?.[9] ?? 1;
      const qlen=Math.hypot(qx,qy,qz,qw) || 1;
      qx/=qlen; qy/=qlen; qz/=qlen; qw/=qlen;
      // Columns of the camera-to-world rotation matrix.
      const rx=1-2*(qy*qy+qz*qz), ry=2*(qx*qy+qz*qw), rz=2*(qx*qz-qy*qw);
      const ux=2*(qx*qy-qz*qw), uy=1-2*(qx*qx+qz*qz), uz=2*(qy*qz+qx*qw);
      const bx=2*(qx*qz+qy*qw), by=2*(qy*qz-qx*qw), bz=1-2*(qx*qx+qy*qy);
      const f=h/1.48, cx=w/2, cy=h/2;
      const project=(x,y,z)=>{
        const depth=-(x*bx+y*by+z*bz);
        if(depth<.035) return null;
        return [cx+(x*rx+y*ry+z*rz)*f/depth,cy-(x*ux+y*uy+z*uz)*f/depth,depth];
      };
      const bg=ctx.createRadialGradient(cx*.83,cy*.7,0,cx,cy,Math.max(w,h)*.79);
      const base=[
        ['#102b42','#09172d','#030813'],['#321924','#191020','#070811'],
        ['#10342e','#091e29','#030c13'],['#26153e','#10152f','#060816']
      ][realm];
      bg.addColorStop(0,base[0]); bg.addColorStop(.57,base[1]); bg.addColorStop(1,base[2]);
      ctx.globalCompositeOperation='source-over'; ctx.fillStyle=bg; ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation='screen';
      for(const [x,y,z,size,angle,k] of this.patches) {
        const p=project(x,y,z); if(!p) continue;
        const s=f*size/p[2];
        if(p[0]+s<0 || p[0]-s>w || p[1]+s<0 || p[1]-s>h) continue;
        ctx.save(); ctx.translate(p[0],p[1]); ctx.rotate(angle*.16-.48);
        ctx.globalAlpha=.48;
        ctx.drawImage(this.clouds[realm][k],-s,-s*.53,s*2,s*1.06);
        ctx.restore();
      }
      ctx.globalCompositeOperation='source-over';
      for(const [x,y,z,mag,phase,tint] of this.stars) {
        const p=project(x,y,z);
        if(!p || p[0]<-5 || p[0]>w+5 || p[1]<-5 || p[1]>h+5) continue;
        const bright=(.22+.70*mag*mag)*(.91+.09*Math.sin(timeSeconds*.8+phase));
        const c=tint<.20?'150,208,255':tint>.83?'255,199,155':'209,227,255';
        ctx.fillStyle='rgba('+c+','+bright+')';
        const radius=mag>.988?1.65:mag>.84?.94:.27+mag*.37;
        ctx.beginPath(); ctx.arc(p[0],p[1],radius,0,TAU); ctx.fill();
        if(mag>.988) {
          const glow=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],9);
          glow.addColorStop(0,'rgba('+c+',.6)'); glow.addColorStop(1,'rgba('+c+',0)');
          ctx.fillStyle=glow; ctx.fillRect(p[0]-9,p[1]-9,18,18);
          ctx.strokeStyle='rgba('+c+',.32)'; ctx.lineWidth=.7;
          ctx.beginPath(); ctx.moveTo(p[0]-5,p[1]); ctx.lineTo(p[0]+5,p[1]);
          ctx.moveTo(p[0],p[1]-6); ctx.lineTo(p[0],p[1]+6); ctx.stroke();
        }
      }
      // Clip projected paths at the near plane instead of drawing across the
      // screen when a segment passes behind the camera.
      const pathWorld=(points)=>{
        let pen=false;
        for(const v of points) {
          const p=project(v[0]-px,v[1]-py,v[2]-pz);
          if(!p || p[0]<-w*3 || p[0]>w*4 || p[1]<-h*3 || p[1]>h*4) { pen=false; continue; }
          if(pen) ctx.lineTo(p[0],p[1]); else { ctx.moveTo(p[0],p[1]); pen=true; }
        }
      };
      ctx.save();
      ctx.globalCompositeOperation='screen';
      ctx.strokeStyle='rgba(66,183,212,.105)'; ctx.lineWidth=.65;
      ctx.beginPath();
      for(const line of this.grid) pathWorld(line);
      ctx.stroke();
      // Six slowly turning rings at the origin.
      for(let j=0;j<6;j++) {
        const a=j*.56+timeSeconds*.085;
        const axis=[Math.sin(a)*.85,Math.cos(a)*.8,1];
        const norm=Math.hypot(...axis);
        for(let k=0;k<3;k++) axis[k]/=norm;
        const u=[axis[2],0,-axis[0]], un=Math.hypot(...u);
        for(let k=0;k<3;k++) u[k]/=un;
        const v=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
        const radius=3+j*1.08, points=[];
        for(let i=0;i<=96;i++) {
          const t=i/96*TAU;
          points.push(u.map((n,k)=>radius*(n*Math.cos(t)+v[k]*Math.sin(t))));
        }
        const c=[Math.round(72+183*j/5),Math.round(237-107*j/5),Math.round(255-195*j/5)];
        ctx.beginPath(); pathWorld(points);
        ctx.strokeStyle=rgba(c,.12); ctx.lineWidth=5; ctx.stroke();
        ctx.strokeStyle=rgba(c,.28); ctx.lineWidth=2; ctx.stroke();
        ctx.strokeStyle=rgba(c,.78); ctx.lineWidth=.9; ctx.stroke();
      }
      // Linked stars form a visible phrase in each constellation.
      const groups=new Map();
      for(const t of targets || []) if(t.kind===5) {
        const group=Math.floor(t.degree/10);
        if(!groups.has(group)) groups.set(group,[]);
        groups.get(group).push(t);
      }
      ctx.strokeStyle='rgba(151,205,255,.29)'; ctx.lineWidth=.85; ctx.beginPath();
      for(const group of groups.values()) {
        group.sort((a,b)=>a.degree-b.degree);
        pathWorld(group.map(t=>[t.x,t.y,t.z]));
      }
      ctx.stroke(); ctx.restore();
      const visible=[];
      for(const t of targets || []) {
        const p=project(t.x-px,t.y-py,t.z-pz);
        if(!p || !Number.isFinite(p[0])) continue;
        const radius=clamp((t.radius || 1)*f/p[2],1.7,Math.max(w,h)*1.4);
        if(p[0]+radius*2.6<0 || p[0]-radius*2.6>w || p[1]+radius*2.6<0 || p[1]-radius*2.6>h) continue;
        visible.push([t,p[0],p[1],p[2],radius]);
      }
      visible.sort((a,b)=>b[3]-a[3]);
      for(const [t,x,y,depth,r] of visible) this.body(t,x,y,r,timeSeconds);
      const hot=clamp(flash || 0,0,1);
      if(hot>0) {
        ctx.fillStyle='rgba(102,216,255,'+(hot*.045)+')'; ctx.fillRect(0,0,w,h);
      }
      ctx.strokeStyle='rgba(136,231,246,.68)'; ctx.lineWidth=1;
      ctx.beginPath();
      for(let i=0;i<4;i++) {
        const a=i*Math.PI/2, x=Math.cos(a), y=Math.sin(a);
        ctx.moveTo(cx+x*8,cy+y*8); ctx.lineTo(cx+x*15,cy+y*15);
      }
      ctx.stroke();
      ctx.fillStyle='rgba(185,244,255,.85)'; ctx.beginPath(); ctx.arc(cx,cy,1.3,0,TAU); ctx.fill();
    }
    body(t,x,y,r,time) {
      const ctx=this.ctx, kind=clamp(Math.round(t.kind || 0),0,13);
      const color=colors[kind], seed=Number(t.id) || 0;
      const glow=ctx.createRadialGradient(x,y,r*.65,x,y,r*2.5);
      glow.addColorStop(0,rgba(color,.48)); glow.addColorStop(.34,rgba(color,.17)); glow.addColorStop(1,rgba(color,0));
      ctx.fillStyle=glow; ctx.fillRect(x-r*2.5,y-r*2.5,r*5,r*5);
      if(kind===8 || kind===9) {
        // The antenna and fork use the same silhouettes as the Metal cockpit.
        ctx.save(); ctx.translate(x,y); ctx.scale(r,r);
        ctx.strokeStyle=rgba(color,.92); ctx.fillStyle=rgba(color,.95);
        ctx.lineWidth=Math.max(.035,.9/r); ctx.lineCap='round'; ctx.lineJoin='round';
        if(kind===8) {
          ctx.beginPath();
          ctx.moveTo(-.31,.65); ctx.lineTo(0,-.48); ctx.lineTo(.31,.65);
          ctx.moveTo(-.23,.28); ctx.lineTo(.23,.28); ctx.stroke();
          ctx.fillStyle='rgba(209,255,236,.98)';
          ctx.beginPath(); ctx.arc(0,-.48,.13,0,TAU); ctx.fill();
          for(let i=0;i<3;i++) {
            const phase=(time*.16+i/3)%1;
            ctx.strokeStyle=rgba(color,.72*Math.sin(Math.PI*phase));
            ctx.beginPath(); ctx.arc(0,-.48,.31+phase*1.48,0,TAU); ctx.stroke();
          }
        } else {
          const v=.012*Math.sin(time*15);
          ctx.beginPath();
          ctx.moveTo(-.27-v,-.62); ctx.lineTo(-.27-v,-.10);
          ctx.arc(0,-.10,.27+v,Math.PI,0,true);
          ctx.lineTo(.27+v,-.62);
          ctx.moveTo(0,.17); ctx.lineTo(0,.65); ctx.stroke();
          ctx.fillStyle='rgba(255,235,180,.94)';
          ctx.beginPath(); ctx.arc(0,-.08,.055,0,TAU); ctx.fill();
          for(let i=0;i<3;i++) {
            const phase=(time*.11+i/3)%1;
            ctx.strokeStyle=rgba(color,.72*Math.sin(Math.PI*phase));
            ctx.beginPath(); ctx.arc(0,0,.82+phase*1.32,0,TAU); ctx.stroke();
          }
        }
        ctx.restore(); return;
      }
      if(kind===4) {
        // Gravitational lensing around an opaque event horizon.
        ctx.save(); ctx.translate(x,y); ctx.rotate(-.22);
        ctx.strokeStyle='rgba(255,151,68,.88)';
        for(let i=0;i<7;i++) {
          ctx.lineWidth=Math.max(.65,r*(i===2?.11:.035));
          ctx.beginPath(); ctx.ellipse(0,0,r*(1.18+i*.15),r*(.29+i*.055),0,0,TAU); ctx.stroke();
        }
        ctx.fillStyle='#03040b'; ctx.beginPath(); ctx.arc(0,0,r*.86,0,TAU); ctx.fill();
        ctx.strokeStyle='rgba(255,224,165,.92)'; ctx.lineWidth=Math.max(1,r*.07);
        ctx.beginPath(); ctx.arc(0,0,r*.96,Math.PI*1.08,Math.PI*1.94); ctx.stroke();
        ctx.restore(); return;
      }
      if(kind===12) {
        ctx.save(); ctx.translate(x,y); ctx.rotate(-.65);
        for(let i=0;i<4;i++) {
          const yy=(i-1.5)*r*.34, xx=-r*(2.5+i*.6);
          const tail=ctx.createLinearGradient(xx,yy,0,yy);
          tail.addColorStop(0,rgba(color,0)); tail.addColorStop(1,rgba(color,.85));
          ctx.strokeStyle=tail; ctx.lineWidth=Math.max(.8,r*(.10-i*.012));
          ctx.beginPath(); ctx.moveTo(xx,yy); ctx.lineTo(0,yy*.45); ctx.stroke();
        }
        ctx.restore();
      }
      if(kind===11) {
        ctx.save(); ctx.translate(x,y); ctx.rotate(time*.55+seed);
        const beam=ctx.createLinearGradient(0,-r*3.2,0,r*3.2);
        beam.addColorStop(0,rgba(color,0)); beam.addColorStop(.48,rgba(color,.7));
        beam.addColorStop(.52,rgba(color,.7)); beam.addColorStop(1,rgba(color,0));
        ctx.fillStyle=beam; ctx.beginPath();
        ctx.moveTo(-r*.6,-r*3.2); ctx.lineTo(r*.35,0); ctx.lineTo(r*.6,r*3.2);
        ctx.lineTo(-r*.35,0); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      const ring=(front)=>{
        ctx.save(); ctx.translate(x,y); ctx.rotate(-.28+(seed%5)*.09);
        ctx.strokeStyle=rgba(color,front?.77:.45);
        for(let i=0;i<4;i++) {
          ctx.lineWidth=i===1?Math.max(1,r*.09):Math.max(.7,r*.027);
          ctx.beginPath();
          ctx.ellipse(0,0,r*(1.28+i*.17),r*(.33+i*.04),0,front?0:Math.PI,front?Math.PI:TAU);
          ctx.stroke();
        }
        ctx.restore();
      };
      if(kind===2 || kind===7) ring(false);
      if(kind===3 || kind===6) {
        ctx.save(); ctx.translate(x,y); ctx.rotate(kind===3?Math.PI/4:0);
        ctx.strokeStyle=rgba(color,.92); ctx.lineWidth=Math.max(1,r*.08);
        if(kind===3) {
          ctx.strokeRect(-r*.8,-r*.8,r*1.6,r*1.6);
          ctx.rotate(Math.PI/4); ctx.strokeRect(-r*.42,-r*.42,r*.84,r*.84);
        } else {
          const sides=3;
          for(let j=0;j<2;j++) {
            ctx.beginPath();
            for(let i=0;i<=sides;i++) {
              const a=i*TAU/sides-Math.PI/2, rr=r*(1-j*.36);
              if(!i) ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);
              else ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if(kind===5) {
        ctx.save(); ctx.translate(x,y);
        ctx.fillStyle=rgba(color,1); ctx.beginPath();
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4, rr=r*(i%2?.22:1.15);
          if(!i) ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);
          else ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);
        }
        ctx.closePath(); ctx.fill(); ctx.restore();
      } else {
        if(kind===13) {
          ctx.save(); ctx.beginPath();
          for(let i=0;i<12;i++) {
            const a=i*TAU/12, rr=r*(.73+.26*hash(i,seed,47));
            if(!i) ctx.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);
            else ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);
          }
          ctx.closePath(); ctx.clip();
        }
        ctx.drawImage(this.planets[kind],x-r,y-r,r*2,r*2);
        if(kind===13) ctx.restore();
        if(kind===10) {
          ctx.strokeStyle='rgba(255,180,87,.72)'; ctx.lineWidth=Math.max(1,r*.045);
          for(let i=0;i<3;i++) {
            const a=time*.08+seed+i*2.1;
            ctx.beginPath(); ctx.arc(x,y,r*(1.03+i*.055),a,a+.5); ctx.stroke();
          }
        }
        if(kind===1) {
          ctx.strokeStyle=rgba(color,.85); ctx.lineWidth=Math.max(1,r*.06);
          ctx.beginPath();
          for(let i=0;i<=48;i++) {
            const a=i/48*TAU*2+time*.12, rr=r*(.12+.68*i/48);
            const sx=x+Math.cos(a)*rr, sy=y+Math.sin(a)*rr*.78;
            if(!i) ctx.moveTo(sx,sy); else ctx.lineTo(sx,sy);
          }
          ctx.stroke();
        }
      }
      if(kind===2 || kind===7) ring(true);
      ctx.strokeStyle=rgba(color,.45); ctx.lineWidth=Math.max(.7,r*.025);
      ctx.beginPath(); ctx.arc(x,y,r*1.13,0,TAU); ctx.stroke();
      if(r>8 && (kind===0 || kind===1 || kind===2 || kind===11)) {
        const a=time*.13+(seed%17);
        ctx.strokeStyle=rgba(color,.7); ctx.lineWidth=1.2;
        ctx.beginPath(); ctx.arc(x,y,r*1.22,a,a+.62); ctx.stroke();
        ctx.beginPath(); ctx.arc(x,y,r*1.22,a+Math.PI,a+Math.PI+.34); ctx.stroke();
      }
    }
  }
  root.Cosmos=Cosmos;
})(globalThis);
