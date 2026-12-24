# Sound

So far: the engines. Every car has the same one, a screaming mid-1990s V12 with no turbo. The code is in `client/src/audio/`.

| File | What it does |
|---|---|
| `drive.ts` | Works out gears, revs and throttle from how fast a car goes |
| `raceSound.ts` | For each picture, says how loud every car is from the camera, how far left or right, how muffled, and how its pitch bends as it passes |
| `v12.ts` | The engine: the recorded note, the ring of the exhaust, the intakes, the gears and the bangs on a lift |
| `cycles.ts` | Plays the recording at any revs |
| `mixer.ts` | Puts the cars together. Only the nine loudest are worked out |
| `player.ts`, `processor.ts` | Start the sound in the browser and run the mixer on its audio thread |
| `soundControl.ts`, `settings.ts` | The Sound button and the volume, which the browser remembers |

Browsers only play sound after a click on the page. In a room that has always happened before a race; after reloading in the middle of one, the first click or key starts it.

## Tuning

- **How high it revs:** `SHIFT_UP` and `LIMIT` in `drive.ts` (11,500 and 12,000 rpm). A first version at 16,000 was too high for Luke. Move the other revs in that file with them. `GEARS` there is the speed at which each gear reaches `SHIFT_UP`.
- **How it sounds:** `V12` in `v12.ts`. `drive` makes it harsher, the last two rows of `exhaust` are the scream, and `bangs` is how often it pops off the throttle.
- **The mix:** `MIX` in `mixer.ts`; `OTHERS`, `FALLOFF` and `DOPPLER` in `raceSound.ts`.
- `npm run sound -- <folder>` writes a rev sweep, a start, a lap behind the leader and cars passing the camera as WAV files, and prints what the mixer costs (about 7% of a core on the build machine).

## The recording

`assets/sounds/v12.wav` was made from a recording of a Lamborghini Aventador SVJ that Luke supplied, which is not in this repository. A V12 fires six times each turn of the crank, so its note says how fast it turns. In one second of full throttle, from about 5,600 to 7,900 rpm, that note was followed through 51 engine cycles. Each cycle was stretched to 768 samples, so they all line up, and whatever did not follow the crank (wind, tyres) was turned down.

The file holds those cycles twice: first as recorded, then with the higher notes of the exhaust lifted by up to 15 dB, and the deeper note of each bank of six by 10. The engine goes from the first to the second between 5,000 and 8,600 rpm.
