import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Smartphone, QrCode, ArrowUpRight, ChevronDown, Package, Unplug } from 'lucide-react';
import './styles.css';
import { Ops } from './ops';
import { Landing } from './landing';
import { PairDialog, PairPhone } from './pairing';
import type { PairInfo } from './pairing';
import { messageId, requestJson, RequestError } from './client';
import { TransportReceipt, type Transport } from './transport';

const languageNames = { en: 'English', hinglish: 'Hinglish', hi: 'हिन्दी', ta: 'தமிழ்' } as const;
type Language = keyof typeof languageNames;
type Message = { role: 'agent' | 'customer' | 'staff'; text: string; at: string; author?: string; language?: Language };
type Chat = {
  conversation_id: string; practice: boolean; language: Language; manual_language: boolean;
  messages: Message[]; status: string; proposal: string | null; reason: string; read_only: boolean;
  suggestions?: { label: string; text: string }[]; last_message_id?: string;
  control?: 'phone' | 'device'; paired_device?: boolean; pairing?: PairInfo; ops_path?: string; shipment_label?: string;
  demo_mode?: 'sandbox' | 'simulation'; sandbox_available?: boolean; transport?: Transport; verification_pending?: boolean;
  timeline?: { type: string; at: string; action?: string; date?: string; slot?: string; paymentPending?: boolean }[];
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
    readOnly: 'This conversation is read-only.', received: 'Sent to your delivery specialist',
    retry: 'Retry', reconnect: 'Reconnecting…', failed: 'Couldn’t confirm sending. Your message is saved here.',
    reset: 'Start fresh', unavailable: 'This chat link or pairing has ended.',
    statuses: { open: 'Active', human: 'With a delivery specialist', resolved: 'Resolved', pending: 'Verification pending', escalated: 'With delivery team', opted_out: 'Opted out', closed: 'Closed' }
  },
  hinglish: {
    mention: 'Delivery assistant', input: 'Message likhiye…', send: 'Bhejein', waiting: 'Update check ho raha hai…',
    auto: 'Automatic', confirm: 'Haan, sahi hai', human: 'Kisi insaan se baat karein',
    readOnly: 'Is chat mein ab message nahi bhej sakte.', received: 'Message delivery specialist ko bheja gaya',
    retry: 'Phir bhejein', reconnect: 'Dobara connect kar rahe hain…', failed: 'Message ka status nahi mila. Aapka message yahin hai.',
    reset: 'Nayi chat', unavailable: 'Yeh chat link ya pairing khatam ho gayi hai.',
    statuses: { open: 'Active', human: 'Delivery specialist ke paas', resolved: 'Case resolve ho gaya', pending: 'Update check ho raha hai', escalated: 'Delivery team ke paas', opted_out: 'Messages band', closed: 'Chat band' }
  },
  hi: {
    mention: 'डिलीवरी सहायक', input: 'संदेश लिखें…', send: 'भेजें', waiting: 'अपडेट की जाँच हो रही है…',
    auto: 'अपने आप', confirm: 'हाँ, सही है', human: 'इंसान से बात करें',
    readOnly: 'इस चैट में अब संदेश नहीं भेज सकते।', received: 'संदेश डिलीवरी कर्मचारी को भेज दिया गया है',
    retry: 'फिर भेजें', reconnect: 'फिर जुड़ रहे हैं…', failed: 'संदेश भेजने की पुष्टि नहीं मिली। आपका संदेश यहीं है।',
    reset: 'नई चैट', unavailable: 'यह लिंक या फ़ोन कनेक्शन समाप्त हो गया है।',
    statuses: { open: 'सक्रिय', human: 'डिलीवरी कर्मचारी के पास', resolved: 'समाधान हो गया', pending: 'जाँच जारी है', escalated: 'डिलीवरी टीम के पास', opted_out: 'संदेश बंद', closed: 'बंद' }
  },
  ta: {
    mention: 'டெலிவரி உதவியாளர்', input: 'செய்தியை எழுதவும்…', send: 'அனுப்பு', waiting: 'மாற்றத்தைச் சரிபார்க்கிறோம்…',
    auto: 'தானாக', confirm: 'ஆம், சரி', human: 'மனிதரிடம் பேச வேண்டும்',
    readOnly: 'இந்த உரையாடலில் இனி செய்தி அனுப்ப முடியாது.', received: 'டெலிவரி ஊழியருக்குச் செய்தி அனுப்பப்பட்டது',
    retry: 'மீண்டும் அனுப்பு', reconnect: 'மீண்டும் இணைக்கிறோம்…', failed: 'அனுப்பியதை உறுதி செய்ய முடியவில்லை. செய்தி இங்கே உள்ளது.',
    reset: 'புதிய உரையாடல்', unavailable: 'இந்த இணைப்பு முடிவடைந்தது.',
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
  const [offerFallback, setOfferFallback] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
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
  const atBottom = useRef(true);
  const language = chat?.language || selectedLanguage;
  const ui = copy[language];

  function open(next = scenario, lang = selectedLanguage, resume = false, fallback = false) {
    const generation = ++operation.current;
    setSelectedLanguage(lang);
    setOfferFallback(false);
    setBusy(true);
    setError('');
    setReconnecting(false);
    setExpired(false);
    setDraft('');
    setToken('');
    setChat(null);
    sendAttempt.current = null;
    const hash = location.hash.slice(1);
    const key = 'dellivery.demo.' + next + '.' + lang;
    const pendingKey = key + '.opening';
    const saved = !privateChat && resume && !fallback ? sessionStorage.getItem(key) : null;
    const startDemo = async () => {
      sessionStorage.removeItem(key);
      const start_id = (resume && sessionStorage.getItem(pendingKey)) || messageId();
      sessionStorage.setItem(pendingKey, start_id);
      history.replaceState(null, '', '/demo?' + new URLSearchParams({ scenario: next, language: lang }));
      const body = { scenario: next, language: lang, start_id, fallback };
      const start = () => call('/api/demo/conversations', { body, signal: AbortSignal.timeout(18000) });
      try {
        return await start();
      } catch (reason) {
        if (reason instanceof RequestError || generation !== operation.current) throw reason;
        // Repeat a dropped response with the same start ID, including across reloads.
        return start();
      }
    };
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
        sessionStorage.removeItem(pendingKey);
        history.replaceState(null, '', '/demo?' + new URLSearchParams({ scenario: next, language: lang }));
      }
    }).catch((reason: Error) => {
      if (operation.current !== generation) return;
      if (!privateChat && reason instanceof RequestError) {
        if (reason.status === 503 && sessionStorage.getItem(pendingKey)) setOfferFallback(true);
        if (reason.status === 410) sessionStorage.removeItem(pendingKey);
      }
      setError(reason instanceof RequestError ? reason.message : 'Couldn’t reach the chat. Check your connection and try again.');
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
    const root = document.documentElement;
    const resize = () => {
      const naturalScale = Math.abs(viewport.scale - 1) < .01;
      if (naturalScale) root.style.setProperty('--chat-viewport', `${viewport.height}px`);
      else root.style.removeProperty('--chat-viewport');
      root.classList.toggle('chat-compact', naturalScale && viewport.height <= 565);
      root.classList.toggle('chat-keyboard', naturalScale && viewport.height < window.innerHeight - 100);
    };
    resize();
    viewport.addEventListener('resize', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      root.style.removeProperty('--chat-viewport');
      root.classList.remove('chat-compact', 'chat-keyboard');
    };
  }, []);

  useEffect(() => {
    if (!token || expired) return;
    let checking = false;
    let closed = false;
    function refresh() {
      if (closed || checking || activeSend.current || activePair.current || (privateChat && document.visibilityState === 'hidden')) return;
      checking = true;
      const generation = operation.current;
      void call(customerApi, { token, signal: AbortSignal.timeout(8500) }).then(value => {
        if (closed || generation !== operation.current || activeSend.current || activePair.current) return;
        setChat(value);
        setReconnecting(false);
        const attempt = sendAttempt.current;
        if (attempt && value.last_message_id === attempt.id) {
          setDraft(current => current.trim() === attempt.text ? '' : current);
          setError('');
          sendAttempt.current = null;
        }
      }).catch(reason => {
        if (closed || generation !== operation.current) return;
        if (reason instanceof RequestError && reason.status === 404) {
          setExpired(true);
        } else setReconnecting(true);
      }).finally(() => { checking = false; });
    }
    const timer = setInterval(refresh, 2200);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [token, expired]);

  useEffect(() => {
    const panel = log.current;
    if (!panel) return;
    const resize = new ResizeObserver(() => {
      if (atBottom.current) panel.scrollTop = panel.scrollHeight;
    });
    resize.observe(panel);
    return () => resize.disconnect();
  }, []);

  useEffect(() => {
    if (!chat || !log.current) return;
    const panel = log.current;
    const nextKey = chat.conversation_id + ':' + chat.messages.length + ':' + busy + ':' + chat.language;
    if (nextKey !== threadKey.current) {
      atBottom.current = true;
      panel.scrollTop = panel.scrollHeight;
    }
    threadKey.current = nextKey;
  }, [chat, busy]);

  async function update(body: { text?: string; language?: string; message_id?: string }) {
    if (!token || busy || activeSend.current || expired || chat?.control === 'phone') return;
    activeSend.current = true;
    const generation = ++operation.current;
    setBusy(true);
    setError('');
    try {
      let value: Chat;
      try {
        value = await call(customerApi, { token, body, signal: AbortSignal.timeout(12000) });
      } catch (reason) {
        if (!body.message_id || (reason instanceof RequestError && reason.status < 500)) throw reason;
        // A lost response can follow a successful write. Retry the same message
        // ID so the server returns its original result without a second booking.
        setReconnecting(true);
        await new Promise(resolve => setTimeout(resolve, 600));
        value = await call(customerApi, { token, body, signal: AbortSignal.timeout(18000) });
      }
      if (generation === operation.current) {
        setReconnecting(false);
        setChat(value);
        if (body.text !== undefined) {
          setDraft(current => current.trim() === body.text ? '' : current);
          sendAttempt.current = null;
        }
      }
    } catch (reason) {
      if (generation !== operation.current) return;
      setReconnecting(false);
      if (reason instanceof RequestError && reason.status === 404) setExpired(true);
      else if (body.text && (!(reason instanceof RequestError) || reason.status >= 500)) {
        setError(ui.failed);
        setDraft(current => current || body.text || '');
      } else setError((reason as Error).message);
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
  useEffect(() => {
    if (!pairOpen || !phoneControls) return;
    const timer = window.setTimeout(() => setPairOpen(false), 1000);
    return () => window.clearTimeout(timer);
  }, [pairOpen, phoneControls]);
  const live = chat?.demo_mode === 'sandbox';
  const retryLive = !live && chat?.sandbox_available;
  const resetLabel = retryLive ? 'Start live' : ui.reset;
  const prompts = [...(chat?.proposal ? [{ label: ui.confirm, text: ui.confirm }] : []), ...(chat?.suggestions || [])];
  const status = ui.statuses[chat?.status as keyof typeof ui.statuses] || '';

  return (
    <main className={privateChat ? 'workspace private' : 'workspace demo-workspace'}>
      {!privateChat && <aside className="workspace-sidebar">
        <a className="wordmark" href="/" aria-label="Dellivery home"><span className="brand-mark" aria-hidden="true">D</span>Dellivery</a>
        <div className="intro">
          <p className="eyebrow">INTERACTIVE DEMO</p>
          <h1>{({
            address: 'Correct a delivery address.', cash: 'Switch to prepaid.',
            refused: 'Review a declined parcel.', future: 'Choose a later delivery.'
          } as Record<string, string>)[scenario] || 'Recover a missed delivery.'}</h1>
        </div>
        <label className="scenario-label" htmlFor="scenario">Delivery scenario</label>
        <select id="scenario" value={scenario} disabled={busy || pairBusy || Boolean(chat?.pairing && chat.pairing.state !== 'idle')} onChange={event => {
          setScenario(event.target.value);
          open(event.target.value, language);
        }}>
          {scenarios.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <div className={'demo-mode' + (live ? ' live' : '')} role="status">
          {chat ? <><strong>{live ? 'Live TMS sandbox' : 'Simulation'}</strong>
            <span>{live ? 'Use sample details only' : 'No TMS writes'}</span></>
            : busy ? 'Opening shipment…' : 'Shipment unavailable'}
        </div>
        {chat && <div className="demo-actions">
          {phoneControls && <span className="phone-status" role="status"><Smartphone size={17} aria-hidden="true"/>Phone connected</span>}
          <button className={phoneControls ? 'end-phone' : 'pair-trigger'} type="button" disabled={busy || pairBusy} onClick={() => {
            if (phoneControls) { void pairAction('end'); return; }
            setPairOpen(true);
            if (!chat.pairing || chat.pairing.state === 'idle') void pairAction('start');
          }}>{phoneControls ? <><Unplug size={16} aria-hidden="true"/>Disconnect</> : <><QrCode size={17} aria-hidden="true"/>{chat.pairing?.state === 'requested' ? 'Review phone request' : 'Pair a phone'}</>}</button>
          {chat.ops_path && <a className="ops-link" aria-label="Open in operations" href={chat.ops_path} target="_blank" rel="noreferrer">
            <span><span className="ops-prefix">Open in </span>operations</span><ArrowUpRight size={16} aria-hidden="true"/>
          </a>}
          {(chat.messages.length > 1 || !live) && chat.pairing?.state === 'idle' &&
            <button type="button" className={'demo-reset' + (retryLive ? ' retry-live' : '')} aria-label={resetLabel} title={resetLabel}
              disabled={busy || pairBusy} onClick={() => open(scenario, language)}>
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 4v6h6M3.5 10a9 9 0 1 1 2.1 8.4"/>
              </svg><span>{resetLabel}</span>
            </button>}
        </div>}
        {!pairOpen && pairError && <p className="pair-error" role="alert">{pairError}</p>}
        {chat?.timeline && <details className="demo-timeline" open={showTimeline} onToggle={event => setShowTimeline(event.currentTarget.open)}>
          <summary><Package size={17} aria-hidden="true"/>Shipment timeline <span>{chat.shipment_label}</span><ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="demo-history">
          {chat.transport && <TransportReceipt transport={chat.transport} pending={chat.verification_pending} />}
          <ol>{chat.timeline.map((event, index) => <li key={index}>
            <div>{({
              ndr_opened: 'Failed attempt reported', customer_confirmed: 'Customer confirmed',
              tms_verified: live ? 'TMS update verified' : 'Simulated transport update',
              tms_pending: 'Awaiting TMS verification', tms_rejected: 'TMS rejected the update', human_takeover: 'Operator took ownership',
              human_resolved: 'Operator resolved the case', escalated: 'Needs an operator', assistant_resumed: 'Assistant resumed',
              customer_opted_out: 'Customer opted out', reminder: 'Reminder posted'
            } as Record<string, string>)[event.type] || event.type.replaceAll('_', ' ')}
              {(event.date || event.action) && <small>{[event.action, event.date, event.slot, event.paymentPending && 'Payment pending'].filter(Boolean).join(' · ')}</small>}
            </div><time dateTime={event.at}>{timestamp.format(new Date(event.at))}</time>
          </li>)}</ol>
          </div>
        </details>}
      </aside>}
      <section className="chat" aria-label="Customer chat">
        <header className="chat-header">
          <div className="chat-avatar" aria-hidden="true">D</div>
          <div className="chat-identity"><h2>{ui.mention}</h2><p>{reconnecting ? ui.reconnect : status || (busy ? 'Connecting…' : 'Dellivery')}</p></div>
          <select aria-label="Language" value={chat?.manual_language ? language : 'auto'} disabled={!chat || busy || phoneControls || expired} onChange={event => {
            const value = event.target.value;
            if (value !== 'auto') setSelectedLanguage(value as Language);
            void update({ language: value });
          }}>
            <option value="auto">{ui.auto}</option>
            {(Object.keys(languageNames) as Language[]).map(key => <option key={key} value={key}>{languageNames[key]}</option>)}
          </select>
        </header>
        <div ref={log} className="message-log" role="log" aria-live="polite" tabIndex={0}
          onScroll={event => {
            const panel = event.currentTarget;
            atBottom.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 20;
          }}>
          <div className={chat ? 'log-inner' : 'log-inner opening-chat'}>
            {chat && <p className="conversation-label">{chat.demo_mode
              ? (live ? 'TMS sandbox · ' + chat.shipment_label + ' · Use sample details' : 'Simulation · Sample shipment')
              : 'Shipment conversation'}</p>}
            {!chat && busy && <p role="status" className="waiting">{privateChat ? 'Connecting…' : 'Opening your demo shipment…'}</p>}
            {!chat && error && <div className="opening-error" role="alert">
              <strong>{privateChat ? 'Couldn’t open this chat' : 'Couldn’t open the shipment'}</strong>
              <p>{error}</p>
              <div className="demo-retry">
                <button type="button" onClick={() => open(scenario, selectedLanguage, true)}>Try again</button>
                {offerFallback && <button type="button" onClick={() => open(scenario, selectedLanguage, true, true)}>Use simulation</button>}
              </div>
            </div>}
            {chat?.messages.map((message, index) => (
              <article className={`message ${message.role}`} key={index} lang={(message.language || language) === 'hinglish' ? 'hi-Latn' : message.language || language}>
                {message.role === 'staff' && <span className="staff-label">{message.author || ui.mention}</span>}
                <p>{message.text}</p><time dateTime={message.at}>{timestamp.format(new Date(message.at))}</time>
              </article>
            ))}
            {busy && chat && <p className="waiting" role="status">{reconnecting ? ui.reconnect : ui.waiting}</p>}
            {!busy && chat?.status === 'human' && chat.messages.at(-1)?.role === 'customer' &&
              <p className="waiting received" role="status">{ui.received}</p>}
          </div>
        </div>
        <div className="chat-footer">
          {chat?.paired_device && !expired && <div className="phone-mode">
            <span>{live ? 'TMS sandbox · ' + chat.shipment_label : 'Simulation'}</span>
            <button type="button" className="phone-disconnect" disabled={busy} onClick={async () => {
            try {
              await requestJson('/api/pair/end', { token, body: {} });
              ++operation.current;
              setExpired(true);
              setError('Phone disconnected. Scan a new QR code to reconnect.');
            } catch (reason) { setError((reason as Error).message); }
          }}>Disconnect phone</button></div>}
          {chat && (error || expired) && <div className="error" role="alert">{error || ui.unavailable}
            {!expired && sendAttempt.current && error === ui.failed && <button type="button" disabled={busy}
              onClick={() => send(sendAttempt.current?.text || '')}>{ui.retry}</button>}
          </div>}
          {!chat ? null : phoneControls ? <p className="read-only" role="status">The paired phone controls customer replies.</p>
            : readOnly || expired ? <p className="read-only">{ui.readOnly}</p> : <>
            {chat && <div className="quick-replies" key={prompts.map(p => p.label).join('|')} aria-label="Quick replies">
              {prompts.map(prompt => (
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
