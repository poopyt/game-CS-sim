import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { BALANCE } from '../balance/config.ts';
import { rankName } from '../content/leagues.ts';
import { makeTag } from '../content/names.ts';
import { ROLES } from '../content/roles.ts';
import { REST, STEPS } from '../content/tutorial.ts';
import { powerIn } from '../engine/index.ts';
import { clock, compact, count, money, percent, span } from '../narration/format.ts';
import { NextButton, Rarity } from './bits.tsx';
import type { Client } from './client.ts';
import { Icon } from './icons.tsx';
import { Portrait } from './portrait.tsx';
import { keeps } from './storage.ts';

/** Screens that take over the whole page: before, between and instead of the game. */
function Cover({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <div class="cover">
      <main id="page" tabIndex={-1}>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}

/** Said before a career begins, because it does not move along by itself. */
const MOVE_FIRST = {
  iphone: {
    what: 'Put the game on your Home Screen first.',
    how: 'Tap Share, which newer iPhones keep behind the three dots, then Add to Home Screen. Start from there. iPhones and iPads can delete the saves of websites you have not opened for a week.',
  },
  mac: {
    what: 'Put the game in your Dock first.',
    how: 'Choose File, then Add to Dock. Start from there. Safari can delete the saves of websites you have not opened for a week.',
  },
  frame: null,
  long: null,
};

export function Welcome({ client }: { client: Client }) {
  const [name, setName] = useState('');
  const move = client.local ? MOVE_FIRST[keeps()] : null;
  return (
    <Cover title="Eco Round">
      <div class="lineup" aria-hidden="true">
        {client.state.players.map((p) => (
          <Portrait key={p.id} name={p.handle} />
        ))}
      </div>
      <p>
        These five play out of a basement. They take on teams around the clock, whether you are watching or not. You pick who plays where, decide how to
        beat each kind of opponent, send out scouts and spend the prize money.
      </p>
      <p>Ten leagues are above you. Nothing here is for sale.</p>
      {move && (
        <p class="facts">
          <b>{move.what}</b> {move.how}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          client.begin(name.trim() || 'Basement Five', name.trim() ? makeTag(name) : 'B5');
        }}
      >
        <label for="team-name">Name your team</label>
        <input id="team-name" maxLength={24} autocomplete="off" placeholder="Basement Five" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="main wide">
          Play the first match
        </button>
      </form>
      {client.local && !move && <p class="facts">Your career is kept on this device only, so come back here to play on.</p>}
      <Bring client={client} />
    </Cover>
  );
}

/** For a career from another device, or from the other place the game lives. */
function Bring({ client }: { client: Client }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  return (
    <details class="more">
      <summary>I already have a career</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            client.import(text);
          } catch (error) {
            setProblem(error instanceof Error ? error.message : 'That did not work.');
          }
        }}
      >
        <label for="bring-save">Where you played before, open Settings (the Club page in older versions) and press "Copy save". Then paste it here.</label>
        <textarea
          id="bring-save"
          rows={3}
          spellcheck={false}
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
            setProblem('');
          }}
        />
        {problem && <p role="status">{problem}</p>}
        <button type="submit" class="ghost wide" disabled={!text.trim()}>
          Play on from here
        </button>
      </form>
    </details>
  );
}

export function WhileAway({ client }: { client: Client }) {
  const { state } = client;
  const away = client.away!;
  const star = state.players.find((p) => p.id === away.star);
  const fullHours = BALANCE.time.awayFullHours * 3600;
  return (
    <Cover title="While you were away">
      <p>
        {span(away.secondsAway)}, and the squad never stopped playing.
        {away.secondsAway > fullHours && ' After two days they slow down, so it counted as ' + span(away.beats) + '.'}
      </p>
      <p class="haul">
        <b>{money(away.cash)}</b>
        Money comes in at half speed while the game is closed. Matches, scouting and building do not slow down.
      </p>
      <table class="prices">
        <tbody>
          <Row name="Matches won" value={compact(away.wins) + ' of ' + compact(away.matches) + ', ' + percent(away.wins / Math.max(1, away.matches))} />
          {away.titles > 0 && <Row name="Seasons won" value={compact(away.titles) + ' of ' + compact(away.seasons)} />}
          <Row name="New fans" value={compact(away.fans)} />
          {away.toRank > away.fromRank && <Row name="Promoted to" value={rankName(away.toRank)} />}
          {away.playoffsLost > 0 && <Row name="Play-offs lost" value={compact(away.playoffsLost)} />}
          {away.scouts && <Row name="Scouting" value={'Level ' + away.scouts + ' is ready'} />}
          {star && <Row name="Best player" value={star.handle} />}
          {away.find && (
            <Row
              name="Night shift found"
              value={
                <>
                  {away.find.player.handle}, <Rarity level={away.find.player.rarity} /> {ROLES[away.find.player.role].name},{' '}
                  {powerIn(state, away.find.player, away.find.player.role)} Power
                </>
              }
            />
          )}
        </tbody>
      </table>
      <button type="button" class="main wide" onClick={() => client.dismissAway()}>
        Back to work
      </button>
      {away.playoffsLost > 0 && <p class="facts">{count(away.playoffsLost, 'lost play-off')}: the League page shows who is in the way and where they are soft.</p>}
    </Cover>
  );
}

function Row({ name, value }: { name: string; value: ComponentChildren }) {
  return (
    <tr>
      <td>{name}</td>
      <td>{value}</td>
    </tr>
  );
}

/** The end of the tutorial: what else there is, and where. */
export function AllYours({ client }: { client: Client }) {
  // The button that led here is gone. A keyboard or a screen reader starts at the top of the page.
  useLayoutEffect(() => document.getElementById('page')!.focus({ preventScroll: true }), []);
  const { beat, scouting } = client.state;
  return (
    <Cover title={STEPS.done.title}>
      <p>
        Your scouts are back from their course{scouting.upgradeDoneAt !== null && ' in ' + clock(scouting.upgradeDoneAt - beat)}. {STEPS.done.text}
      </p>
      <ul class="rest">
        {REST.map(({ page, name, text }) => (
          <li key={page}>
            <Icon id={page} />
            <h2>{name}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <NextButton class="wide" press={() => client.send({ type: 'tutorial', go: 'next' })}>
        Play on
      </NextButton>
    </Cover>
  );
}

export function Elsewhere({ takeBack }: { takeBack: () => void }) {
  return (
    <Cover title="Playing elsewhere">
      <p>This career is open in another tab or on another device, so it has stopped here.</p>
      <button type="button" class="main wide" onClick={takeBack}>
        Play here instead
      </button>
    </Cover>
  );
}

export function Unreachable({ retry }: { retry: () => void }) {
  return (
    <Cover title="No answer">
      <p>Your saved career did not load. The squad plays on in the meantime, so nothing is lost.</p>
      <button type="button" class="main wide" onClick={retry}>
        Try again
      </button>
    </Cover>
  );
}

/** Never overwrite a save we could not read: show it, and let its owner decide. */
export function Broken(props: { saved: string; error: unknown; startOver: () => void }) {
  return (
    <Cover title="This save will not open">
      <p>{props.error instanceof Error ? props.error.message : 'Something in it is damaged.'}</p>
      <label for="broken-save">Your save, untouched. Copy it before doing anything else.</label>
      <textarea id="broken-save" rows={6} readOnly value={props.saved} />
      <button type="button" class="danger wide" onClick={props.startOver}>
        Give up on it and start over
      </button>
    </Cover>
  );
}
