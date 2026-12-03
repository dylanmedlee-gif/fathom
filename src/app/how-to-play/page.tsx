import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/PageShell";
import { HAUL_ORDER, TIERS, VERDICTS } from "@/lib/tiers";

export const metadata: Metadata = { title: "How to play · Fathom" };

export default function HowToPlayPage() {
  return (
    <PageShell title="How to play">
      <div className="space-y-6 leading-relaxed">
        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">the short version</h2>
          <p>
            Each dive is 7 prompts like &ldquo;Name a pasta shape&rdquo;. You get 3 seconds to read, then 25 seconds to
            type one valid answer. Obvious answers keep you near the surface. Rare ones sink you deep. Every point is 10
            metres; 700 points would put you on the trench floor at 7,000 m.
          </p>
          <p className="mt-2 text-sm text-muted">
            The real ocean goes further: it averages about 3,700 m deep, and its deepest known point, Challenger Deep,
            is roughly 10,900 m down. Fathom&apos;s floor stops at 7,000 m, inside the hadal zone where trenches begin.
          </p>
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-semibold">tiers</h2>
          <ul className="space-y-2">
            {[...HAUL_ORDER].reverse().map((t) => (
              <li key={t} className="flex gap-3">
                <span aria-hidden>{TIERS[t].emoji}</span>
                <span className="font-pixel w-28 shrink-0 text-[10px] leading-6" style={{ color: `var(--tier-${t})` }}>
                  {TIERS[t].name}
                </span>
                <span className="font-pixel w-10 shrink-0 text-[10px] leading-6">{TIERS[t].points}</span>
                <span className="text-sm text-muted">{TIERS[t].blurb}</span>
              </li>
            ))}
            <li className="flex gap-3">
              <span aria-hidden>⚫</span>
              <span className="font-pixel w-28 shrink-0 text-[10px] leading-6 text-muted">Miss</span>
              <span className="font-pixel w-10 shrink-0 text-[10px] leading-6">0</span>
              <span className="text-sm text-muted">Blank or unrecognized when the clock ran out.</span>
            </li>
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">how rarity works</h2>
          <p className="mb-2">
            Answers are ranked by how well known they are worldwide, blended with how often other Fathom divers pick
            them. With few divers, worldwide fame does most of the work; as more people play a board, real picks take
            over.
          </p>
          <p className="mb-2">
            The <strong>red herring</strong> is the answer that sounds obscure but that everyone reaches for. The{" "}
            <strong>pearl</strong> is one hand-picked answer per prompt that is rare and fun to know.
          </p>
          <p>
            A daily board&apos;s tiers are frozen for the whole day, so everyone plays the same ocean. Only the first
            daily dive a diver starts each day (finished without a restart) counts toward rankings. Replays, restarts,
            archive and endless dives are practice and never move the rankings.
          </p>
        </section>

        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">typing</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Case, accents, punctuation and a leading &ldquo;the&rdquo; don&apos;t matter. Plurals are fine.</li>
            <li>
              Small typos in longer answers get a &ldquo;did you mean&rdquo; (turn this off in Settings). The first
              letter has to be right, and the rarest tiers are stricter.
            </li>
            <li>Wrong guesses cost nothing but time. Keep typing.</li>
            <li>
              Restart any time with ↻ (or Shift+R when you&apos;re not typing). Replays are unlimited: daily, archive
              and endless.
            </li>
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">verdicts</h2>
          <ul className="space-y-1 text-sm">
            {VERDICTS.map((v) => (
              <li key={v.label}>
                <span className="font-pixel mr-2 text-[10px]">{v.label}</span>
                {v.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">faq</h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-semibold">When does the board change?</dt>
              <dd className="text-muted">Midnight, New York time. A dive that crosses midnight finishes as an archive dive.</dd>
            </div>
            <div>
              <dt className="font-semibold">What is a streak?</dt>
              <dd className="text-muted">Consecutive days with at least one finished daily dive. Archive dives don&apos;t count.</dd>
            </div>
            <div>
              <dt className="font-semibold">Where is my data?</dt>
              <dd className="text-muted">
                Your logbook lives in this browser. The server only keeps an anonymous id, your dives, and answer counts.
              </dd>
            </div>
          </dl>
        </section>

        <p className="text-center">
          <Link href="/dive?mode=daily" className="btn btn-primary">
            ▼ Begin descent ▼
          </Link>
        </p>
      </div>
    </PageShell>
  );
}
