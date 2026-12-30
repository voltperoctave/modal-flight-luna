'use strict';
const $=id=>document.getElementById(id), web=globalThis.FlightWeb, sky=$('sky');
document.body.classList.toggle('luna',!web);
const cosmos=new Orbital(sky), pilot=new Pilot(liveNote);
function fire(...args) {
  if(studio) return studio.fire(...args);
  const target=pilot.fire(...args);
  if(target) cosmos.shot?.(target);
  if(web && target?.kind===3) {
    const voice=$('track'); const i=voice.selectedIndex;
    voice.selectedIndex=web.banks?i-i%6+(i+1)%6:(i+1)%voice.options.length;
    web.voice(voice.selectedIndex); say('Morph · '+voice.selectedOptions[0].text);
  }
}
const keys=new Set(), held=new Map();
const pitchName=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1);
let session,luna,midi,releases=[],bindIndex=0,writing=false,reading=false;
let take=null,recording=false,replay=null,started=0,dirty=false,last=0,aim=null;
const say=s=>{ $('status').title=$('status').textContent=s };
const clock=f=>[Math.floor(f/2880000),Math.floor(f/48000)%60].map(n=>String(n).padStart(2,'0')).join(':');
const part=()=>Number($('source').value);
const matches=n=>part()===-1 || part()===n.source;
const output=()=>$('track').value;
function refresh() {
  $('preview').disabled=recording || !take?.frames || writing || reading;
  $('record').disabled=!!replay || writing || reading;
  $('source').disabled=recording || !!replay || writing || reading;
  $('open').disabled=recording || !!replay || writing || reading;
  $('commit').disabled=!take?.notes.length || (!output() && !studio?.hasRoutes()) || recording || !!replay || writing || reading;
  $('record').classList.toggle('active',recording);
  $('record').textContent=recording?'■ Stop':'● Record';
  $('preview').textContent=replay?'■ Stop':'▶ Replay';
  $('clock').textContent=clock(take?.frames||0);
}
function parts() {
  const count=new Array(13).fill(0);
  for(const n of take.notes) count[n.source]++;
  $('source').replaceChildren(new Option('All parts · '+take.notes.length,-1));
  count.forEach((n,i)=>{if(n) $('source').add(new Option(FlightData.names[i]+' · '+n,i))});
  refresh();
}
function off(key) {
  const h=held.get(key); if(!h) return;
  clearTimeout(h.timer); held.delete(key);
  midi.sendMidiNote(h.session,h.track,h.pitch,0,false).catch(()=>{});
}
function silence() {
  pilot.silence(); for(const k of held.keys()) off(k);
  web?.stop();
}
function sound(n) {
  $('note').textContent=pitchName(n.pitch);
  if(web) return web.play(n);
  const dest=studio.route(n);
  if(!session || !dest) { say('Select an instrument track to hear notes.'); return }
  const key=dest+'/'+n.pitch;
  off(key);
  const h={session:session.uid,track:dest,pitch:n.pitch};
  held.set(key,h);
  midi.sendMidiNote(h.session,h.track,n.pitch,n.velocity,true).catch(e=>say(e.message));
  h.timer=setTimeout(()=>off(key),Math.max(20,n.duration/48));
}
function liveNote(n) {
  if(recording) take.notes.push({...n,frame:Math.max(0,n.frame-started)});
  sound(n);
}
function stopReplay() {
  replay=null; silence(); refresh();
}
function replaceable() { return !dirty || confirm('Replace the recorded take? Save it first if you want to keep it.') }
$('record').onclick=()=>{
  if(recording) {
    recording=false;
    take.frames=Math.max(1,Math.round(pilot.frame)-started,(take.notes.at(-1)?.frame||0)+1);
    dirty=!!take.notes.length; parts(); say(take.notes.length+(take.notes.length===1?' note captured':' notes captured')); return;
  }
  if(studio?.stopped())return say('Start LUNA playback or disable transport sync');
  if(!replaceable()) return;
  take={frames:0,notes:[],poses:[]}; started=Math.round(pilot.frame);
  recording=true; parts(); say('Recording flight');
};
$('preview').onclick=()=>{
  if(replay) return stopReplay();
  silence(); replay={at:0,i:0}; refresh();
};
$('commit').onclick=async ()=>{
  const notes=take.notes.filter(matches).map(n=>({...n,duration:Math.max(1,Math.min(n.duration,take.frames-n.frame))}));
  if(web) { web.export(notes,take.frames); if(part()===-1) dirty=false; return }
  if(!session || writing || !notes.length) return;
  const target=session;
  writing=true; refresh();
  try {
    const at=AddOnLogic.startTick(target);
    const routes=studio.routes();
    const plan=await AddOnLogic.plan(target,routes,notes,at);
    if(session!==target || !await studio.review(target,plan,at) || session!==target) return;
    await AddOnLogic.commitMulti(target,routes,notes,at);
    if(target===session) { say(notes.length+' notes written · Undo in LUNA'); if(part()===-1) dirty=false }
  } catch(e) { say((e.completed?.length?e.completed.length+' tracks written · ':'')+e.message) }
  finally { writing=false; refresh() }
};
async function load(file) {
  if(!file || reading || writing || recording || replay || !replaceable()) return;
  reading=true; refresh();
  try {
    const imported=await FlightData.read(file);
    silence(); take=imported; dirty=false; parts();
    say(file.name+' · '+take.notes.length+' notes');
  } catch(e) { say(e.message) }
  finally { reading=false; refresh() }
}
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0])};
for(let n=24;n<=84;n++) $('root').add(new Option(pitchName(n),n));
flightScales.forEach((s,i)=>$('scale').add(new Option(s.name,i)));
$('root').value=pilot.root;
$('root').onchange=()=>pilot.root=Number($('root').value);
$('scale').onchange=()=>pilot.scale=Number($('scale').value);
$('auto').onclick=()=>{$('auto').setAttribute('aria-pressed',String(pilot.auto=!pilot.auto))};
$('reset').onclick=()=>{if(recording) $('record').click(); stopReplay(); if(studio) studio.engine.reset(); else pilot.reset()};
$('help').onclick=()=>{keys.clear(); $('guide').showModal()};
$('close').onclick=()=>$('guide').close();
$('track').onchange=()=>{if(!web?.banks)silence();web?.voice(Number(output())-1);studio?.tracks();refresh()};
function enableAudio(){
  if(web && web.state()!=='running') web.unlock().catch(e=>say('Audio could not start. '+e.message));
}
if(web) {
  // Touch activation can arrive on release instead of pointerdown.
  for(const event of ['pointerdown','pointerup','touchend','click']) document.addEventListener(event,e=>{
    // Keep the audition buttons in place until their own click has fired.
    if(e.target.closest?.('#start-sound,#test-sound'))return;
    if(event==='pointerdown' && e.pointerType==='touch')return;
    enableAudio();
  },true);
}
const flightKeys=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space','ShiftLeft','ShiftRight'];
if(!web) flightKeys.push('KeyL','Delete','Backspace');
window.addEventListener('keydown',e=>{
  if(!flightKeys.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.matches('select,input')) return;
  e.preventDefault(); enableAudio(); keys.add(e.code);
  if(studio && ['Delete','Backspace'].includes(e.code)) studio.clear();
  if(e.code==='Space' && !e.repeat) { if(replay) stopReplay(); else fire() }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function pause() {
  keys.clear(); aim=null; if(recording) $('record').click(); stopReplay();
}
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()});
sky.onpointerdown=e=>{
  if(replay) return;
  sky.focus(); sky.setPointerCapture(e.pointerId); aim={id:e.pointerId,x:e.clientX,y:e.clientY,d:0};
};
sky.onpointermove=e=>{
  if(aim?.id!==e.pointerId) return;
  const dx=e.clientX-aim.x,dy=e.clientY-aim.y;
  aim.d+=Math.hypot(dx,dy); aim.x=e.clientX; aim.y=e.clientY;
  pilot.look(dx*.005,-dy*.005);
};
sky.onpointerup=e=>{
  if(aim?.id!==e.pointerId) return;
  if(aim.d<6) fire((e.clientX-innerWidth/2)/innerHeight,(innerHeight/2-e.clientY)/innerHeight);
  aim=null;
};
sky.onpointercancel=()=>aim=null;
for(const [id,key] of [['thrust','KeyW'],['reverse','KeyS']]) {
  const b=$(id);
  b.onpointerdown=e=>{ b.setPointerCapture(e.pointerId); keys.add(key) };
  b.onlostpointercapture=()=>keys.delete(key);
}
$('fire').onclick=()=>{if(!replay) fire()};
const nativeMotion=window.webkit?.messageHandlers?.matter;
let tilt=false,centre=null,tiltX=0,tiltY=0;
$('tilt').onclick=async()=>{
  try {
    if(!nativeMotion && !window.DeviceOrientationEvent) throw Error('Motion controls unavailable');
    if(!nativeMotion && !tilt && DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission()!=='granted') throw Error('Motion access was declined');
    tilt=!tilt; nativeMotion?.postMessage({type:'motion',enabled:tilt}); centre=null; tiltX=tiltY=0; $('tilt').setAttribute('aria-pressed',String(tilt));
  } catch(e) { say(e.message) }
};
window.addEventListener(nativeMotion?'flightmotion':'deviceorientation',e=>{
  if(!tilt || e.beta==null || e.gamma==null) return;
  if(!centre) centre=[e.gamma,e.beta];
  const angle=(screen.orientation?.angle || window.orientation || 0)*Math.PI/180;
  const a=e.gamma-centre[0], b=e.beta-centre[1];
  tiltX=(a*Math.cos(angle)+b*Math.sin(angle))/28;
  tiltY=(a*Math.sin(angle)-b*Math.cos(angle))/28;
});
const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
const stick=v=>Math.abs(v)>.14?v:0;
let trigger=false,loopTrigger=false;
function draw(now) {
  requestAnimationFrame(draw);
  const dt=Math.min(.1,(now-(last||now))/1000); last=now;
  let pose=pilot.pose;
  if(replay) {
    replay.at+=dt*48000;
    while(replay.i<take.notes.length && take.notes[replay.i].frame<=replay.at) {
      const n=take.notes[replay.i++]; if(matches(n)) sound(n);
    }
    pose=FlightData.poseAt(take.poses,replay.at)?.values || pose;
    $('clock').textContent=clock(replay.at);
    if(replay.at>=take.frames) stopReplay();
  } else if(!document.querySelector('dialog[open]') && !document.hidden && (studio || nativeMotion || document.hasFocus())) {
    let pad;
    try {if(document.hasFocus())pad=navigator.getGamepads?.()?.[0]} catch {} // Some embedded pages deny gamepad access.
    const a=pad?.axes||[];
    const down=!!pad?.buttons[7]?.pressed;
    const loop=!!pad?.buttons[6]?.pressed;
    if(studio && loop && !loopTrigger) studio.fire(0,0,true);
    else if(down && !trigger) fire();
    loopTrigger=loop;
    trigger=down;
    (studio||pilot).step(dt,{thrust:axis('KeyW','KeyS')-stick(a[1]),strafe:axis('KeyD','KeyA')+stick(a[0]),
      lift:axis('KeyE','KeyQ'),yaw:axis('ArrowRight','ArrowLeft')+stick(a[2])+tiltX,
      pitch:axis('ArrowUp','ArrowDown')-stick(a[3])+tiltY,boost:keys.has('ShiftLeft') || keys.has('ShiftRight') || pad?.buttons[5]?.pressed});
    if(recording) {
      take.frames=Math.round(pilot.frame)-started;
      if(!take.poses.length || take.frames-take.poses.at(-1).frame>=800) take.poses.push({frame:take.frames,values:pose.slice()});
      $('clock').textContent=clock(take.frames);
      if(take.frames>=1800*48000) $('record').click();
    }
  }
  if($('scale').value!=pilot.scale) $('scale').value=pilot.scale;
  if($('root').value!=pilot.root) $('root').value=pilot.root;
  $('speed').textContent=Math.hypot(pose[3],pose[4],pose[5]).toFixed(1)+' m/s';
  $('bpm').textContent=Math.round(pilot.bpm)+' BPM';
  web?.scene?.(pilot,pose,now,document.hasFocus() && !document.hidden && (!replay || part()===-1));
  cosmos.draw(pose,now/1000,pilot.targets,pose[15]);
}
$('note').textContent=pitchName(pilot.root);
requestAnimationFrame(draw);
function destinations() {
  const old=output();
  const tracks=session?AddOnLogic.tracks(session):[];
  $('track').replaceChildren(new Option(tracks.length?'Choose instrument':'No instrument track',''));
  for(const t of tracks) $('track').add(new Option(t.name,t.id));
  if(tracks.some(t=>t.id===old)) $('track').value=old;
  studio?.tracks();
  refresh();
}
async function bindSession() {
  const token=++bindIndex;
  for(const u of releases) u(); releases=[];
  pause(); studio.unbind(); session=null; destinations();
  const s=luna.sessions.current();
  if(!s) {say('Open a LUNA session');return}
  await s.ready();
  if(token!==bindIndex) return;
  session=s; say(s.name.value || 'Drop a .flight file'); destinations();
  const tempo=()=>{pilot.bpm=AddOnLogic.bpm(s)||80};
  tempo(); studio.bind(s);
  releases.push(s.transport.location.onChange(tempo),s.tracks.onChange(destinations));
  let names=[];
  const watchNames=()=>{
    for(const release of names)release();
    names=s.visibleTracks.map(t=>t.name.onChange(destinations));
  };
  watchNames();releases.push(s.tracks.onChange(watchNames),()=>names.forEach(fn=>fn()));
}
async function connect() {
  try {
    luna=await Luna.connect();
    midi=new Luna.SendMidi(luna); Luna.bindShortcuts(luna);
    await luna.sessions.ready();
    luna.sessions.focused.onChange(bindSession);
    luna.sessions.items.onChange(bindSession);
    luna.status.onChange(()=>{if(luna.status.value==='disconnected') {pause();say('Reconnecting to LUNA…')}});
    await bindSession();
  } catch(e) {
    say(e instanceof Luna.NotRunning?'Waiting for LUNA · Drop a .flight file':e.message);
    if(!luna) setTimeout(connect,2500);
  }
}
const studio=web?null:new FlightStudio();
if(web) {
  if(nativeMotion) document.body.classList.add('handheld');
  $('track').replaceChildren(...web.names.map((name,i)=>new Option(name,i+1)));
  $('track').setAttribute('aria-label','Voice');
  $('commit').textContent='Export MIDI';
  $('routing').textContent='Choose a voice, record a pass or open a .flight file from the Mac, then export all notes or a single part as MIDI.';
  say('Tap a planet to play · Drag to steer'); refresh();
} else connect();
