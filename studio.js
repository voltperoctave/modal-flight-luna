'use strict';
class FlightStudio {
  constructor(){
    const e=this.engine=new FlightPerformance(pilot,liveNote);
    this.stripReleases=[];this.mapping={}; this.events=[]; this.pings=new Map();
    e.onHit=t=>{cosmos.shot(t);this.pings.set(t.id,e.beat)};
    this.lastNodes=new Map();
    e.onNode=(id,group)=>{this.lastNodes.set(group,id);e.onHit(pilot.targets[id])};
    e.onPortal=i=>say('Universe '+(i+1)+' · '+flightScales[pilot.scale].name);
    cosmos.overlay=(c,points)=>this.paint(c,points);
    document.body.insertAdjacentHTML('beforeend',`
      <div id="modes"><button id="free" aria-pressed="true">Free Flight</button><button id="observatory" aria-pressed="false">Observatory</button><small id="syncState"></small></div>
      <div id="tools"><button id="loops" aria-pressed="false">↻ 0 / 16</button><button id="studioBtn" aria-expanded="false">Studio ☰</button></div>
      <aside id="studio" hidden>
        <nav><button data-tab="play">Flight</button><button data-tab="parts">Routing</button><button data-tab="mix">Mix</button><button id="dismiss" aria-label="Close studio">×</button></nav>
        <section id="play">
          <label>Sync to transport<input id="sync" type="checkbox"></label>
          <label>Follow chord ruler<input id="follow" type="checkbox"></label>
          <h3>Free Flight</h3><div id="motion"></div>
          <h3>Observatory</h3><div id="generative"></div>
          <h3>Celestial voices</h3><div id="voices"></div>
          <h3>Loop interval · beats</h3><div id="grids"></div>
          <p>Hold L and fire to loop. Fire again to release. A phrase finishes before repeating.</p>
          <button id="clearLoops">Clear loops</button> <button id="jump">New universe</button>
        </section>
        <section id="parts" hidden><p>Choose a main instrument above. Assign any part to a different track for live play, replay and MIDI writes.</p>
          <button id="newTrack">+ Instrument track</button>
          <p>Load Modal Flight AU or another instrument in the LUNA mixer to hear it.</p><div id="routes"></div></section>
        <section id="mix" hidden><button id="reload">Refresh strip</button><div id="strip"></div></section>
        <p id="feedback" role="status"></p>
      </aside>
      <dialog id="review"><h2>Write MIDI</h2><div id="summary"></div><form method="dialog"><button value="cancel">Cancel</button> <button value="write">Write clips</button></form></dialog>`);
    $('routing').textContent='Load an instrument on a LUNA track and select it above. Studio → Routing splits parts across tracks. Record or open a .flight file and review the tracks before writing. Use an empty range.';
    $('close').insertAdjacentHTML('beforebegin','<p>Hold L while firing or use the left trigger to loop. Fire normally to remove a loop. Delete clears all. Reset, changing mode and entering a new universe clear loops. Transport sync pauses generation when LUNA stops.</p>');
    $('status').setAttribute('title',$('status').textContent);
    for(const mode of ['free','observatory']) $(mode).onclick=()=>{
      if(e.mode!==mode) {silence();e.setMode(mode)}
      for(const id of ['free','observatory']) $(id).setAttribute('aria-pressed',id===mode);
      $('auto').disabled=mode==='observatory'; sky.focus();
    };
    $('loops').onclick=()=>{this.armed=!this.armed;$('loops').setAttribute('aria-pressed',!!this.armed)};
    $('loops').title='Toggle loop capture · L + click · Delete clears all';
    $('clearLoops').onclick=()=>this.clear();
    $('jump').onclick=()=>{silence();e.portal()};
    $('studioBtn').onclick=()=>this.open($('studio').hidden);
    $('dismiss').onclick=()=>this.open(false);
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape' && !document.querySelector('dialog[open]'))this.open(false)});
    for(const b of document.querySelectorAll('[data-tab]')) b.onclick=()=>this.tab(b.dataset.tab);
    this.tab('play');
    this.select('motion','Flight rate',[.125,.25,.5,1,2,4],.5,v=>e.setRate(v),v=>v+'×'); e.setRate(.5);
    this.range('generative','Note density',35,v=>e.setDensity(v/100));
    this.range('generative','Celestial influence',45,v=>e.setInfluence(v/100));
    this.select('voices','Red dwarf octave',[-1,-2,-3],-2,v=>e.setDwarfOctaves(-v));
    this.select('voices','Pulsar octave',[2,1,0,-1,-2],0,v=>e.setPulsarOctave(v));
    for(const [k,name] of Object.entries({0:'Notes',1:'Melodies',2:'Chords',5:'Constellations',10:'Red dwarfs',11:'Pulsars',13:'Asteroids'}))
      this.select('grids',name,[.25,.5,1,2,4,8,16,32,64],e.grids[k],v=>e.setLoopGrid(+k,v));
    $('reload').onclick=()=>this.mix();
    $('newTrack').onclick=async()=>{
      const s=session;if(!s) return;
      $('newTrack').disabled=true;
      try {
        const t=await AddOnLogic.createTrack(s,'Modal Flight');
        if(s!==session)return;
        destinations();$('track').value=t.id;$('track').onchange();
        this.message('Load an instrument on '+t.name+' in LUNA.');
      }catch(err){this.message(err.message)}
      finally{$('newTrack').disabled=!session}
    };
  }
  open(on){
    $('studio').hidden=!on;$('studioBtn').setAttribute('aria-expanded',on);
    if(!on)sky.focus();else if(!$('mix').hidden)this.mix();
  }
  tab(id){
    for(const b of document.querySelectorAll('[data-tab]')){
      $(b.dataset.tab).hidden=b.dataset.tab!==id;b.setAttribute('aria-pressed',b.dataset.tab===id);
    }
    this.message('');if(id==='mix')this.mix();
  }
  message(msg){$('feedback').textContent=msg}
  select(parent,name,values,initial,set,format=String){
    const label=document.createElement('label'),sel=document.createElement('select');
    label.append(name,sel);$(parent).append(label);
    for(const v of values)sel.add(new Option(format(v),v));
    sel.value=initial;sel.onchange=()=>set(+sel.value);
  }
  range(parent,name,value,set,min=0,max=100,step=1,unit='%'){
    const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step,value});
    input.oninput=()=>out.textContent=input.value+unit;input.oninput();
    input.onchange=()=>Promise.resolve(set(+input.value)).catch(err=>this.message(err.message));
    label.append(name,input,out);$(parent).append(label);return input;
  }
  unbind(){
    this.mapping={};this.events=[];this.anchor=null;this.engine.setChord(null);
    this.engine.reset();this.pings.clear();this.chord=null;
    if($('review').open)$('review').close('cancel');
  }
  bind(s){
    const chords=()=>{if(session===s)this.events=AddOnLogic.chords(s)};
    const list=s.musical.chords;
    list.load().then(chords).catch(err=>say(err.message));
    let listeners=[];
    const watch=()=>{
      for(const fn of listeners)fn();
      listeners=list.items.flatMap(c=>[c.location.onChange(chords),c.name.onChange(chords)]);
      chords();
    };
    watch();releases.push(list.onChange(watch),()=>listeners.forEach(fn=>fn()));
    this.anchor=null;
  }
  tracks(){
    const tracks=session?AddOnLogic.tracks(session):[];
    $('newTrack').disabled=!session;$('routes').replaceChildren();
    FlightData.names.forEach((name,i)=>{
      const label=document.createElement('label'),sel=document.createElement('select');
      sel.add(new Option('Main',''));
      for(const t of tracks)sel.add(new Option(t.name,t.id));
      if(this.mapping[i] && !tracks.some(t=>t.id===this.mapping[i]))delete this.mapping[i];
      sel.value=this.mapping[i]||'';
      sel.onchange=()=>{silence();this.mapping[i]=sel.value;refresh()};
      label.append(name,sel);$('routes').append(label);
    });
    if(!$('mix').hidden)this.mix();
  }
  hasRoutes(){return Object.values(this.mapping).some(Boolean)}
  routes(){return {...this.mapping,'*':output()}}
  route(n){return this.mapping[n.source]||output()}
  review(s,plan,tick){
    const box=$('review'),pos=s.musical.timeline.barBeat(tick);
    box.querySelector('h2').textContent='Write MIDI';box.querySelector('[value=write]').textContent='Write clips';
    box.returnValue='cancel';$('summary').replaceChildren();
    const line=text=>{const p=document.createElement('p');p.textContent=text;$('summary').append(p)};
    line('Bar '+pos.bar+' · Beat '+pos.beat);
    for(const part of plan)line(AddOnLogic.track(s,part.trackId).name.value+' — '+part.notes.length+(part.notes.length===1?' note':' notes'));
    line('One clip per track. Undo each clip separately in LUNA.');
    box.showModal();return new Promise(resolve=>box.onclose=()=>resolve(box.returnValue==='write'));
  }
  fire(x=0,y=0,loop=this.armed||keys.has('KeyL')){
    if(this.stopped())return say('Start LUNA playback or disable transport sync');
    const e=this.engine,before=e.loops.length,t=e.fire(x,y,{loop});
    if(loop && before===e.loops.length)say(before===16?'All 16 loops are in use':'Aim at a loopable object');
    return t;
  }
  clear(){this.engine.clearLoops();say('Loops cleared')}
  stopped(){return $('sync').checked && !session?.transport.playing.value}
  step(dt,input){
    const e=this.engine;
    let tick=0,beat,active=null;
    if(session){
      const t=AddOnLogic.transport(session),now=performance.now();
      if(!this.anchor || this.anchor.tick!==t.tick || this.anchor.playing!==t.playing)
        this.anchor={tick:t.tick,playing:t.playing,now};
      tick=t.tick;
      if(t.playing){
        tick=session.musical.timeline.tickAtSeconds(t.seconds+Math.min(.5,(now-this.anchor.now)/1000));
        if($('sync').checked)beat=tick/Luna.TICKS_PER_BEAT;
      }
      if($('follow').checked)active=AddOnLogic.chordAt(this.events,tick);
    }
    if(active!==this.chord){this.chord=active;e.setChord(AddOnLogic.tones(active?.parsed))}
    const stopped=this.stopped();
    if(!stopped)e.step(dt,input,beat);
    else {if(!this.wasStopped){silence();if(recording)$('record').click()} e.hostBeat=null}
    this.wasStopped=stopped;
    const state=[stopped?'Transport stopped':beat!=null?'In sync':'',active?(e.chord?active.name:'Scale · '+active.name):''].filter(Boolean).join('  /  ');
    if($('syncState').textContent!==state)$('syncState').textContent=state;
    const text='↻ '+e.loops.length+' / 16';
    if($('loops').textContent!==text)$('loops').textContent=text;
  }
  paint(c,points){
    const e=this.engine;if(replay)return;
    c.save();c.lineWidth=1.6;c.shadowBlur=10;c.shadowColor='#81eaff';
    for(const n of e.pending){
      if(n.node==null || n.beat-e.beat>.5)continue;
      const prev=this.lastNodes?.get(n.targetId);
      const a=points.find(p=>p.t.id===prev),b=points.find(p=>p.t.id===n.node);
      if(!a||!b)continue;
      const f=Math.max(0,Math.min(1,1-2*(n.beat-e.beat)));
      c.strokeStyle='#ffca87';c.beginPath();c.moveTo(a.X,a.Y);
      c.lineTo(a.X+(b.X-a.X)*f,a.Y+(b.Y-a.Y)*f);c.stroke();
    }
    for(const {t,X,Y,dist} of points){
      const age=e.beat-this.pings.get(t.id),loop=e.loops.some(l=>l.id===t.id);
      if(!loop && !(age>=0 && age<1)) continue;
      c.strokeStyle=loop?'#ffbb72':'#89ffff';c.globalAlpha=loop?.86:1-age;
      c.beginPath();c.arc(X,Y,Math.max(9,innerHeight*t.radius/dist)+4+(loop?2*Math.sin(6*e.beat):age*18),0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  async mix(){
    this.stripReleases.splice(0).forEach(fn=>fn());
    const s=session,id=output(),rev=this.mixRev=(this.mixRev||0)+1;
    const strip=$('strip');strip.replaceChildren();
    if(!s||!id)return this.message('Choose the main instrument above.');
    this.message('Loading strip…');
    try{
      const track=AddOnLogic.track(s,id);await track.loadStrip();
      if(rev!==this.mixRev)return;
      const title=text=>{const h=document.createElement('h3');h.textContent=text;strip.append(h)};
      title(track.name.value);this.message('');
      const controls=[track.gain,...track.main.pans];
      controls.forEach((ctrl,i)=>{
        const name=i===0?'Gain':controls.length===2?'Pan':i===1?'Pan L':'Pan R';
        const slider=this.range('strip',name,ctrl.real.value,async value=>{
          if(s!==session || s.readOnly.value || AddOnLogic.track(s,id)!==track)throw Error('Track unavailable');
          await ctrl.real.set(value);
        },i?-1:-144,i?1:12,i?.01:.1,i?'':' dB');
        this.stripReleases.push(ctrl.real.onChange(()=>{
          slider.value=ctrl.real.value;slider.oninput();
        }));
      });
      title('Motion automation');
      const note=document.createElement('p');
      note.textContent='Map recorded heading to one pan lane or an exposed effect parameter. Writes at the playhead to an empty lane only.';
      strip.append(note);
      const slots=await AddOnLogic.pluginInfo(s,id);if(rev!==this.mixRev)return;
      const destinations=track.main.pans.map((ctrl,i)=>({name:track.main.stereo?['Pan L','Pan R'][i]:'Pan',ctrl}));
      for(const slot of slots)for(const p of slot.params)
        if(Number.isFinite(p.normalized))destinations.push({name:slot.name+' / '+p.name,slot,p});
      const sel=document.createElement('select');sel.setAttribute('aria-label','Motion destination');
      destinations.forEach((d,i)=>sel.add(new Option(d.name,i)));
      const button=document.createElement('button');button.textContent='Write motion';
      const parameter=document.createElement('div');parameter.id='parameter';
      strip.append(sel,parameter,button);
      sel.onchange=()=>{
        parameter.replaceChildren();const {slot,p}=destinations[+sel.value];
        if(p)this.range('parameter','Value',Math.round(p.normalized*100),async value=>{
          if(session===s)p.normalized=await AddOnLogic.setPluginControl(s,id,slot.slotId,p.id,value/100,slot.pluginId);
        });
      };
      button.onclick=async()=>{
        if(!take?.poses?.length || recording || replay || writing)return this.message('Record or open a flight with movement first.');
        if(session!==s || s.readOnly.value || s.transport.playing.value)return this.message('Stop transport and select a writable session first.');
        const dest=destinations[+sel.value],start=AddOnLogic.startTick(s);
        const points=AddOnLogic.motion(s,take.poses,start,!!dest.p);
        if(!points.length)return this.message('No movement data available.');
        writing=true;refresh();button.disabled=true;
        try{
          if(!await this.confirmMotion(dest.name,track.name.value,points.length+1) || session!==s)return;
          if(s.transport.playing.value || s.readOnly.value || AddOnLogic.track(s,id)!==track)throw Error('Track or transport changed. Stop and try again.');
          const end=Math.round(s.musical.timeline.tickAtSeconds(s.musical.timeline.seconds(start)+take.frames/48000));
          const initial=dest.p?dest.p.normalized:dest.ctrl.real.value;
          if(Number.isFinite(initial))points.push({tick:Math.max(end,points.at(-1).tick+1),value:initial});
          if(dest.p)await AddOnLogic.writePluginAutomation(s,id,dest.slot.slotId,dest.p.id,points,dest.slot.pluginId);
          else {
            const lane=dest.ctrl.automation;await lane.load();
            if(lane.breakpoints.length)throw Error('Automation lane already contains points');
            await lane.insert(points);
          }
          this.message('Motion written · Undo in LUNA');
        }catch(err){this.message(err.message)}
        finally{writing=false;refresh();button.disabled=false}
      };
    }catch(err){if(rev===this.mixRev)this.message(err.message)}
  }
  confirmMotion(name,track,count){
    const box=$('review');box.returnValue='cancel';
    box.querySelector('h2').textContent='Write motion';
    box.querySelector('[value=write]').textContent='Write automation';
    $('summary').textContent=track+' · '+name+' · '+count+' points at the playhead';
    box.showModal();return new Promise(resolve=>box.onclose=()=>resolve(box.returnValue==='write'));
  }
}
