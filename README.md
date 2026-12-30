# Modal Flight for LUNA

**EventField Audio · 0.2.1 beta · LUNA 3.1.1 or later**

Fly through a musical universe and turn your route into editable MIDI. Give a red dwarf the bass part, send a constellation to a piano and let a pulsar play percussion. Switch to Observatory to hear the scene evolve on its own.

[Download the LUNA add-on](https://www.eventfieldaudio.com/wp-content/uploads/2026/12/Modal-Flight-LUNA-0.2.1-Beta.zip) · [Modal Flight at EventField Audio](https://www.eventfieldaudio.com/modal-flight/)

![Free Flight with a star field, planets and the LUNA recording controls](docs/flight.png)

## Your first flight

1. Unzip the download and open the .lunaaddon file in LUNA.
2. Load a software instrument on a LUNA instrument track. Any suitable MIDI instrument will work, including Modal Flight AU.
3. Open **Add Ons → Apps → Modal Flight**, then select your track. Click a planet to play it.
4. Hold **L** and click a planet to loop it. Open **Studio → Routing** to send different parts to different tracks.

The add-on sends MIDI. Your instruments make the sound. The standalone Mac application and the Matter engine are separate products and are not required.

## Play

- **Free Flight** plays notes as you fly. Use WASD, Q and E, Shift to boost, drag to look, and click or press Space to play. On a controller, steer with the sticks and fire with the right trigger.
- **Observatory** generates a performance while you explore. Set note density and celestial influence under **Studio → Flight**. Set density to zero to stop new automatic encounters.
- To loop, hold L and click, use the left trigger, or arm the loop counter and click. Use a normal shot to release the object, or Delete to clear all 16 slots. Intervals are quarter-note beats. Long phrases use the next grid division that fits. Changing mode, resetting or entering a new universe clears loops.
- **Sync to transport** gates the performance with LUNA playback. Leave it off to play while stopped. The page follows the session tempo. **Follow chord ruler** attracts notes to supported chords at the playhead. Unsupported chords leave the scale in control.
- **Studio → Routing** overrides the main track for individual parts during live performance, replay and MIDI writes. Creating an instrument track leaves instrument selection to you in LUNA.

## Capture and arrange

1. Click **Record**, play and click **Stop**. Leaving the page stops recording. You can also open a saved Mac .flight file.
2. Choose **All parts** or one layer. **Replay** plays the MIDI through the current routes. The original mix stays in the Mac file.
3. Locate an empty range. Choose **Write at playhead**, check the bar, tracks and counts, then confirm. The add-on uses LUNA's tempo map and checks every destination for overlapping clips. Each track is a separate Undo step. If a write fails midway, check the clips before retrying.
4. **Studio → Mix** controls the main track. Refresh after changing inserts. To write motion, stop transport and choose an empty pan lane or exposed effect parameter. Review the destination carefully. Heading drives one lane over the take, independently of the MIDI write. Stereo pan has separate left and right controls.

Takes and routing choices are temporary. Save written clips and automation with your LUNA session. Keep the original .flight file for archival use.

## Development

The browser runtime is included under `vendor/`. For tests and packaging, use Node.js 22 or later and the Universal Audio LUNA Builder SDK 0.2.1.31. Place the SDK package directory next to this checkout as `../luna-builder-sdk`, with its package.json at the root. Run these commands inside the checkout.

```sh
npm ci
npm test
npm run serve
npm run pack
```

Tested with LUNA 3.1.4 on macOS. For issues, include your LUNA version, operating system, the instrument you used and steps to reproduce the problem. Please keep private session files out of public issues.

## Licence

Free to use for music making, including commercial releases. See [LICENSE](LICENSE) for the software terms and [vendor/NOTICE](vendor/NOTICE) for the Universal Audio SDK credits.
