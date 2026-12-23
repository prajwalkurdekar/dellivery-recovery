import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, CalendarCheck2, Check, CheckCheck, ChevronDown, CircleCheck,
  Clock3, Languages, LayoutDashboard, Menu, MessageCircle, PackageCheck, QrCode,
  RotateCcw, Truck, X
} from 'lucide-react';
import evaluation from '../eval/results.json';
import { demoPath, languages, scenarios } from './landingContent';
import type { PreviewLanguage } from './landingContent';
import courierSmall from './courier-small.webp';
import logo from './dellivery.svg?inline';
import './landing.css';

const repository = 'https://github.com/prajwalkurdekar/dellivery-recovery';
type LanguageProps = { language: PreviewLanguage; onSelect: (language: PreviewLanguage) => void };

function Logo() {
  return <a className="home-logo" href="/" aria-label="Dellivery home">
    <img width="43" height="36" src={logo} alt="" />
    Dellivery
  </a>;
}

function Header({ demo }: { demo: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('focusin', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('focusin', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);
  return <header className="home-header" ref={header}>
    <div className="home-wrap home-nav">
      <Logo />
      <a href={demo} className="home-button nav-demo">Try demo <ArrowUpRight size={17} /></a>
      <button type="button" className="nav-toggle" ref={button} aria-expanded={open} aria-controls="site-links"
        aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => setOpen(!open)}>
        {open ? <X /> : <Menu />}
      </button>
      <nav id="site-links" className={open ? 'is-open' : ''} aria-label="Main navigation" onClick={() => setOpen(false)}>
        <a href="#workflow">How it works</a>
        <a href="#scenarios">Scenarios</a>
        <a href="#operations">Operations</a>
        <a href="#results">Results</a>
        <a className="nav-github" href={repository} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={16} /></a>
      </nav>
    </div>
  </header>;
}

function LanguagePicker({ language, onSelect }: LanguageProps) {
  return <div className="home-languages" role="group" aria-label="Preview language">
    <Languages aria-hidden="true" size={19} />
    {(Object.keys(languages) as PreviewLanguage[]).map(code => {
      const item = languages[code];
      return <button key={code} type="button" lang={item.lang} aria-pressed={code === language}
        aria-label={item.name === item.label ? item.name : item.label + ' · ' + item.name}
        onClick={() => onSelect(code)}>{item.label}</button>;
    })}
  </div>;
}

function Hero(props: LanguageProps) {
  const copy = languages[props.language];
  return <section className="home-hero" aria-labelledby="home-title">
    <div className="home-wrap hero-layout">
      <div className="hero-copy">
        <p className="hero-kicker"><Truck size={17} /> Delivery recovery for D2C brands</p>
        <h1 id="home-title">Fewer returns.<br /><span>More <span className="hero-emphasis">deliveries<svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true">
          <path d="M3 14C74 -1 217 -2 296 11C300 12 298 15 294 15C197 7 97 9 5 18C0 18 -1 16 3 14Z" fill="currentColor" />
        </svg></span>.</span></h1>
        <p className="hero-description">After a missed delivery, customers can chat in their own language to pick a new slot, fix an address or switch to prepaid.</p>
        <div className="hero-actions">
          <a className="home-button" href={demoPath(props.language)}>Try the live demo <ArrowRight size={19} /></a>
          <a className="home-button home-outline" href="/ops"><LayoutDashboard size={18} /> Open dashboard</a>
        </div>
        <LanguagePicker {...props} />
      </div>
      <div className="hero-art" role="group" aria-label="Sample rescheduling conversation">
        <svg className="hero-route" viewBox="0 0 660 528" fill="none" aria-hidden="true">
          <path d="M25 218C5 116 69 33 164 62C205 74 216 101 196 109C154 122 166 7 286 19S443 104 526 52" stroke="currentColor" strokeWidth="2" strokeDasharray="5 8" strokeLinecap="round" />
          <circle cx="25" cy="218" r="7" stroke="currentColor" strokeWidth="3" />
        </svg>
        <picture>
          <source media="(max-width: 540px)" srcSet={courierSmall} />
          <img className="hero-courier" src="/demo-hero.webp" srcSet={courierSmall + ' 790w, /demo-hero.webp 1402w'}
            sizes="(max-width: 820px) 510px, (min-width: 1480px) 700px, 49vw"
            alt="A courier riding a green scooter with a parcel" width="1402" height="1122" fetchPriority="high" />
        </picture>
        <div aria-live="polite" aria-atomic="true">
          <div key={props.language} lang={copy.lang}>
            <div className="hero-message">{copy.request}<CheckCheck size={17} /></div>
            <div className="hero-success">
              <div className="hero-success-icon"><CalendarCheck2 size={24} /></div>
              <div><strong>{copy.booked}</strong><span>{copy.slot}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

function Scenarios({ language }: { language: PreviewLanguage }) {
  return <section id="scenarios" className="home-scenarios" aria-labelledby="scenarios-title">
    <div className="home-wrap">
      <h2 id="scenarios-title" className="home-label">Try a delivery scenario</h2>
      <div className="scenario-links">
        {scenarios.map(({ id, name }, index) =>
          <a key={id} href={demoPath(language, id)}>
            <span className="scenario-art" style={{ backgroundPosition: (index * 25) + '% center' }} aria-hidden="true" />
            {name} <ArrowUpRight size={16} />
          </a>)}
      </div>
    </div>
  </section>;
}

function Workflow({ confirmed, onConfirm, ...languageProps }: LanguageProps & { confirmed: boolean; onConfirm: (value: boolean) => void }) {
  const { language } = languageProps;
  const copy = languages[language];
  return <section className="home-wrap home-section home-workflow" id="workflow" aria-labelledby="workflow-title">
    <div className="workflow-content">
      <p className="home-label">How it works</p>
      <h2 id="workflow-title">One chat can save<br />a delivery.</h2>
      <ol className="workflow-list">
        <li><h3>Start with the missed attempt</h3><p>When a driver reports a problem, the assistant asks the customer about that specific issue.</p></li>
        <li><h3>Agree on the next step</h3><p>The customer replies in their language. The assistant checks the details and asks for confirmation.</p></li>
        <li><h3>Update the shipment</h3><p>Dellivery verifies the change with the transport system and records it in the shipment timeline.</p></li>
      </ol>
    </div>
    <div className="workflow-preview">
      <div className="preview-chat" role="group" aria-label="Interactive example">
        <div className="preview-heading"><span><MessageCircle size={20} /></span>
          <strong>Delivery assistant</strong><small>Sample chat</small>
        </div>
        <div className="preview-body" lang={copy.lang} aria-live="polite">
          <p>{copy.greeting}</p>
          <p className="preview-customer">{copy.request}<CheckCheck size={15} /></p>
          <p>{copy.check}</p>
          {confirmed && <>
            <p className="preview-customer">{copy.confirm}<CheckCheck size={15} /></p>
            <p className="preview-booked"><CircleCheck size={18} />{copy.done}</p>
          </>}
        </div>
        <div className="preview-controls">
          <button type="button" className="preview-confirm" onClick={() => onConfirm(!confirmed)}>
            {confirmed ? <><RotateCcw size={16} /> Replay example</> : <><Check size={17} /><span lang={copy.lang}>{copy.confirm}</span></>}
          </button>
          <a href={demoPath(language)}>Open chat <ArrowUpRight size={15} /></a>
        </div>
      </div>
      <LanguagePicker {...languageProps} />
    </div>
  </section>;
}

function Operations({ confirmed, language }: { confirmed: boolean; language: PreviewLanguage }) {
  return <section id="operations" className="home-operations" aria-labelledby="operations-title">
    <div className="home-wrap home-section operations-layout">
      <div className="operations-text">
        <p className="home-label">For operations</p>
        <h2 id="operations-title">Step in when a customer needs you.</h2>
        <p>See every open shipment in one queue. Read the conversation, translate both ways and take over the chat with the full history in front of you.</p>
        <a className="home-button" href="/ops">Explore the dashboard <ArrowUpRight size={18} /></a>
      </div>
      <div className="operations-preview">
        <div className="timeline-heading">
          <div><span>Sample shipment</span><strong>DLV-24081</strong></div>
          <span className={'timeline-status' + (confirmed ? ' is-confirmed' : '')}>{confirmed ? 'Confirmed' : 'Awaiting reply'}</span>
        </div>
        <ol>
          <li><Truck size={18} /><span>Delivery attempt missed</span><time>10:24 AM</time></li>
          <li><MessageCircle size={18} /><span>Customer replied in {languages[language].name}</span><time>10:26 AM</time></li>
          {confirmed
            ? <li className="timeline-success"><PackageCheck size={18} /><span>Tomorrow evening booked</span><time>10:27 AM</time></li>
            : <li><Clock3 size={18} /><span>Waiting for slot confirmation</span><span>Pending</span></li>}
        </ol>
      </div>
    </div>
  </section>;
}

function Results() {
  return <section id="results" className="home-wrap home-section home-results" aria-labelledby="results-title">
    <div>
      <p className="home-label">Pilot results</p>
      <h2 id="results-title">Tested across<br />four languages.</h2>
      <p>We replayed the supplied sample conversations using the guided assistant and a simulated transport system. These scores measure decisions on those examples. Real delivery outcomes still need a field trial.</p>
    </div>
    <div className="home-report">
      <dl>
        <div><dt>Correct outcomes</dt><dd>{evaluation.correct}<span>/{evaluation.total}</span></dd></div>
        <div><dt>Opt-outs respected</dt><dd>{evaluation.stopPassed}<span>/{evaluation.byOutcome.opt_out.total}</span></dd></div>
        <div><dt>Duplicate updates</dt><dd>{evaluation.duplicates}</dd></div>
      </dl>
      <details>
        <summary>Evaluation and verification <ChevronDown size={19} /></summary>
        <table>
          <caption>Replay results by language</caption>
          <thead><tr><th scope="col">Language</th><th scope="col">Correct</th><th scope="col">Cases</th></tr></thead>
          <tbody>{Object.entries(evaluation.byLanguage).map(([language, group]) =>
            <tr key={language}><th scope="row">{languages[language as PreviewLanguage].name}</th><td>{group.correct}</td><td>{group.total}</td></tr>)}</tbody>
        </table>
        <p>The samples helped us tune the assistant. An independent sandbox check verified a single booking after a lost response and repeated confirmation.</p>
        <p>Cost per rescued shipment requires actual delivery outcomes and operating costs.</p>
        <a href={repository + '/blob/main/docs/evaluation.md'} target="_blank" rel="noreferrer">Read the evaluation report on GitHub <ArrowUpRight size={16} /></a>
      </details>
    </div>
  </section>;
}

export function Landing() {
  const [language, setLanguage] = useState<PreviewLanguage>('en');
  const [confirmed, setConfirmed] = useState(false);
  const demo = demoPath(language);
  useLayoutEffect(() => {
    // A shared section link can arrive before React has mounted its target.
    if (!location.hash || window.scrollY) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('.landing main > section')) target.scrollIntoView();
  }, []);

  return <div className="landing">
    <Header demo={demo} />
    <main>
      <Hero language={language} onSelect={setLanguage} />
      <Scenarios language={language} />
      <Workflow language={language} onSelect={setLanguage} confirmed={confirmed} onConfirm={setConfirmed} />
      <Operations language={language} confirmed={confirmed} />
      <Results />
    </main>
    <footer className="home-footer">
      <div className="home-wrap">
        <div className="home-pair">
          <QrCode size={32} />
          <div><h2>Try both sides of a delivery.</h2><p>Open the demo on a laptop and select “Pair a phone” to reply from your mobile.</p></div>
          <a className="home-button" href={demo}>Start a demo <ArrowRight size={18} /></a>
        </div>
        <div className="home-bottom">
          <Logo />
          <p>Delivery recovery pilot for AccioJob</p>
          <nav aria-label="Footer">
            <a href={demo}>Demo</a><a href="/ops">Operations</a><a href={repository} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a>
          </nav>
        </div>
      </div>
    </footer>
  </div>;
}
