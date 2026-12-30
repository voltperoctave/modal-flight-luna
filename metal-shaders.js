// Generated from Sky.metal by build-sky.py.
globalThis.FlightGLSL={
common: `struct Scene { vec4 eye, right, up, forward, info, realm; };
float hash(vec3 p) {
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
}
float fieldNoise(vec3 p) {
    vec3 a=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    vec3 x=vec3(1,0,0), y=x.zxy, z=x.yzx;
    return mix(mix(mix(hash(a),hash(a+x),f.x),mix(hash(a+y),hash(a+y+x),f.x),f.y),
               mix(mix(hash(a+z),hash(a+z+x),f.x),mix(hash(a+z+y),hash(a+z+y+x),f.x),f.y),f.z);
}
float dust(vec3 p) {
    float v=0., a=.53;
    for(int i=0;i<5;i++){v+=a*fieldNoise(p);p=p.zxy*2.12+7.3;a*=.51;}
    return v;
}
float line(float d,float w){return 1.-smoothstep(0.,w,abs(d));}
`,
sky: `{
    vec2 uv=(gl_FragCoord.xy-.5*s.info.xy)/s.info.y;
    vec3 o=s.eye.xyz, d=normalize(s.forward.xyz+1.48*(s.right.xyz*uv.x+s.up.xyz*uv.y));
    float worldRadius=s.realm.w>0. ? s.realm.w : 392.;
    float b=dot(o,d), t=-b+sqrt(max(0.,b*b+(worldRadius+4.)*(worldRadius+4.)-dot(o,o)));
    vec3 n=normalize(o+t*d);
    vec3 p=d*3.7+o*.006;
    float f=dust(p), g=dust(p*2.2+f*2.);
    float band=exp(-3.6*abs(d.y-.33*d.x+.55*(f-.5)+.06));
    vec3 col=vec3(.009,.019,.055)+vec3(.036,.057,.112)*f;
    vec3 tint=mix(vec3(.19,.14,.54),vec3(.02,.55,.69),smoothstep(-.45,.45,d.x+f-.5));
    col+=tint*band*(.11+2.7*pow(g,3.))+vec3(.65,.34,.4)*band*pow(f,6.)*3.;
    vec3 original=col;
    int realm=int(s.realm.x);
    if(realm==1) {
        col=col.bgr*vec3(1.55,.63,.48);
        col+=vec3(.19,.042,.012)*band*g;
    } else if(realm==2) {
        col=col.gbr*vec3(.48,1.17,.71);
        col+=vec3(.01,.10,.048)*band*g;
    } else if(realm==3) {
        col=col.rgb*vec3(1.24,.65,1.28);
        col+=vec3(.075,.015,.12)*band*g;
    }
    // Both sides of the horizon meet in the same pale nebula.
    float veil=max(s.realm.z,smoothstep(0.,1.,s.realm.y));
    col=mix(col,original*.45+vec3(.45,.70,.86)*(.24+band*.5),veil);
    vec2 grid=vec2(atan(n.x,n.z)*7.639437,asin(clamp(n.y,-1.,1.))*7.639437);
    vec2 delta=abs(fract(grid+.5)-.5);
    vec2 aa=clamp(fwidth(grid),.0001,.055);
    vec2 wire=1.-smoothstep(vec2(0.),aa*1.2,delta);
    col+=vec3(.15,.65,.77)*(.095+.48*pow(1.-min(t*.01,1.),4.))*max(wire.x,wire.y);
    col+=vec3(.24,.67,.86)*line(length(delta),.04)*.48;
    // Six tilted resonator rings at the world origin.
    vec3 warm=vec3(1.,.51,.21), cool=vec3(.28,.93,1.);
    float dist=length(cross(o,d));
    if(b<0.) {
        col+=warm*(.9*s.info.w+.45)*exp(-dist*.53);
        col+=vec3(1,.87,.59)*line(dist,.79+s.info.w*.55);
    }
    for(int i=0;i<6;i++){
        float a=float(i)*.56+s.info.z*.085;
        vec3 axis=normalize(vec3(sin(a)*.85,cos(a)*.8,1.));
        float k=-dot(o,axis)/(dot(d,axis)+.00001);
        float r=length(o+k*d);
        float h=abs(r-(3.+float(i)*1.08+s.info.w*.55));
        float w=max(.018,k/s.info.y*1.7);
        if(k>0. && k<t) col+=mix(cool,warm,float(i)/5.)*(line(h,w)*.77+.23*exp(-h*6.));
    }
    return vec4(col*(1.-.38*smoothstep(.35,1.,length(uv))),1.);
}
`,
planet: `{
    int k=int(vData.x);
    vec2 p=vUV;
    float time=s.info.z+vData.z;
    float hit=vData.y;
    if(k==4) {
        // Inclined, differential rotation in the disk. A second arc represents
        // the far side of the disk lifted around the photon sphere.
        float a=.23*sin(s.info.z*.12)+.22;
        vec2 q=vec2(cos(a)*p.x+sin(a)*p.y,-sin(a)*p.x+cos(a)*p.y);
        float radial=length(q);
        float disk=length(vec2(q.x*.54,q.y*1.85));
        float spin=atan(q.y*1.85,q.x*.54);
        float striation=.58+.22*sin(31.*disk-3.*spin+2.*time)
                              +.20*sin(68.*disk+7.*spin-time*1.7);
        float band=(1.-smoothstep(1.0,2.14,disk))*smoothstep(.48,.83,disk);
        float front=step(0.,q.y);
        float light=.62+.38*cos(spin-time*.7);
        float ring=line(radial-.75,max(.025,fwidth(radial)*1.5));
        float lens=line(length(vec2(q.x*.82,q.y*1.34))-.92,
                        max(.032,fwidth(radial)*1.7))*(1.-front);
        float core=1.-smoothstep(.65,.72,radial);
        vec3 fire=mix(vec3(1.,.26,.035),vec3(1.,.91,.56),saturate(striation*light));
        float glow=exp(-abs(radial-.74)*5.)*.25;
        vec3 col=fire*(band*striation*light*(front+(.45*(1.-front)))+lens*.75+ring*1.5+glow);
        col*=1.-core;
        float alpha=max(core,max(ring*.92,band*.64));
        return vec4(col,alpha)*(1.-smoothstep(3.6,4.12,radial));
    }
    if(k==5) {
        // A diffraction star with thin, rotating orbital arcs.
        float r=length(p), a=atan(p.y,p.x), w=clamp(fwidth(r),.009,.13);
        float pulse=.84+.16*sin(time*.9);
        float core=exp(-r*r*34.);
        float rays=exp(-abs(p.x)*32.-abs(p.y)*2.8)+exp(-abs(p.y)*32.-abs(p.x)*2.8);
        vec2 q=vec2(.7071*(p.x+p.y),.7071*(p.y-p.x));
        rays+=.38*(exp(-abs(q.x)*38.-abs(q.y)*4.)+exp(-abs(q.y)*38.-abs(q.x)*4.));
        float arc=line(r-1.12,w*1.1)*smoothstep(.2,.7,cos(3.*a-time*.45));
        float glow=.27*exp(-r*3.3);
        vec3 c=vec3(.39,.69,1.);
        vec3 col=(c*(glow+arc*.68+rays)+vec3(1.,.88,.68)*core*1.7)*pulse;
        float alpha=saturate(glow+arc+rays+core);
        return vec4(col,alpha)*vData.w*(1.-smoothstep(1.9,2.24,r));
    }
    if(k==6) {
        // Three refracting faces and a slow spectral fan.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        float edge=max(-p.y-.54,.866*abs(p.x)+.5*p.y-.49);
        float inside=1.-smoothstep(-w,w,edge);
        float border=line(edge,w*1.55);
        float facet=line(p.x,w*1.1)*inside;
        float hue=fract(.19*p.x+.25*p.y+time*.035+1.);
        vec3 spectrum=.55+.45*cos(6.2831853*(hue+vec3(0.,.33,.67)));
        float fan=line(p.y+.58+.19*sin(time*.5)-.22*p.x,.08+w)*inside;
        float halo=.22*exp(-abs(edge)*5.);
        vec3 col=spectrum*(inside*.32+fan*.8+halo)+vec3(.68,.93,1.)*(border+facet*.38);
        float alpha=saturate(inside*.37+border+facet*.4+halo+fan*.7);
        return vec4(col,alpha)*vData.w*(1.-smoothstep(1.8,2.24,r));
    }
    if(k==7) {
        // A dark disc crosses a luminous silver moon.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        float disc=1.-smoothstep(.76-w,.76+w,r);
        float shadow=length(p-vec2(.34+.07*sin(time*.42),.12));
        float crescent=disc*smoothstep(.68-w,.68+w,shadow);
        float corona=line(r-.79,w*1.8)+.25*exp(-abs(r-.80)*6.);
        float a=atan(p.y,p.x);
        corona*=.78+.22*cos(13.*a+time*.3);
        vec3 col=vec3(.65,.77,.95)*corona+vec3(.88,.92,1.)*crescent*.9;
        return vec4(col,saturate(disc+corona))*vData.w*(1.-smoothstep(1.8,2.24,r));
    }
    if(k==8) {
        // Antenna mast, signal rings and a mint luminous transmitter.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        float mast=line(abs(p.x)-(.31-.24*clamp(p.y+.55,0.,1.)),w*1.4)
                   *(1.-smoothstep(.40,.48,p.y))*smoothstep(-.67,-.59,p.y);
        float brace=line(p.y+.28,w*1.3)* (1.-smoothstep(.24,.30,abs(p.x)));
        float lamp=1.-smoothstep(.13-w,.13+w,length(p-vec2(0.,.48)));
        float signal=0.;
        for(int j=0;j<3;++j) {
            float d=fract(time*.16+float(j)/3.);
            float rr=.31+d*1.48;
            float dist=length(p-vec2(0.,.48));
            signal+=line(dist-rr,w*1.35)*sin(3.1415926*d);
        }
        float glow=exp(-length(p-vec2(0.,.48))*5.)*.3;
        vec3 col=vec3(.25,1.,.72)*(mast+brace+signal+glow)+vec3(.84,1.,.94)*lamp;
        return vec4(col,saturate(mast+brace+signal+glow+lamp))*vData.w*(1.-smoothstep(1.85,2.24,r));
    }
    if(k==9) {
        // A golden tuning fork inside expanding concentric resonance rings.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        vec2 q=p-vec2(0.,-.08);
        float vibrate=.012*sin(time*15.);
        float tine=line(abs(q.x)-(.27+vibrate),w*1.65)
                   *smoothstep(-.08,.01,q.y)*(1.-smoothstep(.62,.70,q.y));
        float bend=line(length(q-vec2(0.,.02))-.27,w*1.65)*step(q.y,.02);
        float stem=line(q.x,w*1.7)*smoothstep(-.72,-.64,q.y)*(1.-smoothstep(-.27,-.22,q.y));
        float rings=0.;
        for(int j=0;j<3;++j) {
            float phase=fract(time*.11+float(j)/3.);
            rings+=line(r-(.82+phase*1.32),w*1.35)*sin(3.1415926*phase);
        }
        float orb=exp(-dot(q,q)*32.);
        float glow=.24*exp(-r*3.1);
        vec3 gold=vec3(1.,.66,.19);
        vec3 col=gold*(tine+bend+stem+rings*.75+glow)+vec3(1.,.93,.68)*orb*1.5;
        return vec4(col,saturate(tine+bend+stem+rings+orb+glow))*vData.w*(1.-smoothstep(1.9,2.24,r));
    }
    if(k==10) {
        // Rotating convection cells, cool spots and slow prominences.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        float disc=1.-smoothstep(.77-w,.77+w,r);
        float z=sqrt(max(0.,1.-min(1.,r*r/.5929)));
        float a=time*.085;
        vec3 q=vec3(p.x*cos(a)+z*sin(a),p.y,z*cos(a)-p.x*sin(a));
        float cells=dust(q*10.+vec3(0.,time*.16,0.));
        float spot=smoothstep(.25,.41,dust(q*3.1+12.));
        float limb=.48+.52*z;
        float hot=saturate((cells-.29)*2.6)*spot;
        vec3 surface=mix(vec3(.40,.012,.005),vec3(1.,.38,.085),hot)*limb;
        float ang=atan(p.y,p.x);
        float arc=line(r-(.83+.13*sin(5.*ang+time*.32)),w*1.7+.012)
                 *smoothstep(.45,.85,cos(3.*ang-time*.24));
        float corona=.42*exp(-abs(r-.77)*5.5);
        vec3 col=surface*disc+vec3(1.,.17,.025)*(corona+arc*.8);
        return vec4(col,saturate(disc+corona+arc))*vData.w*(1.-smoothstep(1.8,2.24,r));
    }
    if(k==11) {
        // A compact neutron star with opposing narrow jets and rotating beams.
        float r=length(p), w=clamp(fwidth(r),.009,.13);
        float tilt=.34+.12*sin(time*.22);
        vec2 q=vec2(p.x*cos(tilt)+p.y*sin(tilt),-p.x*sin(tilt)+p.y*cos(tilt));
        float core=1.-smoothstep(.23-w,.23+w,r);
        float jetWidth=.038+.065*abs(q.y);
        float jet=exp(-abs(q.x)/jetWidth)*smoothstep(.18,.40,abs(q.y))
                  *(1.-smoothstep(.65,2.12,abs(q.y)));
        jet*=.74+.26*cos(19.*q.y-time*1.1);
        float rings=0.;
        for(int j=0;j<3;++j) {
            float phase=fract(time*.12+float(j)/3.);
            float rr=length(q*vec2(.78,2.7));
            rings+=line(rr-(.45+phase*1.05),w*1.6)*sin(3.1415926*phase);
        }
        float sweep=pow(max(0.,cos(atan(q.y,q.x)-time*.42)),28.)*exp(-r*2.)*.35;
        float glow=.34*exp(-r*3.1);
        vec3 col=vec3(.16,.53,1.)*(jet+rings*.8+glow+sweep)+vec3(.72,.91,1.)*core*1.5;
        return vec4(col,saturate(core+jet+rings+glow+sweep))*vData.w*(1.-smoothstep(1.9,2.24,r));
    }
    if(k==12) {
        // A cluster of small meteors, each with a warm head and a tapered tail.
        float r=length(p), w=clamp(fwidth(r),.012,.14);
        vec2 q=vec2(dot(p,vec2(.84,-.54)),dot(p,vec2(.54,.84)));
        float heads=0., tails=0.;
        for(int j=0;j<7;++j) {
            float seed=float(j);
            float phase=fract(time*(.10+.007*seed)+seed*.618);
            float x=-1.7+phase*3.4;
            float y=(seed-3.)*.35+.10*sin(seed*7.);
            vec2 d=q-vec2(x,y);
            float fade=sin(3.1415926*phase);
            heads+=exp(-dot(d,d)/max(.008,w*w))*fade;
            float tail=exp(-abs(d.y)/(.032+w*.4))
                      *smoothstep(-.86,-.09,d.x)*(1.-smoothstep(-.03,.07,d.x));
            tails+=tail*fade;
        }
        vec3 col=vec3(1.,.22,.035)*tails+vec3(1.,.83,.50)*heads*1.6;
        return vec4(col,saturate(heads+tails*.75))*vData.w*(1.-smoothstep(1.9,2.24,r));
    }
    if(k==13) {
        // Uneven rocky limb with a slow rotating, cratered face.
        float r=length(p), a=atan(p.y,p.x), w=clamp(fwidth(r),.009,.13);
        float spin=time*.13;
        float edge=.69+.075*sin(5.*a+spin)+.046*sin(9.*a-spin*.7)+.028*cos(13.*a+spin);
        float mask=1.-smoothstep(edge-w,edge+w,r);
        float z=sqrt(max(0.,1.-min(1.,r*r/(edge*edge))));
        vec3 q=vec3(p.x*cos(spin)+z*sin(spin),p.y,z*cos(spin)-p.x*sin(spin));
        float rock=dust(q*9.);
        float facets=floor(rock*7.)/7.;
        float light=saturate(dot(vec3(p/max(edge,.1),z),vec3(-.55,.64,.52)));
        vec3 col=mix(vec3(.15,.12,.11),vec3(.65,.49,.34),facets)*(.30+.80*light)*mask;
        col+=vec3(.57,.46,.35)*line(r-edge,w*1.3)*.5;
        float halo=.12*exp(-abs(r-edge)*7.);
        col+=vec3(.44,.34,.27)*halo;
        return vec4(col,saturate(mask+halo))*vData.w*(1.-smoothstep(1.8,2.24,r));
    }
    vec3 colors[4]=vec3[4](vec3(.16,.89,1),vec3(.66,.44,1),vec3(1,.63,.16),vec3(1,.2,.53));
    vec3 c=colors[k];
    float r=length(p), angle=atan(p.y,p.x);
    float w=clamp(fwidth(r),.008,.18);
    float radius=.72+.035*sin(time*2.);
    if(k==3) radius=.81/(abs(cos(angle))+abs(sin(angle))+.001);
    float z=sqrt(saturate(1.-pow(r/radius,2.)));
    float light=saturate(dot(vec3(p/radius,z),vec3(-.52,.67,.46)));
    float mask=1.-smoothstep(radius-w,radius+w,r);
    float grain=sin(24.*p.y+4.*sin(p.x*3.+time*.3)+z*7.);
    vec3 col=c*(.15+.58*light+.09*grain+.45*pow(1.-z,3.))*mask;
    col+=vec3(1)*pow(light,14.)*.7*mask;
    col+=c*(.52*exp(-abs(r-radius)*5.)+.58*line(r-radius,w*1.8));
    float a=time*.34;
    if(k==0) {
        col+=c*line(r-1.,w*1.6)*.8;
        col+=vec3(.9)*line(length(p-vec2(cos(a),sin(a))),.12);
    } else if(k==1) {
        for(int j=0;j<2;j++) {
            float d=r-(.86+.072*(angle+3.14)+.15*float(j));
            col+=c*line(d,w*1.8)*(.55+.45*cos(angle*3.-time*2.+float(j)));
        }
        col+=vec3(.92)*line(p.y-.18*sin(p.x*9.+time*3.),.05+w)*line(p.x,.63);
    } else if(k==2) {
        vec2 q=vec2(.94*p.x+.34*p.y,-.34*p.x+.94*p.y);
        float ring=length(q*vec2(.7,2.7));
        col+=c*line(ring-1.,.05+w*2.)*(q.y<0. ? 1.:1.-mask);
        for(int j=-1;j<=1;++j) col+=vec3(1)*line(length(p-vec2(.24*float(j),.05)),.13+w);
    } else {
        col+=c*line(abs(p.x)+abs(p.y)-1.18,.035+w);
        col+=vec3(.98)*line(abs(p.x)+abs(p.y)-.31,.05+w);
    }
    col+=hit*c*(line(r-2.+hit,.11)+mask);
    return vec4(col,mask*.97)*vData.w;
}
`,
star: `    float v=float(gl_VertexID);
    float worldRadius=s.realm.w>0. ? s.realm.w : 392.;
    vec3 p=(vec3(hash(vec3(v,2,1)),hash(vec3(v,9,2)),hash(vec3(v,7,4)))-.5)*(2.*worldRadius+8.);
    vec3 q=p-s.eye.xyz;
    float z=dot(q,s.forward.xyz);
    float a=hash(vec3(v,55,8));

    gl_Position=vec4(dot(q,s.right.xyz)*s.info.y/s.info.x,dot(q,s.up.xyz),.37*z,.74*z);
    gl_PointSize=clamp((.8+2.5*pow(a,6.)+23./max(z,1.))*s.info.y/900.,1.,14.);
    brightness=length(p)<worldRadius+2. ? (.27+.72*a)*smoothstep(.1,2.,z) : 0.;
`
};
