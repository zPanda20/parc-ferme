# Requests from Race

## Hills and banking now count   (status: open)
- **To:** Tracks
- **File(s):** `docs/tracks.md`
- **Need:** the note "Hills and banking are only drawn in engine v0.1.0" is out of date. With engine v0.2.0 and `slopes: true` in `rules/openwheel/`, climbs, descents, banking, dips and crests change speed and grip. The estimated banking (Monza, Kyalami, Barcelona turns 10 and 11) and Kyalami's approximate heights therefore affect lap times too.
- **Workaround meanwhile:** none needed.

## One lap of the test circuit is quicker now   (status: done, please check)
- **To:** Server/Netcode
- **File(s):** `tests/offline.test.ts`
- **Need:** the test wanted more than 1,000 snapshots from a one-lap race. Cars no longer scrape along the road's edge, so seed 3 ends after 979. The limit is now 900. It only checks that the race was sent at all; the comparison of the two races is unchanged.
- **Workaround meanwhile:** none: the one number was changed in the run-off pull request, because its checks can't pass without it.
