/**
 * Headless playtest: an autopilot holds the throttle and leans to match the
 * terrain slope on every track, reporting finish time, crashes and coins.
 *   npm run sim            (starter bike)
 *   npm run sim -- inferno (any bike id from src/catalog.ts)
 */
const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => (store[k] = v),
};

const { Game } = await import('../src/game');
const { LEVELS } = await import('../src/levels');
const { bikeById } = await import('../src/catalog');

const noop = () => {};
const sfx: any = { crash: noop, checkpoint: noop, flip: noop, finish: noop, engine: noop, nitro: noop, jump: noop, shield: noop, coin: noop };
const spec = bikeById(process.argv[2] || 'scout');
let allOk = true;

for (let li = 0; li < LEVELS.length; li++) {
  const inp = { gas: true, brake: false, leanBack: false, leanFwd: false, any: () => true };
  const g = new Game(li, inp, sfx, spec);
  let crashes = 0;
  let done = false;
  g.onPopup = (t: string) => { if (t.includes('CRASH')) crashes++; };
  g.onFinish = () => (done = true);
  for (let i = 0; i < 120 * 150 && !done; i++) {
    const a = g.bike.chassis.getAngle();
    const pos = g.bike.chassis.getPosition();
    let target = 0, best = Infinity, inLoop = false;
    for (const l of g.track.loops) if (Math.hypot(pos.x - l.cx, pos.y - l.cy) < l.r * 1.3) inLoop = true;
    for (const c of g.track.chains) {
      if (c.loop !== undefined) continue;
      for (let k = 0; k + 1 < c.pts.length; k++) {
        const p0 = c.pts[k], p1 = c.pts[k + 1];
        if (pos.x >= p0.x && pos.x < p1.x) {
          const yy = p0.y + ((pos.x - p0.x) / (p1.x - p0.x)) * (p1.y - p0.y);
          const d = pos.y - yy;
          if (d > -0.5 && d < best) { best = d; target = Math.atan2(p1.y - p0.y, p1.x - p0.x); }
        }
      }
    }
    const err = Math.atan2(Math.sin(a - target), Math.cos(a - target));
    inp.leanFwd = !inLoop && err > 0.2;
    inp.leanBack = !inLoop && err < -0.2;
    g.update(1 / 120);
  }
  if (!done) allOk = false;
  console.log(
    `L${li + 1} ${LEVELS[li].name.padEnd(15)} ${done ? 'FINISHED ' + g.displayTime().toFixed(1).padStart(5) + 's' : 'DNF           '}` +
      `  crashes=${crashes}  coins=${g.runCoins}/${g.coins.length}` + (done ? "" : `  stuckAt x=${g.bike.chassis.getPosition().x.toFixed(0)} v=${g.bike.speed().toFixed(1)} loops=${g.track.loops.map((l: any) => l.cx.toFixed(0)).join(",")}`),
  );
}
process.exit(allOk ? 0 : 1);
