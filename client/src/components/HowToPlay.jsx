export default function HowToPlay({ onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5">
      <div className="bg-zinc-900 border-2 border-amber-400 rounded-3xl p-6 w-full max-w-sm shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <span className="text-amber-400 font-black text-2xl tracking-wide">HOW TO PLAY</span>
          <button
            className="text-zinc-400 text-2xl leading-none hover:text-white transition-colors"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <ol className="flex flex-col gap-4 text-sm text-zinc-300 leading-relaxed list-none">
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">1.</span>
            <span>
              <span className="text-white font-bold">The Witness</span> reads the scenario aloud to the group.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">2.</span>
            <span>
              Each <span className="text-white font-bold">Lawyer</span> has a secret target: a word or phrase they're trying to get the Witness to say. Keep it secret!
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">3.</span>
            <span>
              A lawyer asks the Witness a series of questions with the aim of making the Witness say their target. If the Witness says a lawyer's target at any point, <span className="text-white font-bold">that lawyer wins, even if it's not their turn.</span>
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">4.</span>
            <span>
              Each lawyer has <span className="text-white font-bold">3 objection tokens</span>. Use them to interrupt another lawyer's line of questioning for irrelevant, leading, or otherwise objectionable questions.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">5.</span>
            <span>
              The <span className="text-white font-bold">Witness acts as the judge</span>: they can <span className="text-emerald-400 font-semibold">Sustain</span> (turn rotates to next lawyer) or <span className="text-red-400 font-semibold">Dismiss</span> (objector loses another token) an objection.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">6.</span>
            <span>
              A lawyer's questioning continues until a <span className="text-white font-bold">sustained objection</span>, or they <span className="text-white font-bold">cede their time</span> to the next lawyer.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">7.</span>
            <span>
              <span className="text-white font-bold">Scoring:</span> If a lawyer gets the Witness to say their target, both the lawyer and the Witness each earn <span className="text-amber-400 font-bold">+1 point</span>. If the timer runs out, no points are awarded.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="text-amber-400 font-black text-base shrink-0 w-6">8.</span>
            <span>
              <span className="text-white font-bold">First to 7 points wins</span> the game. The scoreboard shows everyone's progress after each round.
            </span>
          </li>
        </ol>

        <button
          className="w-full bg-amber-400 text-zinc-950 font-black text-lg py-4 rounded-2xl active:scale-95 transition-all mt-1"
          onClick={onClose}
        >
          Got it, let's play!
        </button>
      </div>
    </div>
  );
}
