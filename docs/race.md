# The race rules

The rules are in `rules/openwheel/`, plugged into `race-manager-3d-engine`. The Race lane owns this file.

## Leaving the road

Settings: `rules/openwheel/runoff.ts`.

![A spin off the road](screenshots/runoff-spin.jpg)
![Into the barrier](screenshots/runoff-barrier.jpg)

- **Grass** beside the lap has little grip and kicks up dust. Half of all mistakes end 1 to 6 m past the road's edge.
- **Barriers** stand 15 m from the road, or nearer where another part of the lap or the pit lane is in the way. The race view draws them from the same numbers, so a car never hits anything that isn't there.
- **Walls close to the road** are listed per circuit in `WALLS`: the Norisring, Montreal (with the Wall of Champions), Daytona's oval, Indianapolis and the public roads of Le Mans. These distances are **estimates**, not measurements.
- **Spins** end at a standstill. The car waits 1 to 2.5 s, turns round, looks for a gap of 2.5 s in the traffic (for 8 s at most) and drives back to the road near where it stopped.

After changing any of this, raise the rules' `version`.
