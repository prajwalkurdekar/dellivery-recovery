import './landing.css';
import evaluation from '../eval/results.json';

const repository = 'https://github.com/prajwalkurdekar/dellivery-recovery';
const languageNames: Record<string, string> = { en: 'English', hinglish: 'Hinglish', hi: 'Hindi', ta: 'Tamil' };

export function Landing() {
  return <div className="landing">
    <header className="landing-nav landing-wrap">
      <a className="wordmark" href="/" aria-label="Dellivery home"><span className="brand-mark" aria-hidden="true">D</span>Dellivery</a>
      <nav aria-label="Main navigation">
        <a href="#workflow">How it works</a>
        <a href="/ops">Operations</a>
        <a className="landing-cta" href="/demo">Try demo <span aria-hidden="true">↗</span></a>
      </nav>
    </header>

    <main>
      <section className="landing-hero landing-wrap" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span aria-hidden="true" /> DELIVERY RECOVERY</p>
          <h1 id="landing-title">Missed delivery.<br /><em>Another chance.</em></h1>
          <p className="landing-lede">A chat that helps customers fix a missed delivery in their language, with every confirmed change tracked by the operations team.</p>
          <div className="landing-hero-actions">
            <a className="landing-cta" href="/demo">Try the live demo <span aria-hidden="true">↗</span></a>
            <a className="landing-secondary" href="/ops">Open dashboard</a>
          </div>
          <p className="landing-small"><span aria-hidden="true">◉</span> Instant access · Sample shipments · Optional phone pairing</p>
        </div>
        <div className="landing-hero-art" aria-label="Example of a confirmed delivery update">
          <div className="landing-photo" role="img" aria-label="A courier handing a parcel to a customer" />
          <div className="landing-example">
            <div className="landing-example-head"><span className="landing-example-icon" aria-hidden="true">✓</span>
              <div><strong>Reattempt confirmed</strong><small>Illustrative shipment</small></div></div>
            <span>Tomorrow · Morning slot</span>
          </div>
        </div>
      </section>

      <section id="workflow" className="landing-flow">
        <div className="landing-wrap landing-section">
          <div className="landing-section-title"><p className="landing-kicker">HOW IT WORKS</p><h2>From missed attempt to verified update.</h2></div>
          <div className="landing-steps">
            <article><span aria-hidden="true">↳</span><h3>Open the conversation</h3><p>The transport event tells Dellivery why the first attempt failed.</p></article>
            <article><span aria-hidden="true">≋</span><h3>Confirm the next step</h3><p>The customer can correct an address, choose a slot, switch to prepaid, or decline delivery.</p></article>
            <article><span aria-hidden="true">✓</span><h3>Verify the outcome</h3><p>Operations sees the confirmed action, transport status, and shipment timeline together.</p></article>
          </div>
        </div>
      </section>

      <section className="landing-wrap landing-section landing-features" aria-labelledby="feature-title">
        <div className="landing-section-title"><p className="landing-kicker">CUSTOMER CHAT AND OPERATIONS</p><h2 id="feature-title">One shipment. Two views.</h2></div>
        <div className="landing-feature-grid">
          <article className="landing-feature-card">
            <h3>Chat in the customer’s language</h3>
            <p>Type a custom reply or use a quick response. The chat supports English, Hinglish, Hindi and Tamil.</p>
            <div className="landing-languages"><span>English</span><span>Hinglish</span><span lang="hi">हिन्दी</span><span lang="ta">தமிழ்</span></div>
          </article>
          <article className="landing-feature-card dark">
            <h3>Give operations the full history</h3>
            <p>Review the queue, take over a conversation and preview translations before sending a reply. Pair a phone to try both sides of the same shipment.</p>
            <a href="/ops">Explore the operations dashboard ↗</a>
          </article>
        </div>
      </section>

      <section className="landing-proof landing-wrap landing-section" aria-labelledby="proof-title">
        <div className="landing-section-title"><p className="landing-kicker">TEST EVIDENCE</p><h2 id="proof-title">See what has been verified.</h2><p>Sample shipments demonstrate the workflow. They do not measure actual delivery recovery.</p></div>
        <details>
          <summary>Evaluation and verification</summary>
          <p><strong>{evaluation.correct}/{evaluation.total} correct</strong> on the supplied conversation replay with the guided agent and simulated transport.</p>
          <table className="landing-evaluation-table">
            <caption>Replay results by language</caption>
            <thead><tr><th scope="col">Language</th><th scope="col">Correct</th><th scope="col">Cases</th></tr></thead>
            <tbody>{Object.entries(evaluation.byLanguage).map(([language, group]) =>
              <tr key={language}><th scope="row">{languageNames[language]}</th><td>{group.correct}</td><td>{group.total}</td></tr>)}</tbody>
          </table>
          <ul>
            <li><strong>Transport write-back.</strong> The sandbox smoke test verified one booking after a lost write response and repeated confirmation.</li>
            <li><strong>STOP.</strong> {evaluation.stopPassed}/{evaluation.byOutcome.opt_out.total} opt-out cases passed in the replay.</li>
            <li><strong>Cost per rescue.</strong> Pending verified delivery outcomes and measured costs.</li>
          </ul>
          <p className="landing-evaluation-note">The supplied conversations informed fixes. The repository records the test conditions and limitations.</p>
          <a href={repository + '/blob/main/docs/evaluation.md'}>Read the evaluation report on GitHub ↗</a>
        </details>
      </section>
    </main>

    <footer className="landing-footer">
      <div className="landing-wrap">
        <a className="wordmark" href="/"><span className="brand-mark" aria-hidden="true">D</span>Dellivery</a>
        <p>Delivery recovery pilot for AccioJob.</p>
        <nav aria-label="Footer"><a href="/demo">Demo</a><a href="/ops">Operations</a><a href={repository}>GitHub ↗</a></nav>
      </div>
    </footer>
  </div>;
}
