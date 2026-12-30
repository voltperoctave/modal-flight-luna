// Session operations for Modal Flight. Ticks are absolute session ticks.
// No audio or credentials are handled by this layer.
const AddOnLogic = {
  tones(chord) {
    if(!chord)return null;
    const pc=name=>{
      const match=/^([A-G])([#b♯♭]?)$/.exec(name);
      if(!match)return null;
      return ({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[match[1]]+({'#':1,'♯':1,b:-1,'♭':-1}[match[2]]||0);
    };
    const root=pc(chord.root), type=chord.type||'';
    const intervals={'':[0,4,7],maj:[0,4,7],m:[0,3,7],min:[0,3,7],dim:[0,3,6],aug:[0,4,8],
      sus2:[0,2,7],sus4:[0,5,7],6:[0,4,7,9],m6:[0,3,7,9],7:[0,4,7,10],maj7:[0,4,7,11],
      m7:[0,3,7,10],min7:[0,3,7,10],dim7:[0,3,6,9],m7b5:[0,3,6,10],
      add9:[0,4,7,14],9:[0,4,7,10,14],m9:[0,3,7,10,14],maj9:[0,4,7,11,14]}[type];
    if(root===null || !Array.isArray(intervals))return null;
    const notes=intervals.map(v=>v+root),bass=pc(chord.bass);
    if(bass!==null)notes.push(bass);
    return [...new Set(notes.map(v=>(v+12)%12))];
  },
  motion(session,poses,start,normalized) {
    const timeline=session.musical.timeline,origin=timeline.seconds(start);
    const step=Math.max(1,Math.ceil(poses.length/1000)),points=[];
    for(let i=0;i<poses.length;i+=step){
      const {frame,values:v}=poses[i];
      const x=Math.max(-1,Math.min(1,-2*(v[6]*v[8]+v[9]*v[7])));
      const tick=Math.round(timeline.tickAtSeconds(origin+frame/48000));
      if(!Number.isSafeInteger(tick)||tick<0||!Number.isFinite(x))throw Error('Invalid flight pose');
      if(!points.length||tick>points.at(-1).tick)points.push({tick,value:normalized ? .5+.45*x : (.9*x || 0)});
    }
    return points;
  },
  tracks(session) {
    return session.visibleTracks
      .filter(t => ['instrument', 'midi_matrix'].includes(t.trackType.value))
      .map(t => ({ id: t.id, name: t.name.value ?? t.id }));
  },
  startTick(session) {
    return Math.max(0, Math.round(session.transport.tick ?? 0));
  },
  bpm(session) {
    return session.musical.timeline.tempoAt(AddOnLogic.startTick(session));
  },
  transport(session) {
    return {playing: session.transport.playing?.value === true,
      tick: AddOnLogic.startTick(session), seconds: session.transport.seconds,
      bpm: AddOnLogic.bpm(session)};
  },
  chords(session) {
    return (session.musical.chords?.sorted || []).map(c => ({
      tick: c.location.value, name: c.name.value, parsed: c.parsed || null
    })).filter(c => Number.isSafeInteger(c.tick) && c.tick >= 0)
      .sort((a,b) => a.tick-b.tick);
  },
  chordAt(chords, tick) {
    let found = null;
    for (const chord of chords) {
      if (chord.tick > tick) break;
      found = chord;
    }
    return found;
  },
  async writeChords(session, chords) {
    if (session.readOnly.value) throw Error('Session is read-only');
    if (!chords.length || chords.some(c => !Number.isSafeInteger(c.tick) || c.tick < 0 ||
      typeof c.name !== 'string' || !c.name.trim() || c.name.length > 64)) throw Error('Invalid chords');
    const sorted = chords.map(c => ({tick:c.tick, name:c.name.trim()})).sort((a,b)=>a.tick-b.tick);
    if (new Set(sorted.map(c=>c.tick)).size !== sorted.length) throw Error('Duplicate chord positions');
    const existing=AddOnLogic.chords(session);
    if (existing.some(c=>c.tick >= sorted[0].tick && c.tick <= sorted.at(-1).tick))
      throw Error('Chord ruler overlaps existing chords');
    await session.musical.setChords(sorted);
    // The SDK subscribes to chord changes. Wait for the actual ruler data.
    await session.musical.chords.load();
    const actual=AddOnLogic.chords(session);
    if (sorted.some(c=>!actual.some(a=>a.tick===c.tick && a.name===c.name)))
      throw Error('Chord write could not be verified. Check the ruler before retrying.');
    return actual;
  },
  track(session, id) {
    const track = session.tracks.items.find(t => t.id === id);
    if (!track || !AddOnLogic.tracks(session).some(t => t.id === id)) throw Error('Choose an instrument or MIDI track');
    return track;
  },
  batches(session, notes, startTick) {
    if (!Number.isSafeInteger(startTick) || startTick < 0) throw Error('Invalid start tick');
    const timeline = session.musical.timeline;
    const origin = timeline.seconds(startTick);
    if (!Array.isArray(notes) || !notes.length) throw Error('No notes to commit');
    return notes.map(n => {
      if (!Number.isSafeInteger(n.frame) || n.frame < 0 || !Number.isFinite(n.duration) || n.duration <= 0 ||
          !Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127 ||
          !Number.isInteger(n.velocity) || n.velocity < 1 || n.velocity > 127) throw Error('Invalid MIDI event');
      const start = Math.round(timeline.tickAtSeconds(origin + n.frame / 48000));
      const stop = Math.max(start + 1, Math.round(timeline.tickAtSeconds(origin + (n.frame + n.duration) / 48000)));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(stop) || start < 0 || stop <= start)
        throw Error('Invalid MIDI time');
      return {pitch:n.pitch, velocity:n.velocity, startTick:start, stopTick:stop};
    }).sort((a,b)=>a.startTick-b.startTick);
  },
  async preflight(session, trackId, batch) {
    if (session.readOnly.value) throw Error('Session is read-only');
    const track=AddOnLogic.track(session,trackId);
    if (track.frozen?.value) throw Error('Track is frozen');
    const lane=session.playlistFor(track);
    if (!lane) throw Error('Track has no active playlist');
    await lane.clips.load();
    const end=batch.reduce((max,n)=>Math.max(max,n.stopTick),0);
    if (lane.clips.items.some(c=>c.start.value < end && c.stop.value > batch[0].startTick))
      throw Error('Destination overlaps an existing clip. Choose an empty range.');
    return lane;
  },
  async commit(session, trackId, notes, startTick) {
    const batch=AddOnLogic.batches(session,notes,startTick);
    const lane=await AddOnLogic.preflight(session,trackId,batch);
    return await lane.createNotes(batch);
  },
  async plan(session, routes, notes, startTick) {
    if (!routes || typeof routes !== 'object') throw Error('Choose destination tracks');
    const grouped=new Map();
    for (const n of notes) {
      const id=routes[n.source] || routes['*'];
      if (!id) throw Error('Choose a destination for every source');
      if (!grouped.has(id)) grouped.set(id,[]);
      grouped.get(id).push(n);
    }
    if (!grouped.size) throw Error('No notes to commit');
    const plan=[];
    for (const [trackId, part] of grouped) {
      const batch=AddOnLogic.batches(session,part,startTick);
      await AddOnLogic.preflight(session,trackId,batch);
      plan.push({trackId,notes:batch});
    }
    return plan;
  },
  async commitMulti(session, routes, notes, startTick) {
    const plan=await AddOnLogic.plan(session,routes,notes,startTick);
    const completed=[];
    try {
      for (const part of plan) {
        // Check again immediately before each write in case the session changed.
        const lane=await AddOnLogic.preflight(session,part.trackId,part.notes);
        const result=await lane.createNotes(part.notes);
        if (!result?.clip || !Array.isArray(result.notes) || result.notes.length !== part.notes.length) {
          const error=Error('LUNA could not verify the written notes. Check the destination before retrying.');
          error.mayHaveWritten=true;
          throw error;
        }
        const clipStart=result.clip.start?.value;
        const actual=result.notes.map(n=>({pitch:n.pitch,startTick:n.startTick+clipStart,
          stopTick:n.stopTick+clipStart,velocity:n.velocity}));
        const expected=part.notes.slice();
        const verified=Number.isFinite(clipStart) && actual.every(n=>{
          const index=expected.findIndex(e=>e.pitch===n.pitch && e.velocity===n.velocity &&
            Math.abs(e.startTick-n.startTick)<=1 && Math.abs(e.stopTick-n.stopTick)<=1);
          if(index<0) return false;
          expected.splice(index,1);
          return true;
        });
        if (!verified || expected.length) {
          const error=Error('LUNA note readback differed. Check the destination before retrying.');
          error.mayHaveWritten=true;
          throw error;
        }
        completed.push({trackId:part.trackId,clipId:result.clip.id ?? result.clip.uid?.value,count:result.notes.length});
      }
      return completed;
    } catch(error) {
      error.completed=completed;
      throw error;
    }
  },
  async createTrack(session,name) {
    if (session.readOnly.value) throw Error('Session is read-only');
    if (typeof name !== 'string' || !name.trim() || name.length>100) throw Error('Invalid track name');
    const before=new Set(session.tracks.items.map(t=>t.id));
    await session.newTrack({name:name.trim(),trackType:'instrument',stemFormat:'stereo',makeNameUnique:true});
    await session.tracks.reload();
    const added=session.tracks.items.filter(t=>!before.has(t.id) && t.trackType.value==='instrument');
    if (added.length!==1) throw Error('Track created but could not be identified. Check LUNA.');
    return {id:added[0].id,name:added[0].name.value ?? added[0].id};
  },
  async pluginInfo(session,trackId) {
    const track=AddOnLogic.track(session,trackId);
    await track.loadStrip();
    await track.effects.load();
    const info=[];
    for (const slot of track.loadedEffects) {
      await slot.controls.load();
      info.push({slotId:slot.id, pluginId:slot.pluginId.value, name:slot.pluginName.value || slot.pluginId.value,
        loaded:slot.loaded.value === true, params:slot.params.map(p=>({
          id:p.id,name:p.name.value,normalized:p.normalized.value,display:p.display.value
        }))});
    }
    return info;
  },
  async setPluginControl(session,trackId,slotId,paramId,normalized,pluginId) {
    if (session.readOnly.value) throw Error('Session is read-only');
    if (!Number.isFinite(normalized) || normalized<0 || normalized>1) throw Error('Invalid parameter value');
    const track=AddOnLogic.track(session,trackId);
    await track.effects.load();
    const slot=track.loadedEffects.find(s=>s.id===slotId);
    if (!slot || (pluginId && slot.pluginId.value!==pluginId)) throw Error('Plugin changed. Refresh the strip.');
    await slot.controls.load();
    const param=slot.params.find(p=>p.id===paramId);
    if (!param) throw Error('Plugin parameter is no longer available');
    await param.normalized.set(normalized);
    return param.normalized.value;
  },
  async writePluginAutomation(session,trackId,slotId,paramId,points,pluginId) {
    if (session.readOnly.value) throw Error('Session is read-only');
    // Automation uses the SDK's engine-native value, which may differ from normalized.
    if (!Array.isArray(points) || !points.length || points.some(p=>
      !Number.isSafeInteger(p.tick) || p.tick<0 || !Number.isFinite(p.value)) ||
      new Set(points.map(p=>p.tick)).size!==points.length)
      throw Error('Invalid automation points');
    const track=AddOnLogic.track(session,trackId);
    await track.effects.load();
    const slot=track.loadedEffects.find(s=>s.id===slotId);
    if (!slot || (pluginId && slot.pluginId.value!==pluginId)) throw Error('Plugin changed. Refresh the strip.');
    await slot.controls.load();
    const param=slot.params.find(p=>p.id===paramId);
    if (!param || !param.automatable.value) throw Error('Parameter does not support automation');
    const lane=param.automation;
    await lane.load();
    if (lane.breakpoints.length) throw Error('Automation lane already contains points');
    return await lane.insert(points.slice().sort((a,b)=>a.tick-b.tick));
  },
  async setMixer(session,trackId,{gain,pan}={}) {
    if (session.readOnly.value) throw Error('Session is read-only');
    const track=AddOnLogic.track(session,trackId);
    if ((gain!==undefined && (!Number.isFinite(gain) || gain < -144 || gain > 12)) ||
        (pan!==undefined && (!Number.isFinite(pan) || pan < -1 || pan > 1))) throw Error('Invalid mixer value');
    await track.loadStrip();
    if (gain!==undefined) await track.gain.real.set(gain);
    if (pan!==undefined) await track.pan.real.set(pan);
    return {gain:track.gain.real.value,pan:track.pan.real.value};
  }
};
globalThis.AddOnLogic = AddOnLogic;
