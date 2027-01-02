import { useEffect, useRef } from 'preact/hooks';
import { FIELD } from '../content/floors.ts';
import type { MapId } from '../content/maps.ts';
import { nextFixture, roundBeats } from '../engine/index.ts';
import { stage } from '../narration/staging.ts';
import { drawAction, drawBoard, drawPeople, type Moment } from './action.ts';
import type { Client } from './client.ts';
import { onAir, told } from './on-air.ts';
import { grey, paintMap, type Scenery } from './scenery.ts';

/** How dark it gets once a match is over, so that the result can be read on top. */
const DUSK = 0.78;

/** The map as it was last painted, for when somebody comes back to the page. */
let painted: { map: MapId | null; scenery: Scenery } | null = null;

/** The match from above: every round is acted out on its map while the commentary tells it. */
export function Arena({ client }: { client: Client }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => film(client, canvas.current), [client]);
  return <canvas class="arena" ref={canvas} role="img" aria-label="The match from above" />;
}

/** Keeps drawing for as long as the picture is in sight. Returns how to stop it. */
function film(client: Client, canvas: HTMLCanvasElement | null): (() => void) | undefined {
  const g = canvas?.getContext?.('2d');
  if (!canvas || !g) return;
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let drawn = 0;
  /** A picture in which nothing moves: which one, since when, and whether it is finished. */
  let still = { key: '', since: 0, ready: false };

  const draw = (time: number) => {
    frame = requestAnimationFrame(draw);
    // Screens that show 120 pictures a second get every other one. This can be open for hours, and batteries count.
    if (time - drawn < 10) return;
    drawn = time;
    const now = Date.now();
    const moment = onAir(client, now);
    const map = moment ? moment.show.match.map : nextFixture(client.state)?.map;
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    if (!map || !width) return;
    const height = Math.round((width * FIELD.height) / FIELD.width);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      still.ready = false;
    }
    if (painted?.map !== map || painted.scenery.below.width !== width) {
      painted = { map, scenery: paintMap(map, width, height, painted?.scenery) };
      still.ready = false;
    }
    const key = moment?.live ? '' : map + (moment?.show.match.seed ?? '');
    if (key !== still.key) still = { key, since: now, ready: false };
    if (still.ready) return;

    const unit = width / FIELD.width;
    const { below, above } = painted.scenery;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!moment) {
      g.drawImage(below, 0, 0);
      g.drawImage(above, 0, 0);
      still.ready = true;
      return;
    }
    const { show, live, done, progress } = moment;
    // After the match, its last round stays in view, long after the smoke has cleared.
    const index = live ? done : done - 1;
    const scene = stage(told(show), show.result.log[index]!, index);
    const shown: Moment = { scene, t: live ? progress : 1, seconds: live ? roundBeats(show.match.speed) : 1e6, calm: less.matches };

    const shake = jolt(shown) * unit;
    const steps = () => g.setTransform(unit, 0, 0, unit, shake * Math.sin(progress * 900), shake * Math.cos(progress * 700));
    const pixels = () => g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(below, 0, 0);
    steps();
    drawPeople(g, shown);
    pixels();
    g.drawImage(above, 0, 0);
    steps();
    drawAction(g, shown);
    pixels();
    if (live) drawBoard(g, shown, unit, 12 * devicePixelRatio);

    // Every round comes up out of the dark, and a match that is over sinks back into it.
    const dark = live ? Math.max(0, 1 - (progress * shown.seconds) / 0.25) : DUSK * Math.min(1, (now - still.since) / 400);
    if (dark) {
      g.fillStyle = grey(0.05, dark);
      g.fillRect(0, 0, width, height);
    }
    still.ready = dark === DUSK;
  };

  const stop = () => cancelAnimationFrame(frame);
  const watcher = new IntersectionObserver((entries) => {
    stop();
    if (entries.at(-1)!.isIntersecting) frame = requestAnimationFrame(draw);
  });
  watcher.observe(canvas);
  // The letters on the floor are painted only once, so they are done again if their font comes later.
  const font = "700 20px 'Barlow Condensed'";
  if (!document.fonts.check(font)) {
    void document.fonts.load(font).then(() => {
      if (painted) painted.map = null;
    });
  }
  return () => {
    watcher.disconnect();
    stop();
  };
}

/** How hard the picture shakes, in steps. */
function jolt({ scene, t, seconds, calm }: Moment): number {
  if (calm || scene.round.end !== 'detonation' || t < scene.over) return 0;
  return 0.5 * Math.max(0, 1 - ((t - scene.over) * seconds) / 0.4);
}
