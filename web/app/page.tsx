import Link from 'next/link';
import { Footer, TopBar } from '@/components/Chrome';
import { ArrowRight, Check, EyeOff, Hourglass, Lock, Plus, Swap, Trash } from '@/components/Icons';
import { Stats } from '@/components/Stats';
import { TwinCard } from '@/components/TwinCard';
import { WorldMap } from '@/components/WorldMap';

// Illustrative example cards (not real people).
const yours = { city: 'lisbon', country: 'PT', age: 27, sign: 'leo', listenTime: 'late_night', joinYear: 2015, joinMonth: 4 };
const theirs = { city: 'são paulo', country: 'BR', age: 25, sign: 'pisces', listenTime: 'evening', joinYear: 2013, joinMonth: 9 };

const faqs = [
  ['Is this Spotify?', 'No. Audio Twin Finder is a fan-made site with no connection to Spotify. Spotify doesn’t share who your twin is, with us or anyone else, so the only way to find each other is for both of you to post.'],
  ['Why do you ask for my own details too?', 'Your twin’s card describes you: your city, age, sign, listening time and when you joined. We only call it a match when your card describes them and their card describes you. That two-way check stops strangers from being matched by accident.'],
  ['What does my twin see?', 'Before a match: nothing, not even that you exist. When we think we’ve found them, you each answer one question about a gift song. Only if you both say yes do you see the details that matched. A handle is shared only if you both choose to share one.'],
  ['What if it’s the wrong person?', 'Tap “Not my twin” at any step. The match closes for both of you, you’re never paired again, and we keep listening for your real twin.'],
  ['What is Explore?', 'An optional page where people who switch it on can see each other’s top 5 artists and songs, under an alias with just a country. It never shows anything from your twin card, it’s off unless you turn it on, and you can hide yourself anytime.'],
  ['Will my twin actually be here?', 'Honestly, maybe not. It only works if they post too. Sharing this site (not your card) is the best way to raise the odds.'],
];

export default function Home() {
  return (
    <>
      <TopBar />
      <main>
        <section className="wrap hero">
          <div>
            <h1>Somewhere, someone got <em>you</em> as their Audio Twin.</h1>
            <p className="hero-lede">Post what your twin card says. If your twin posts theirs too, the two cards point at each other, and we tell you both. Your card is never public, and nobody can search for you by it.</p>
            <div className="hero-actions">
              <Link href="/post/" className="btn">Post my twin card <ArrowRight /></Link>
              <Link href="/me/" className="btn ghost">I already posted</Link>
            </div>
            <Stats />
          </div>
          <div className="pair" aria-label="Example: two twin cards that describe each other">
            <TwinCard who="Your card says" data={theirs} tone="tangerine" />
            <span className="pair-arrows"><Swap /></span>
            <TwinCard who="Their card says" data={yours} tone="lilac" />
          </div>
        </section>

        <section className="wrap band" aria-labelledby="map" style={{ paddingTop: 0 }}>
          <h2 id="map">Where listeners are looking from.</h2>
          <p className="sub">Every dot is a country, sized by how many people posted their card from there. Your twin lives somewhere else.</p>
          <WorldMap />
        </section>

        <section className="wrap band" aria-labelledby="how">
          <h2 id="how">Two cards. Pointing at each other.</h2>
          <p className="sub">Wrapped paired you with a listener in another country and showed each of you a few details. Here, those details meet in the middle.</p>
          <div className="steps">
            <div className="step">
              <h3>You post your card.</h3>
              <p>Type in your twin&rsquo;s city, age, sign, listening time and join date, plus the same details about you. Add your own top 5 artists and songs if you like. About a minute.</p>
            </div>
            <div className="step">
              <h3>Your twin posts theirs.</h3>
              <p>Their card describes you, yours describes them. We only match when both line up, so look-alikes don&rsquo;t slip through.</p>
            </div>
            <div className="step">
              <h3>You both decide.</h3>
              <p>No exact twin yet? We show close matches as a percentage, like 82%. Either of you can say yes, see what matched, and swap a handle, or walk away.</p>
            </div>
          </div>
        </section>

        <section className="wrap band" aria-labelledby="promise">
          <div className="promise">
            <h2 id="promise">Found only if you both want to be.</h2>
            <ul>
              <li><EyeOff /><span><b>Your card is never public.</b> No one can browse or search twin cards. You only ever hear about your own match. Sharing your music taste in Explore is optional and off by default.</span></li>
              <li><Lock /><span><b>No real names.</b> Just what&rsquo;s already on the card. No email needed.</span></li>
              <li><Check /><span><b>Two yeses, every step.</b> The reveal and the handle swap each need both of you.</span></li>
              <li><Trash /><span><b>Delete in one tap.</b> Your card and everything linked to it is gone immediately.</span></li>
              <li><Hourglass /><span><b>Everything expires.</b> All cards are wiped 90 days after launch.</span></li>
              <li><Swap /><span><b>Not Spotify.</b> A fan-made site. We never touch your Spotify account.</span></li>
            </ul>
          </div>
        </section>

        <section className="wrap band" aria-labelledby="faq">
          <h2 id="faq">Questions</h2>
          <div className="faq">
            {faqs.map(([q, a]) => (
              <details key={q}><summary>{q}<Plus /></summary><p>{a}</p></details>
            ))}
          </div>
          <div className="hero-actions">
            <Link href="/post/" className="btn">Post my twin card <ArrowRight /></Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
