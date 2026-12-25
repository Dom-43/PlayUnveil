// A fixed, human-written support message. It is never written by the AI.
// Shown instead of a game reply when a player may be at risk.
export function SupportNotice() {
    return (
      <div role="alert" className="card mt-4 border-paper/40">
        <p className="font-semibold">It sounds like you might be going through something really hard.</p>
        <p className="mt-2 leading-7 text-paper/85">
          You don&apos;t have to deal with it alone, and talking to someone can help. The game can wait.
        </p>
        <ul className="mt-3 space-y-1 leading-7 text-paper/85">
          <li>
            Lifeline (Australia, 24/7): call <a href="tel:131114" className="underline">13 11 14</a> or text{" "}
            <a href="sms:0477131114" className="underline">0477 13 11 14</a>
          </li>
          <li>
            Kids Helpline (ages 5 to 25): <a href="tel:1800551800" className="underline">1800 55 1800</a>
          </li>
          <li>
            In immediate danger: call <a href="tel:000" className="underline">000</a>
          </li>
          <li>
            Outside Australia:{" "}
            <a href="https://findahelpline.com" className="underline" target="_blank" rel="noopener noreferrer">
              findahelpline.com
            </a>
          </li>
        </ul>
        <p className="mt-3 text-sm text-muted">What you wrote here was not saved.</p>
      </div>
    );
  }
