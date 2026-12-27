# Sound

So far: the engines. The open-wheel cars have two, both 1990s race engines with no turbo, and the stock cars have a V8 (below). The code is in `client/src/audio/`, and what tells the V12 and V10 apart in `ENGINES` (`engines.ts`).

| | V12 | V10 |
|---|---|---|
| Character | A baritone howl | A tearing scream |
| Firing | Even, so one warm, smooth note | At uneven gaps (54 and 90 degrees), so a rasp of notes in between |
| Revs | Changes up at 8,000 rpm: a note of about 800 Hz | 11,800 rpm: about 1,000 Hz |
| On and off the throttle | Heavy: slow, soft gear changes, few pops | Light: snaps through the gears with a crack, and crackles on every lift |
| Made from | The recording | Separate puffs, with the recording for texture |

| File | What it does |
|---|---|
| `drive.ts` | Works out gears, revs and throttle from how fast a car goes |
| `raceSound.ts` | For each picture, says how loud every car is from the camera, how far left or right, how muffled, and how its pitch bends as it passes |
| `engines.ts` | What makes the V12 and the V10 different |
| `engineVoice.ts` | One engine: the recorded note, the ring of the exhaust, the intakes, the gears and the bangs on a lift |
| `v8Voice.ts` | The stock cars' V8 |
| `cycles.ts` | Plays the recordings at any revs |
| `mixer.ts` | Puts the cars together. Only the nine loudest are worked out |
| `echo.ts` | The echo off the stands and barriers |
| `player.ts`, `processor.ts` | Start the sound in the browser and run the mixer on its audio thread |
| `soundControl.ts`, `settings.ts` | The Sound button and the volume, which the browser remembers |

Browsers only play sound after a click on the page. In a room that has always happened before a race; after reloading in the middle of one, the first click or key starts it.

## The stock cars' V8

Luke asked for "deep and guttural", a sound you would feel in your chest. Every stock car has it, whatever its make. All of it is in `v8Voice.ts`, with the numbers in `V8` at the top.

- **The growl** comes from the order the cylinders fire in: left, right, right, left, right, left, left, right. Each side has its own pipe, so each blows an uneven row of puffs, with notes at 3/8 and 5/8 of the note of all eight. At full speed those are about 140 and 230 Hz, and as strong as the main note at 370 Hz. `far` sets it: the quieter the far pipe, the more growl.
- **The chest** is what the exhaust rings at (`exhaust`). **The bark** (`bark`) lifts the part between about 500 and 1,500 Hz. Laptop speakers play little under 200 Hz, so without the bark they would only hum.
- **The revs** are lower than a real one's, for depth: it changes up at 5,700 rpm (`revs`).
- **The recording** under it, `assets/sounds/v8.wav`, is 25 engine cycles of 1,200 samples, copied from the higher revs of `deep-engine.wav` in RallyX Manager. It keeps the V8 from sounding like a synthesizer.
- **The gears** are `STOCK_BOX` in `drive.ts`: four long ones. On big ovals the cars stay in fourth, at Bristol in third, and at Milwaukee they change once on every straight.

## Tuning

- **How high it revs:** `SHIFT_UP` and `LIMIT` in `drive.ts` (10,000 and 10,500 rpm), times each engine's `revs`. Luke found 16,000 far too high and 11,500 still a bit shrill. Move the other revs in that file with them. `GEARS` there is the speed at which each gear reaches `SHIFT_UP`.
- **How it sounds:** `ENGINES` in `engines.ts`. `top` is how shrill it gets, `drive` makes it harsher, `grit` and `uneven` make it rougher, and `bangs` is how often it pops off the throttle.
- **The mix:** `MIX` in `mixer.ts`; `OTHERS`, `FALLOFF` and `DOPPLER` in `raceSound.ts`.
- `npm run sound -- <folder>` writes a rev sweep, part of a lap behind the leader, and cars passing the camera for each engine, and a start, as WAV files. The V8 races at Daytona, or on the oval you name after the circuit. It also prints what the mixer costs (about 7% of a core on the build machine).

## The recording

`assets/sounds/v12.wav` was made from a recording of a Lamborghini Aventador SVJ that Luke supplied, which is not in this repository. A V12 fires six times each turn of the crank, so its note says how fast it turns. In one second of full throttle, from about 5,600 to 7,900 rpm, that note was followed through 51 engine cycles. Each cycle was stretched to 768 samples, so they all line up, and whatever did not follow the crank (wind, tyres) was turned down.

The file holds those cycles twice: first as recorded, then with the higher notes of the exhaust lifted by up to 6 dB, and the deeper note of each bank of six by 9. The engine goes from the first to the second between 4,500 and 7,800 rpm.

**Keep it natural.** An earlier version sounded digital to Luke. The higher notes were 10 to 12 dB stronger than in the recording, every cylinder fired exactly on time, there was no noise in the note, and the echo was two clear repeats. What cured it: levels close to the recording's, noise in the note (`grit`), and small random differences between cylinders (`loose`).

**Keep the two apart.** The first V10 was the recording with ten cylinders: deeper than the V12 and made of the same note. To Luke the two didn't sound different enough. What helped was the uneven firing (`uneven`), making the V10 from its own puffs (`puffs`, `recorded`), and making it the higher one. `raceView.ts` reads each car's engine from its race entry (`engine`); without one it is a V12.
