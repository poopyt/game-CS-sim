/**
 * npm run balance                     how a month goes for each kind of player
 * npm run balance -- --days 60        a longer look
 * npm run balance -- --speed 0.5      everybody watches at 0.5×
 * npm run balance -- --set income.base=2 --set facility.coaches.costGrowth=1.3
 *                                     try numbers without editing the config
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { BALANCE } from '../src/balance/config.ts';
import { FACILITIES } from '../src/content/facilities.ts';
import { RARITIES } from '../src/content/rarities.ts';
import { SCOUT_LEVELS } from '../src/content/scouts.ts';
import { rankName } from '../src/content/leagues.ts';
import { SPEEDS } from '../src/content/speeds.ts';
import { drillLevels, playCareer, PROFILES, type Career, type Profile } from './bot.ts';

const { values: args } = parseArgs({
  options: {
    days: { type: 'string', default: '40' },
    seed: { type: 'string', default: '1' },
    profile: { type: 'string' },
    speed: { type: 'string', default: '2' },
    set: { type: 'string', multiple: true, default: [] },
  },
});

for (const change of args.set) applyOverride(change);

if (args.profile) {
  const profile = PROFILES[args.profile as keyof typeof PROFILES];
  if (!profile) throw new Error(`Unknown profile. Pick one of: ${Object.keys(PROFILES).join(', ')}`);
  const speed = SPEEDS.find((s) => s === Number(args.speed));
  if (!speed) throw new Error(`Unknown speed. Pick one of: ${SPEEDS.join(', ')}`);
  report(profile, playCareer({ ...profile, speed }, Number(args.days), Number(args.seed)));
} else {
  // One process per player type, so the whole table takes as long as the slowest.
  const outputs = await Promise.all(Object.keys(PROFILES).map(runProfile));
  console.log(outputs.join('\n'));
}

function runProfile(name: string): Promise<string> {
  const self = fileURLToPath(import.meta.url);
  const child = spawn(process.execPath, [self, ...process.argv.slice(2), '--profile', name], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let out = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  return new Promise((resolve, reject) => {
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${name} failed`))));
  });
}

function applyOverride(change: string): void {
  const [path = '', raw = ''] = change.split('=');
  const keys = path.split('.');
  const last = keys.pop()!;
  let target = { ...BALANCE, facility: FACILITIES, rarity: RARITIES, scout: SCOUT_LEVELS } as unknown as Record<string, unknown>;
  for (const key of keys) target = target[key] as Record<string, unknown>;
  if (target?.[last] === undefined) throw new Error(`No such setting: ${path}`);
  target[last] = JSON.parse(raw);
}

function report(profile: Profile, career: Career): void {
  const { reached, eras, days, scouts } = career;
  console.log(`\n== ${profile.name}: ${profile.checkIns.length} check-ins a day, ${profile.minutes} min each, ${profile.style} ==`);

  const marks = [1, 2, 3, 6, 9, 12, 15, 18, 21, 24, 27, 29];
  console.log('  first reached  ' + marks.map((r) => `${rankName(r).replace(/ (I+)$/, '-$1')} ${when(reached[r])}`).join(' | '));
  const eraText = eras.map((e, i) => `#${i + 2} ${when(e.at)} (banked ${e.banked})`);
  console.log('  new eras       ' + (eraText.join(' | ') || 'none'));
  console.log('  scouting       ' + scouts.slice(2).map((at, i) => `L${i + 2} ${when(at)}`).join(' | '));

  const shown = days.map((d, i) => ({ day: i + 1, ...d })).filter((d) => [1, 2, 3, 5, 7, 10, 14, 21, 28, 35, 45, 60].includes(d.day));
  for (const d of shown) {
    console.log(
      `  day ${String(d.day).padStart(2)}  rank ${String(d.rank).padStart(2)} (best ${String(d.best).padStart(2)})` +
        `  power ${String(d.power).padStart(4)} (${(d.drilled * 100).toFixed(0)}% drills)  rarity ${d.rarity.toFixed(1)}/5` +
        `  sponsors ${d.rate.toExponential(1)}/s  win rate ${(d.winRate * 100).toFixed(0)}%  clout ${d.clout}  pages ${d.pages}`,
    );
  }
  const perSession = career.purchases / Math.max(1, career.sessions);
  console.log(
    `  check-ins ${career.sessions}, with nothing to do ${((100 * career.emptySessions) / Math.max(1, career.sessions)).toFixed(0)}%` +
      `, things done per check-in ${perSession.toFixed(0)}, drills ${drillLevels(career.state)}, clout in hand ${career.state.clout}`,
  );
}

function when(beat: number | undefined): string {
  if (beat === undefined) return '-';
  if (beat < 5400) return `${Math.round(beat / 60)}m`;
  if (beat < 86_400 * 2) return `${(beat / 3600).toFixed(1)}h`;
  return `${(beat / 86_400).toFixed(1)}d`;
}
