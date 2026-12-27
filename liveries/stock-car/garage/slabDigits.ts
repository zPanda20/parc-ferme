// @ts-nocheck Copied from the livery garage (src/slabDigits.ts) by scripts/fromGarage.ts. Change it there, not here.
/**
 * The digits of the slab design of the Stock Cars' race numbers: how wide each is, and its outline (SVG path, y downwards), standing
 * on the line y = 0 and 109 high. Taken from the typeface Alfa Slab One, copyright 2016 The Alfa Slab One Project Authors
 * (info@jmsole.cl), under the SIL Open Font License 1.1: https://openfontlicense.org
 */
export const SLAB: { height: number; digits: Record<string, [width: number, outline: string]> } = {
  height: 109,
  digits: {
    0: [99, 'M0 -54Q0 -84 13 -97Q26 -111 49 -111Q73 -111 86 -97Q99 -84 99 -54Q99 -27 87 -13Q75 2 49 2Q26 2 13 -11Q0 -25 0 -54ZM59 -33V-76Q59 -86 49 -86Q40 -86 40 -76V-33Q40 -23 49 -23Q59 -23 59 -33Z'],
    1: [66, 'M4 0V-23H18V-86H0V-102L31 -109H55V-23H66V0Z'],
    2: [86, 'M0 -12Q0 -24 4 -33Q7 -43 15 -51Q23 -59 38 -68Q42 -70 44 -72Q45 -74 45 -77Q45 -83 37 -83Q31 -83 23 -79Q15 -76 9 -71L0 -101Q9 -106 21 -109Q32 -112 44 -112Q64 -112 74 -103Q85 -95 85 -79Q85 -71 81 -64Q77 -58 72 -54Q67 -49 59 -44Q49 -38 45 -33Q40 -29 40 -23H57V-31H86V0H0Z'],
    3: [84, 'M84 -31Q84 -16 73 -7Q62 2 40 2Q30 2 20 0Q9 -3 1 -6V-36Q10 -32 19 -30Q29 -27 37 -27Q43 -27 46 -29Q48 -31 48 -35Q48 -43 39 -43H29V-66H36Q46 -66 46 -74Q46 -82 36 -82Q30 -82 22 -78Q15 -75 8 -70L0 -100Q9 -105 19 -108Q30 -111 41 -111Q61 -111 71 -103Q81 -95 81 -80Q81 -71 77 -65Q73 -59 66 -56Q70 -54 74 -51Q78 -48 81 -42Q84 -37 84 -31Z'],
    4: [92, 'M46 0V-18H0V-40L48 -109H82V-39H92V-18H82V0ZM26 -39H46V-66Z'],
    5: [86, 'M86 -38Q86 -26 81 -17Q75 -8 65 -3Q54 2 39 2Q29 2 18 0Q8 -3 0 -6V-36Q18 -27 33 -27Q41 -27 45 -30Q49 -34 49 -40Q49 -45 46 -48Q44 -51 39 -51Q35 -51 33 -49Q31 -47 29 -44H0L6 -109H81V-82H34L33 -67Q42 -72 54 -72Q70 -72 78 -63Q86 -53 86 -38Z'],
    6: [93, 'M93 -35Q93 -17 82 -8Q70 2 49 2Q24 2 12 -11Q0 -25 0 -52Q0 -83 14 -97Q28 -111 53 -111Q64 -111 72 -109Q81 -107 87 -105V-76Q81 -79 74 -80Q67 -82 60 -82Q40 -82 40 -67V-65Q44 -67 50 -68Q55 -69 60 -69Q76 -69 85 -60Q93 -51 93 -35ZM59 -35Q59 -40 56 -44Q54 -47 49 -47Q44 -47 40 -45V-34Q40 -28 42 -26Q45 -23 49 -23Q54 -23 56 -26Q59 -29 59 -35Z'],
    7: [88, 'M50 -82H29V-69H0V-109H88V-88Q80 -76 73 -61Q65 -46 60 -29Q55 -13 55 0H16Q16 -12 21 -28Q26 -43 34 -57Q42 -71 50 -82Z'],
    8: [95, 'M95 -30Q95 -14 83 -6Q71 2 48 2Q24 2 12 -6Q0 -14 0 -29Q0 -40 6 -47Q12 -54 21 -57Q13 -59 8 -65Q3 -71 3 -81Q3 -95 14 -103Q26 -111 48 -111Q69 -111 81 -103Q92 -95 92 -81Q92 -71 87 -65Q83 -59 76 -57Q84 -54 90 -47Q95 -41 95 -30ZM38 -76Q38 -67 48 -67Q57 -67 57 -76Q57 -86 48 -86Q38 -86 38 -76ZM59 -34Q59 -40 56 -43Q53 -46 48 -46Q42 -46 39 -43Q37 -40 37 -34Q37 -23 48 -23Q59 -23 59 -34Z'],
    9: [93, 'M93 -57Q93 -26 79 -12Q65 2 40 2Q30 2 21 0Q12 -2 7 -4V-33Q12 -30 19 -29Q26 -27 34 -27Q54 -27 54 -42V-44Q45 -40 34 -40Q18 -40 9 -49Q0 -58 0 -73Q0 -92 11 -101Q23 -111 44 -111Q69 -111 81 -98Q93 -84 93 -57ZM45 -62Q49 -62 54 -64V-75Q54 -81 51 -83Q49 -86 44 -86Q39 -86 37 -83Q35 -80 35 -74Q35 -68 37 -65Q39 -62 45 -62Z'],
  },
};

/** Adds an outline to the canvas's path, without `Path2D`, which a canvas outside the browser may not have. `put` turns its points into the canvas's. */
export function traceOutline(ctx: CanvasRenderingContext2D, outline: string, put: (x: number, y: number) => [number, number]): void {
  let [x, y] = [0, 0];
  for (const [, command, rest] of outline.matchAll(/([MLHVQZ])([^MLHVQZ]*)/g)) {
    const n = (rest.match(/-?\d+/g) ?? []).map(Number);
    if (command === 'Z') ctx.closePath();
    const each = command === 'Q' ? 4 : command === 'H' || command === 'V' ? 1 : 2;
    for (let i = 0; i < n.length; i += each) {
      const from = n.slice(i, i + each);
      if (command === 'H') x = from[0];
      else if (command === 'V') y = from[0];
      else [x, y] = from.slice(-2);
      if (command === 'Q') ctx.quadraticCurveTo(...put(from[0], from[1]), ...put(x, y));
      else if (command === 'M' && i === 0) ctx.moveTo(...put(x, y));
      else ctx.lineTo(...put(x, y));
    }
  }
}
