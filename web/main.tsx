import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Ops } from './ops';
import { Landing } from './landing';
import { PairDialog, PairPhone } from './pairing';
import type { PairInfo } from './pairing';
import { messageId, requestJson, RequestError } from './client';

const languageNames = { en: 'English', hinglish: 'Hinglish', hi: 'हिन्दी', ta: 'தமிழ்' } as const;
type Language = keyof typeof languageNames;
type Message = { role: 'agent' | 'customer' | 'staff'; text: string; at: string; author?: string; language?: Language };
type Chat = {
  conversation_id: string; practice: boolean; language: Language; manual_language: boolean;
  messages: Message[]; status: string; proposal: string | null; reason: string; read_only: boolean;
  control?: 'phone' | 'device'; paired_device?: boolean; pairing?: PairInfo; ops_path?: string; shipment_label?: string;
  timeline?: { type: string; at: string; action?: string; date?: string; slot?: string }[];
};

const scenarios = [
  { id: 'reschedule', label: 'Missed delivery' },
  { id: 'address', label: 'Incorrect address' },
  { id: 'cash', label: 'Cash unavailable' },
  { id: 'refused', label: 'Parcel declined' },
  { id: 'future', label: 'Requested later delivery' }
];

const copy = {
  en: {
    mention: 'Delivery assistant', input: 'Type a message…', send: 'Send', waiting: 'Checking your update…',
    auto: 'Automatic', confirm: 'Yes, correct', human: 'Talk to a person',
    readOnly: 'This conversation is read-only.', slot: 'Tomorrow morning',
    address: 'Flat 302, Shanti Apartments, near SBI ATM, pincode 560038',
    prepaid: 'I’d like to switch to prepaid', refused: 'I never ordered this. Please return it.',
    statuses: { open: 'Active', human: 'With a delivery specialist', resolved: 'Resolved', pending: 'Verification pending', escalated: 'With delivery team', opted_out: 'Opted out', closed: 'Closed' }
  },
  hinglish: {
    mention: 'Delivery assistant', input: 'Message likhiye…', send: 'Bhejein', waiting: 'Update check ho raha hai…',
    auto: 'Automatic', confirm: 'Haan, sahi hai', human: 'Talk to a person',
    readOnly: 'Is chat mein ab message nahi bhej sakte.', slot: 'Kal subah',
    address: 'Flat 302, Shanti Apartments, SBI ATM ke paas, pincode 560038',
    prepaid: 'Prepaid karna hai', refused: 'Maine order nahi kiya. Wapas bhejiye.',
    statuses: { open: 'Active', human: 'Delivery specialist ke paas', resolved: 'Case resolve ho gaya', pending: 'Update check ho raha hai', escalated: 'Delivery team ke paas', opted_out: 'Messages band', closed: 'Chat band' }
  },
  hi: {
    mention: 'डिलीवरी सहायक', input: 'संदेश लिखें…', send: 'भेजें', waiting: 'अपडेट की जाँच हो रही है…',
    auto: 'अपने आप', confirm: 'हाँ, सही है', human: 'इंसान से बात करें',
    readOnly: 'इस चैट में अब संदेश नहीं भेज सकते।', slot: 'कल सुबह',
    address: 'सही पता: Flat 302, Shanti Apartments, SBI ATM के पास, पिनकोड 560038',
    prepaid: 'प्रीपेड करना है', refused: 'मैंने ऑर्डर नहीं किया। वापस भेजें।',
    statuses: { open: 'सक्रिय', human: 'डिलीवरी कर्मचारी के पास', resolved: 'समाधान हो गया', pending: 'जाँच जारी है', escalated: 'डिलीवरी टीम के पास', opted_out: 'संदेश बंद', closed: 'बंद' }
  },
  ta: {
    mention: 'டெலிவரி உதவியாளர்', input: 'செய்தியை எழுதவும்…', send: 'அனுப்பு', waiting: 'மாற்றத்தைச் சரிபார்க்கிறோம்…',
    auto: 'தானாக', confirm: 'ஆம், சரி', human: 'மனிதரிடம் பேச வேண்டும்',
    readOnly: 'இந்த உரையாடலில் இனி செய்தி அனுப்ப முடியாது.', slot: 'நாளை காலை',
    address: 'முகவரி: Flat 302, Shanti Apartments, SBI ATM அருகில், அஞ்சல் குறியீடு 560038',
    prepaid: 'முன்பணம் செலுத்தும் முறைக்கு மாற வேண்டும்', refused: 'நான் ஆர்டர் செய்யவில்லை. திருப்பி அனுப்புங்கள்.',
    statuses: { open: 'செயலில்', human: 'டெலிவரி நிபுணரிடம்', resolved: 'தீர்க்கப்பட்டது', pending: 'சரிபார்ப்பு நிலுவையில்', escalated: 'டெலிவரி குழுவிடம்', opted_out: 'செய்திகள் நிறுத்தப்பட்டன', closed: 'முடிந்தது' }
  }
};

const call = requestJson<Chat>;
const privateChat = location.pathname === '/chat';
const customerApi = '/api/customer/conversation';
const timestamp = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

function App() {
  const [chat, setChat] = useState<Chat | null>(null);
  const [token, setToken] = useState('');
  const [scenario, setScenario] = useState(() => {
    const requested = new URLSearchParams(location.search).get('scenario');
    return scenarios.some(item => item.id === requested) ? requested! : 'reschedule';
  });
  const [selectedLanguage, setSelectedLanguage] = useState<Language>('en');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [pairOpen, setPairOpen] = useState(false);
  const [pairBusy, setPairBusy] = useState(false);
  const [pairError, setPairError] = useState('');
  const [expired, setExpired] = useState(false);
  const [showTimeline, setShowTimeline] = useState(() => matchMedia('(min-width: 741px)').matches);
  const operation = useRef(0);
  const activeSend = useRef(false);
  const activePair = useRef(false);
  const sendAttempt = useRef<{ token: string; text: string; id: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const threadKey = useRef('');
  const language = chat?.language || selectedLanguage;
  const ui = copy[language];

  function open(next = scenario, lang = selectedLanguage, resume = false) {
    const generation = ++operation.current;
    setBusy(true);
    setError('');
    setExpired(false);
    setDraft('');
    setToken('');
    setChat(null);
    sendAttempt.current = null;
    const hash = location.hash.slice(1);
    const key = 'dellivery.demo.' + next + '.' + lang;
    const saved = !privateChat && resume ? sessionStorage.getItem(key) : null;
    const startDemo = () => call('/api/demo/conversations', { body: { scenario: next, language: lang } });
    const request = privateChat ? call(customerApi, { token: hash })
      : saved ? call(customerApi, { token: saved }).catch(reason => {
        if (!(reason instanceof RequestError) || reason.status !== 404) throw reason;
        sessionStorage.removeItem(key);
        return startDemo();
      }) : startDemo();
    void request.then(value => {
      if (operation.current !== generation) return;
      setChat(value);
      setToken(privateChat ? hash : value.conversation_id);
      if (!privateChat) {
        sessionStorage.setItem(key, value.conversation_id);
        history.replaceState(null, '', '/demo?' + new URLSearchParams({ scenario: next, language: lang }));
      }
    }).catch((reason: Error) => {
      if (operation.current === generation) setError(reason.message);
    }).finally(() => {
      if (operation.current === generation) setBusy(false);
    });
  }

  useEffect(() => {
    const preferred = new URLSearchParams(location.search).get('language');
    open(scenario, Object.hasOwn(languageNames, preferred || '') ? preferred as Language : 'en', true);
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      const root = document.documentElement;
      if (Math.abs(viewport.scale - 1) < .01) root.style.setProperty('--chat-viewport', `${viewport.height}px`);
      else root.style.removeProperty('--chat-viewport');
    };
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    if (!token || expired) return;
    const timer = setInterval(() => {
      if (activeSend.current || activePair.current || (privateChat && document.visibilityState === 'hidden')) return;
      const generation = operation.current;
      void call(customerApi, { token }).then(value => {
        if (generation === operation.current && !activeSend.current && !activePair.current) setChat(value);
      }).catch(reason => {
        if (generation === operation.current && reason instanceof RequestError && reason.status === 404) {
          setExpired(true);
          setError('This chat link or pairing has ended.');
        }
      });
    }, 2200);
    return () => clearInterval(timer);
  }, [token, expired]);

  useEffect(() => {
    if (!chat || !log.current) return;
    const panel = log.current;
    const nextKey = `${chat.conversation_id}:${chat.messages.length}`;
    if (nextKey !== threadKey.current) panel.scrollTop = panel.scrollHeight;
    threadKey.current = nextKey;
  }, [chat]);

  async function update(body: { text?: string; language?: string; message_id?: string }) {
    if (!token || busy || activeSend.current || expired || chat?.control === 'phone') return;
    activeSend.current = true;
    const generation = ++operation.current;
    setBusy(true);
    setError('');
    try {
      const value = await call(customerApi, { token, body });
      if (generation === operation.current) {
        setChat(value);
        if (body.text !== undefined) {
          setDraft(current => current.trim() === body.text ? '' : current);
          sendAttempt.current = null;
        }
      }
    } catch (reason) {
      if (generation === operation.current) setError((reason as Error).message);
    } finally {
      activeSend.current = false;
      if (generation === operation.current) setBusy(false);
    }
  }

  function send(message: string) {
    const text = message.trim();
    if (!text || !token || busy || activeSend.current) return;
    const previous = sendAttempt.current;
    const id = previous?.text === text && previous.token === token ? previous.id : messageId();
    sendAttempt.current = { text, token, id };
    void update({ text, message_id: id });
  }

  async function pairAction(action: string, code?: string) {
    if (!token || activePair.current) return;
    activePair.current = true;
    setPairBusy(true);
    setPairError('');
    const generation = ++operation.current;
    try {
      const pair = await requestJson<PairInfo>('/api/demo/pair', { token, body: { action, code } });
      if (generation === operation.current) {
        setChat(value => value ? { ...value, pairing: pair, control: pair.state === 'paired' ? 'phone' : 'device' } : value);
      }
    } catch (reason) {
      setPairError((reason as Error).message);
    } finally {
      activePair.current = false;
      setPairBusy(false);
    }
  }

  const readOnly = chat?.read_only;
  const phoneControls = chat?.control === 'phone';
  const today = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format();
  const suggestion = today === 'Sat'
    ? { en: 'Day after tomorrow morning', hinglish: 'Parso subah', hi: 'परसों सुबह', ta: 'நாளை மறுநாள் காலை' }[language]
    : ui.slot;
  const prompts = chat?.proposal ? [{ label: ui.confirm, text: ui.confirm }]
    : chat?.status === 'open' ? [{ label: chat.reason === 'ADDRESS_ISSUE' ? 'Use sample address' : chat.reason === 'COD_NOT_READY'
      ? ui.prepaid : chat.reason === 'CUSTOMER_REFUSED' ? ui.refused : suggestion,
      text: chat.reason === 'ADDRESS_ISSUE' ? ui.address : chat.reason === 'COD_NOT_READY'
        ? ui.prepaid : chat.reason === 'CUSTOMER_REFUSED' ? ui.refused : suggestion }]
    : [];
  const status = ui.statuses[chat?.status as keyof typeof ui.statuses] || '';

  return (
    <main className={privateChat ? 'workspace private' : 'workspace demo-workspace'}>
      {!privateChat && <aside className="workspace-sidebar">
        <a className="wordmark" href="/" aria-label="Dellivery home"><span className="brand-mark" aria-hidden="true">D</span>Dellivery</a>
        <div className="intro">
          <p className="eyebrow">INTERACTIVE DEMO</p>
          <h1>Recover a<br className="desktop-break" /> missed delivery.</h1>
        </div>
        <label className="scenario-label" htmlFor="scenario">Delivery scenario</label>
        <select id="scenario" value={scenario} disabled={busy || pairBusy || Boolean(chat?.pairing && chat.pairing.state !== 'idle')} onChange={event => {
          setScenario(event.target.value);
          open(event.target.value, language);
        }}>
          {scenarios.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <p className="practice-note"><span aria-hidden="true" />Practice session · Sample shipments</p>
        <div className="demo-actions">
          <button type="button" disabled={!chat || busy} onClick={() => {
            setPairOpen(true);
            if (!chat?.pairing || chat.pairing.state === 'idle') void pairAction('start');
          }}>{phoneControls ? 'Phone connected' : chat?.pairing?.state === 'requested' ? 'Review phone request' : 'Pair a phone'}</button>
          {chat?.ops_path && <a className="ops-link" href={chat.ops_path} target="_blank" rel="noreferrer">Open in operations ↗</a>}
        </div>
        {chat?.timeline && <details className="demo-timeline" open={showTimeline} onToggle={event => setShowTimeline(event.currentTarget.open)}>
          <summary>Shipment timeline <span>{chat.shipment_label}</span></summary>
          <ol>{chat.timeline.map((event, index) => <li key={index}>
            <div>{({
              ndr_opened: 'Failed attempt reported', customer_confirmed: 'Customer confirmed',
              tms_verified: 'Simulated transport update', human_takeover: 'Operator took ownership',
              human_resolved: 'Operator resolved the case', escalated: 'Needs an operator',
              customer_opted_out: 'Customer opted out', reminder: 'Reminder posted'
            } as Record<string, string>)[event.type] || event.type.replaceAll('_', ' ')}
              {(event.date || event.action) && <small>{[event.action, event.date, event.slot].filter(Boolean).join(' · ')}</small>}
            </div><time dateTime={event.at}>{timestamp.format(new Date(event.at))}</time>
          </li>)}</ol>
        </details>}
      </aside>}
      <section className="chat" aria-label="Customer chat">
        <header className="chat-header">
          <div className="chat-avatar" aria-hidden="true">D</div>
          <div className="chat-identity"><h2>{ui.mention}</h2><p>{status || (busy ? 'Connecting…' : 'Dellivery')}</p></div>
          <select aria-label="Language" value={chat?.manual_language ? language : 'auto'} disabled={!chat || busy || phoneControls || expired} onChange={event => {
            const value = event.target.value;
            if (value !== 'auto') setSelectedLanguage(value as Language);
            void update({ language: value });
          }}>
            <option value="auto">{ui.auto}</option>
            {(Object.keys(languageNames) as Language[]).map(key => <option key={key} value={key}>{languageNames[key]}</option>)}
          </select>
        </header>
        <div ref={log} className="message-log" role="log" aria-live="polite" tabIndex={0}>
          <div className="log-inner">
            <p className="conversation-label">{privateChat ? 'Shipment conversation' : 'Sample shipment'}</p>
            {chat?.messages.map((message, index) => (
              <article className={`message ${message.role}`} key={index} lang={(message.language || language) === 'hinglish' ? 'hi-Latn' : message.language || language}>
                {message.role === 'staff' && <span className="staff-label">{message.author || ui.mention}</span>}
                <p>{message.text}</p><time dateTime={message.at}>{timestamp.format(new Date(message.at))}</time>
              </article>
            ))}
            {busy && chat && <p className="waiting" role="status">{ui.waiting}</p>}
          </div>
        </div>
        <div className="chat-footer">
          {chat?.paired_device && !expired && <button type="button" className="phone-disconnect" disabled={busy} onClick={async () => {
            try {
              await requestJson('/api/pair/end', { token, body: {} });
              ++operation.current;
              setExpired(true);
              setError('Phone disconnected. Scan a new QR code to reconnect.');
            } catch (reason) { setError((reason as Error).message); }
          }}>Disconnect phone</button>}
          {error && <div className="error" role="alert">{error} {!chat && <button type="button" onClick={() => open()}>Try again</button>}</div>}
          {phoneControls ? <p className="read-only" role="status">The paired phone controls customer replies.</p>
            : readOnly || expired ? <p className="read-only">{ui.readOnly}</p> : <>
            {chat && <div className="quick-replies" aria-label="Quick replies">
              {prompts.filter(prompt => chat.practice || chat.reason !== 'ADDRESS_ISSUE' || chat.proposal).map(prompt => (
                <button key={prompt.label} type="button" disabled={busy} onClick={() => send(prompt.text)}>{prompt.label}</button>
              ))}
              {chat.status === 'open' && <button type="button" onClick={() => send(ui.human)} disabled={busy}>{ui.human}</button>}
            </div>}
            <form onSubmit={(event: FormEvent) => { event.preventDefault(); send(draft); }}>
              <input value={draft} onChange={event => setDraft(event.target.value)} aria-label={ui.input}
                placeholder={ui.input} maxLength={3000} enterKeyHint="send" disabled={!chat} />
              <button className="send" type="submit" disabled={!chat || busy || !draft.trim()}>{ui.send}<span aria-hidden="true">↗</span></button>
            </form>
          </>}
        </div>
      </section>
      {pairOpen && !privateChat && <PairDialog pair={chat?.pairing} busy={pairBusy} error={pairError}
        onAction={(action, code) => void pairAction(action, code)} onClose={() => setPairOpen(false)} />}
    </main>
  );
}

const path = location.pathname;
createRoot(document.getElementById('root')!).render(path === '/ops' ? <Ops /> : path === '/pair' ? <PairPhone />
  : path === '/chat' || path === '/demo' ? <App /> : <Landing />);
