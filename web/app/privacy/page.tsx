import { Footer, TopBar } from '@/components/Chrome';

export const metadata = { title: 'Privacy · Audio Twin Finder' };

export default function Privacy() {
  return (
    <>
      <TopBar />
      <main className="wrap prose">
        <h1>Privacy, in plain words</h1>
        <p>Audio Twin Finder is a fan-made site. It is <b>not</b> affiliated with Spotify and never connects to your Spotify account.</p>
        <h2>What we keep</h2>
        <p>The details from your twin card, the same details about you (city, country, age, star sign, listening time, join date), and the gift song. If you give an email, we store it encrypted and use it only to send your sign-in link and match updates. If you share a handle with a match, it is stored encrypted.</p>
        <h2>What we don&rsquo;t keep</h2>
        <p>No real names, no photos, no Spotify account data, no tracking or advertising cookies. Your IP address is used only briefly to stop spam and is never stored with your card.</p>
        <h2>Who sees what</h2>
        <p>Nobody can browse or search twin cards. Before a match, nobody sees anything about you. A possible twin sees only the gift song from <i>their own</i> card. After you <b>both</b> confirm, you each see the details that matched. A handle is shown only if you <b>both</b> share one.</p>
        <h2>Explore (optional)</h2>
        <p>Explore is <b>off unless you turn it on</b>. If you do, other people who also turned it on can see an alias (like &ldquo;Listener 7F3A&rdquo;), your country, your top 5 artists and songs, and how much your taste overlaps with theirs. Explore <b>never</b> shows your city, age, star sign, listening time, join date, email, handle or anything from your twin card. You can turn it off at any time.</p>
        <h2>Deleting</h2>
        <p>&ldquo;Delete my card&rdquo; removes your card, any match and any handle immediately. Every card is deleted automatically 90 days after launch.</p>
        <h2>Legal basis</h2>
        <p>We rely on your consent, which you can withdraw at any time by deleting your card. Data is hosted on Cloudflare and the site is served by Vercel, and may be processed outside your country.</p>
        <h2>Age</h2>
        <p>You must be 18 or older to use Audio Twin Finder.</p>
      </main>
      <Footer />
    </>
  );
}
