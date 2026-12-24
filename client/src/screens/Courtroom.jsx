import { useState } from 'react';
import { useGame } from '../useGame';
import Burst from '../parts/Burst';
import Sheet from '../parts/Sheet';
import TopBar from '../parts/TopBar';

const OBJECTIONS = {
  leading: ['Leading', 'Puts words in their mouth'],
  relevance: ['Relevance', 'Nothing to do with the case'],
  vague: ['Vague', 'Too unclear to answer'],
  speculation: ['Speculation', 'Asks them to guess'],
  compound: ['Compound', 'Two questions at once'],
};

export default function Courtroom() {
  const { room } = useGame();
  const cast = {
    witness: room.players.find((p) => p.id === room.witnessId),
    asker: room.players.find((p) => p.id === room.askerId),
    isWitness: room.you === room.witnessId,
    isAsker: room.you === room.askerId,
  };
  if (room.phase === 'objection') return <Objection />;
  if (room.phase === 'claim') return <Claim {...cast} />;
  if (room.phase === 'guess') return <Guess {...cast} />;
  if (room.phase === 'result') return <Result {...cast} />;
  return <Table {...cast} />;
}

// ── The main screen: reading the charge, then questions ──────────────────────

function Table({ witness, asker, isWitness, isAsker }) {
  const { room, send } = useGame();
  const reading = room.phase === 'reading';
  const place = room.askOrder.indexOf(room.you);

  let now;
  if (reading) now = isWitness ? 'You’re the witness' : `${witness.name} takes the stand`;
  else if (isAsker) now = `Your turn. Question ${witness.name}!`;
  else if (isWitness) now = `Answer ${asker.name} in full sentences`;
  else if (place === 0) now = `${asker.name} is asking. You’re next`;
  else now = `${asker.name} is asking`;

  return (
    <main className="page court" data-mood={isWitness ? 'blue' : isAsker ? 'yellow' : 'paper'}>
      <TopBar>
        {!reading && <Clock left={room.turnLeft} total={room.turnTotal} ruling={room.ruling} />}
      </TopBar>
      <h1 className="now" aria-live="polite">{now}</h1>

      <section className="card case">
        <p className="label">The People v. {witness.name}</p>
        <p className="charge">Accused of {room.charge}</p>
        <Evidence witness={isWitness} />
      </section>

      <section className="hand">
        {isWitness ? (
          <div className="card target">
            {reading && <p><b>Read the case and evidence out loud.</b></p>}
            <p>Each lawyer wants you to say something. Work out what it is.</p>
          </div>
        ) : (
          <div className="card target">
            <p className="label">Your secret: get {witness.name} to</p>
            <p className="aim">{room.myTarget || 'sit tight until the next case'}</p>
          </div>
        )}
      </section>

      <Players />

      <footer>
        {reading && isWitness && (
          <button className="button plain" onClick={() => send('begin-questions')}>I've read it. Bring them on</button>
        )}
        {reading && !isWitness && (
          <p className="waiting">{place === 0 ? 'You ask first. Don’t give your secret away.' : 'Plan a question that hides your secret.'}</p>
        )}
        {!reading && isAsker && <AskerButtons />}
        {!reading && !isWitness && !isAsker && <ObjectButton />}
      </footer>
    </main>
  );
}

function Clock({ left, total, ruling }) {
  return (
    <div className="clock" data-low={left <= 10 || undefined} role="timer" aria-label={`${left} seconds left`}>
      {ruling && <span className="swing">{ruling.sustained ? '−10' : '+10'}</span>}
      <span>{left}</span>
      <i style={{ transform: `scaleX(${left / total})` }} />
    </div>
  );
}

function Players() {
  const { room } = useGame();
  return (
    <ul className="players" aria-label="Scores">
      {room.players.map((p) => (
        <li
          key={p.id}
          data-role={p.id === room.witnessId ? 'witness' : p.id === room.askerId ? 'asker' : undefined}
          data-off={!p.connected || undefined}
        >
          <span>{p.id === room.you ? 'You' : p.name}</span>
          <b>{p.score}</b>
        </li>
      ))}
    </ul>
  );
}

// Lawyers tap an exhibit to get a question about it. Tapping the question gives another.
function Evidence({ witness }) {
  const { room } = useGame();
  const [idea, setIdea] = useState(-1);
  if (witness) {
    return (
      <ul className="evidence">
        {room.evidence.map((item, i) => <li key={item}><b>{'ABC'[i]}</b>{item}</li>)}
      </ul>
    );
  }
  return (
    <>
      <ul className="evidence">
        {room.evidence.map((item, i) => (
          <li key={item}>
            <button aria-pressed={idea === i} onClick={() => setIdea(i)}><b>{'ABC'[i]}</b>{item}</button>
          </li>
        ))}
      </ul>
      <button className="idea" aria-live="polite" onClick={() => setIdea((idea + 1) % room.questions.length)}>
        <span>{idea < 0 ? 'Stuck? Tap a piece of evidence for a question.' : `“${room.questions[idea]}”`}</span>
        {idea >= 0 && <u>Another</u>}
      </button>
    </>
  );
}

function AskerButtons() {
  const { send } = useGame();
  return (
    <>
      <button className="button green" onClick={() => send('claim')}>They said it!</button>
      <button className="hint" onClick={() => send('rest')}>No more questions</button>
    </>
  );
}

function ObjectButton() {
  const { room, send } = useGame();
  const [choosing, setChoosing] = useState(false);
  const me = room.players.find((p) => p.id === room.you);
  return (
    <>
      <button className="button red shout" disabled={me.objected} onClick={() => setChoosing(true)}>
        {me.objected ? 'Objection used' : 'Objection!'}
      </button>
      {choosing && (
        <Sheet title="What's wrong with it?" onClose={() => setChoosing(false)}>
          <p>If the court agrees, the lawyer loses 10 seconds.</p>
          <div className="choices">
            {Object.entries(OBJECTIONS).map(([type, [name, why]]) => (
              <button key={type} onClick={() => send('object', type)}><b>{name}</b>{why}</button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

// ── Full-screen moments ──────────────────────────────────────────────────────

function Moment({ mood, children }) {
  const { room } = useGame();
  return (
    <main className="page moment" data-mood={mood}>
      <div className="countdown" aria-hidden="true">
        <i style={{ transform: `scaleX(${room.stepLeft / room.stepTotal})` }} />
      </div>
      {children}
    </main>
  );
}

function Vote({ yes, no, waiting }) {
  const { room, send } = useGame();
  if (!room.canVote) return <p className="waiting">{room.hasVoted ? 'Vote counted' : waiting}</p>;
  return (
    <div className="vote">
      <button className="button plain" onClick={() => send('vote', true)}>{yes}</button>
      <button className="button plain" onClick={() => send('vote', false)}>{no}</button>
    </div>
  );
}

function Objection() {
  const { room } = useGame();
  const by = room.players.find((p) => p.id === room.objection.byId);
  const [name, why] = OBJECTIONS[room.objection.type];
  return (
    <Moment mood="red">
      <Burst>Objection!</Burst>
      <p className="headline">{name}</p>
      <p className="lead">{by?.id === room.you ? 'You say' : `${by?.name} says`}: {why.toLowerCase()}.</p>
      <Vote yes="Sustained" no="Overruled" waiting="The court is ruling" />
      <p className="small">Sustained takes 10 seconds from the lawyer. Overruled gives them 10.</p>
    </Moment>
  );
}

function Claim({ witness, asker, isWitness, isAsker }) {
  const { room } = useGame();
  return (
    <Moment mood="green">
      <p className="lead">{isAsker ? 'You say' : `${asker.name} says`} {isWitness ? 'you' : witness.name} just did this:</p>
      <p className="headline">{room.claimedTarget}</p>
      <p className="lead">{isAsker ? 'Does the court agree?' : 'Did it happen?'}</p>
      <Vote yes="Yes, fair" no="No way" waiting="The court is deciding" />
      <p className="small">If nobody says no, it counts.</p>
    </Moment>
  );
}

function Guess({ witness, asker, isWitness, isAsker }) {
  const { room, send } = useGame();
  if (isAsker) {
    return (
      <Moment mood="blue">
        <h1 className="headline">Poker face!</h1>
        <p className="lead">{witness.name} is guessing your secret.</p>
        <button className="button plain" onClick={() => send('claim')}>Wait, they said it!</button>
      </Moment>
    );
  }
  return (
    <Moment mood={isWitness ? 'blue' : 'paper'}>
      <h1 className="headline">What was {asker.name} after?</h1>
      <div className="choices">
        {room.options.map((o) => (
          <button
            key={o}
            disabled={Boolean(room.myHunch)}
            aria-pressed={room.myHunch === o}
            onClick={() => send(isWitness ? 'guess' : 'hunch', o)}
          >
            {o}
          </button>
        ))}
      </div>
      {!isWitness && <p className="small">Guess along, just for pride. Don’t help {witness.name}!</p>}
    </Moment>
  );
}

function Result({ witness, isWitness }) {
  const { room } = useGame();
  const { name, lawyerId, target, outcome, spottedBy } = room.results.at(-1);
  const lawyer = lawyerId === room.you ? 'You' : name;
  const wit = isWitness ? 'You' : witness.name;
  const next = room.players.find((p) => p.id === room.askOrder[0]);
  const spotters = spottedBy.map((id) => (id === room.you ? 'You' : room.players.find((p) => p.id === id)?.name)).filter(Boolean);
  const [mood, stamp, line] = {
    hit: ['green', 'Got it!', `${lawyer} +2`],
    guessed: ['blue', 'Busted!', `${wit} +1`],
    missed: ['ink', 'Got away', `${wit} guessed wrong. No points`],
    refused: ['ink', 'Thrown out', `The court says no. ${wit} +1`],
  }[outcome];
  return (
    <Moment mood={mood}>
      <p className="stamp">{stamp}</p>
      <p className="lead">{lawyerId === room.you ? 'Your' : `${name}'s`} secret was</p>
      <p className="headline">{target}</p>
      <p className="award">{line}</p>
      {spotters.length > 0 && <p className="small">{outcome === 'guessed' ? 'Also spotted' : 'Spotted'} by {spotters.join(', ').replace(/^You/, 'you')}</p>}
      {next?.id === room.you ? (
        <div className="card target up-next">
          <p className="label">You’re next! Get {witness.name} to</p>
          <p className="aim">{room.myTarget}</p>
        </div>
      ) : (
        <p className="small">{next ? `Next to ask: ${next.name}` : 'That was the last question'}</p>
      )}
    </Moment>
  );
}
