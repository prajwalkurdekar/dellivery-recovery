import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import './ops.css';

const statusLabels: Record<string, string> = {
  open: 'Open', escalated: 'Needs attention', pending: 'Verifying update', human: 'With an operator',
  resolved: 'Resolved', closed: 'Closed', opted_out: 'Opted out'
};
const reasonLabels: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: 'Missed delivery', ADDRESS_ISSUE: 'Incorrect address', COD_NOT_READY: 'Cash unavailable',
  CUSTOMER_REFUSED: 'Parcel declined', FUTURE_DELIVERY_REQUESTED: 'Requested later delivery'
};
const langLabels: Record<string, string> = { en: 'English', hinglish: 'Hinglish', hi: 'Hindi', ta: 'Tamil' };
const timelineLabels: Record<string, string> = {
  ndr_opened: 'Failed delivery reported', human_takeover: 'Operator took ownership', human_resolved: 'Operator resolved the case',
  message_agent: 'Assistant message', message_customer: 'Customer message', message_staff: 'Operator reply',
  tms_verified: 'TMS update verified', tms_rejected: 'TMS rejected the update', customer_confirmed: 'Customer confirmed a change',
  reminder: 'In-chat reminder sent', escalated: 'Escalated to the queue',
  post_resolution_request: 'Customer requested another change', customer_opted_out: 'Customer opted out'
};
type CaseRow = { id: string; awb: string; brand: string; reason: string; language: string; owner?: string;
  status: string; createdAt: string; updatedAt: string; priority: number };
type CaseDetail = CaseRow & {
  messages: { index: number; role: string; text: string; at: string; author?: string }[];
  timeline: { type: string; at: string; actor?: string; action?: string; date?: string; slot?: string }[];
  mine: boolean; pending: boolean; practice: boolean; customerPath?: string
};
type Queue = { cases: CaseRow[]; count: number; page: number; pageCount: number; guest: boolean; role: string; phrases: string[];
  metrics: { contacted: number; resolved: number; rescueRate: number; medianMinutes: number | null } };
type Translation = { text: string; source: string; target: string; redacted?: boolean };

const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const dateTime = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata'
});

async function opsRequest<T>(path: string, token = '', body?: object): Promise<T> {
  const response = await fetch('/api/ops' + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Couldn’t reach operations.');
  return result as T;
}

function Badge({ value }: { value: string }) {
  return <span className={`op-badge op-${value}`}>{statusLabels[value] || value}</span>;
}

export function Ops() {
  const [token, setToken] = useState(() => sessionStorage.getItem('dellivery.ops') || '');
  const [queue, setQueue] = useState<Queue | null>(null);
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get('case') || '');
  const [record, setRecord] = useState<CaseDetail | null>(null);
  const [status, setStatus] = useState('active');
  const [language, setLanguage] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<'conversation' | 'timeline'>('conversation');
  const [full, setFull] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ id: string; sourceText: string; value: Translation } | null>(null);
  const [translations, setTranslations] = useState<Record<string, Translation>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  const activeAction = useRef(false);
  const revision = useRef(0);
  const replyAttempt = useRef<{ caseId: string; text: string; id: string } | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  const renderedMessageCount = useRef('');
  const draft = drafts[selected] || '';
  const connection = useRef(0);

  const queuePath = '/queue?' + new URLSearchParams({ status, language, q: search, page: String(page) });

  useEffect(() => {
    if (!token) return;
    let disposed = false;
    const load = async () => {
      try {
        const value = await opsRequest<Queue>(queuePath, token);
        if (!disposed) setQueue(value);
      } catch (reason) {
        if (!disposed) setError((reason as Error).message);
      }
    };
    void load();
    const timer = setInterval(load, 5000);
    return () => { disposed = true; clearInterval(timer); };
  }, [token, queuePath]);

  useEffect(() => {
    if (!token || !selected) return;
    let disposed = false;
    const load = async () => {
      if (activeAction.current) return;
      const running = revision.current;
      try {
        const value = await opsRequest<CaseDetail>('/cases/' + selected, token);
        if (!disposed && running === revision.current && !activeAction.current) setRecord(value);
      } catch (reason) {
        if (!disposed) setError((reason as Error).message);
      }
    };
    void load();
    const timer = setInterval(load, 3000);
    return () => { disposed = true; clearInterval(timer); };
  }, [token, selected]);

  useEffect(() => {
    if (!feed.current || !record) return;
    const key = record.id + ':' + record.messages.length + ':' + panel;
    if (renderedMessageCount.current !== key) feed.current.scrollTop = feed.current.scrollHeight;
    renderedMessageCount.current = key;
  }, [record, panel]);

  async function connect(guest: boolean) {
    setBusy(true);
    setError('');
    try {
      const session = await opsRequest<{ token: string }>(guest ? '/guest' : '/login', '', guest ? {} : { email, password });
      sessionStorage.setItem('dellivery.ops', session.token);
      setToken(session.token);
      setPassword('');
    } catch (reason) {
      setError((reason as Error).message);
    } finally { setBusy(false); }
  }

  function selectCase(id: string) {
    revision.current++;
    setSelected(id);
    setRecord(null);
    setPreview(null);
    setPanel('conversation');
    setFull(false);
    setNotice('');
    setError('');
    history.replaceState(null, '', id ? '/ops?case=' + id : '/ops');
  }

  async function perform<T>(action: string, body: object, apply: (value: T) => void) {
    if (!selected || activeAction.current) return;
    const scope = connection.current;
    const version = ++revision.current;
    activeAction.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const value = await opsRequest<T>('/cases/' + selected + '/' + action, token, body);
      if (scope === connection.current && version === revision.current) apply(value);
    } catch (reason) {
      if (scope === connection.current && version === revision.current) setError((reason as Error).message);
    } finally {
      activeAction.current = false;
      if (scope === connection.current) setBusy(false);
    }
  }

  function send(text: string, target?: string) {
    if (!text.trim()) return;
    const previous = replyAttempt.current;
    const id = previous?.caseId === selected && previous.text === text ? previous.id : crypto.randomUUID();
    replyAttempt.current = { caseId: selected, text, id };
    void perform<CaseDetail>('reply', { text, message_id: id, target }, value => {
      setRecord(value);
      setDrafts(items => ({ ...items, [selected]: '' }));
      setPreview(null);
      replyAttempt.current = null;
      setNotice('Reply sent.');
    });
  }

  function translateDraft() {
    void perform<Translation>('translate', { text: draft }, value => {
      setPreview({ id: selected, sourceText: draft, value });
      setNotice('Review the translation before sending.');
    });
  }

  const readOnly = record && ['closed', 'resolved', 'opted_out'].includes(record.status);
  const metrics = queue?.metrics;
  const activePreview = preview?.id === selected && preview.sourceText === draft ? preview.value : null;
  const visibleTimeline = record?.timeline.filter(event => full || !event.type.startsWith('message_'));

  return <div className="ops-shell">
    <header className="ops-top">
      <a className="ops-brand" href="/"><span aria-hidden="true">D</span>Dellivery <small>Operations</small></a>
      {token && <div className="ops-session">
        <span>{queue?.guest ? 'Practice workspace' : queue?.role ? `Staff · ${queue.role}` : 'Workspace'}</span>
        <button type="button" onClick={() => {
          void opsRequest('/logout', token, {}).catch(() => {});
          connection.current++;
          sessionStorage.removeItem('dellivery.ops');
          setToken(''); setQueue(null); setDrafts({}); setTranslations({}); setBusy(false); selectCase('');
        }}>Sign out</button>
      </div>}
    </header>
    {!token ? <main className="ops-welcome">
      <p className="eyebrow">DELIVERY RECOVERY</p>
      <h1>Operations workspace</h1>
      <p>Review delivery issues, take over a conversation and trace the shipment history.</p>
      <div className="ops-entry-actions">
        <button className="op-primary" type="button" disabled={busy} onClick={() => void connect(true)}>Open guest dashboard</button>
        <button type="button" onClick={() => setShowLogin(!showLogin)}>Employee sign-in</button>
      </div>
      {showLogin && <form className="ops-login" onSubmit={(event: FormEvent) => { event.preventDefault(); void connect(false); }}>
        <label>Work email<input type="email" value={email} required onChange={event => setEmail(event.target.value)} autoComplete="username" /></label>
        <label>Password<input type="password" value={password} required onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>
        <button className="op-primary" disabled={busy}>Sign in</button>
      </form>}
      {error && <p role="alert" className="ops-error">{error}</p>}
    </main> : <main className="ops-main">
      <div className={`ops-overview ${selected ? 'has-selection' : ''}`}>
        <div className="ops-heading"><div><p className="eyebrow">NON-DELIVERY REPORTS</p><h1>Shipment queue</h1></div>
          <small><span className="live-indicator" />{queue ? 'Refreshes automatically' : 'Connecting'}</small>
        </div>
        <div className="ops-metrics" aria-label="Shipment metrics">
          <div><span>Contacted</span><strong>{metrics?.contacted ?? '—'}</strong></div>
          <div><span>Resolved</span><strong>{metrics?.resolved ?? '—'}</strong></div>
          <div title="Verified recovery actions as a share of contacted cases"><span>Recovery actions</span><strong>{metrics ? `${metrics.rescueRate}%` : '—'}</strong></div>
          <div><span>Median resolution</span><strong>{metrics?.medianMinutes == null ? '—' : `${metrics.medianMinutes} min`}</strong></div>
        </div>
      </div>
      {error && <p role="alert" className="ops-error">{error}</p>}
      <div className={`ops-grid ${selected ? 'has-selection' : ''}`}>
        <section className="ops-queue" aria-label="Shipment queue">
          <div className="ops-filters">
            <input type="search" aria-label="Search shipments" placeholder="Search AWB or brand" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
            <div>
              <select aria-label="Filter by status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
                <option value="active">All open cases</option><option value="all">All cases</option>
                <option value="escalated">Needs attention</option><option value="human">With an operator</option>
                <option value="pending">Verifying update</option><option value="resolved">Resolved</option><option value="opted_out">Opted out</option>
              </select>
              <select aria-label="Filter by language" value={language} onChange={e => { setLanguage(e.target.value); setPage(1); }}>
                <option value="">All languages</option>{Object.entries(langLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
              </select>
            </div>
          </div>
          <div className="ops-count">{queue?.count ?? '—'} {queue?.count === 1 ? 'shipment' : 'shipments'}</div>
          {queue?.cases.map(c => <button type="button" className="ops-row" key={c.id} aria-pressed={selected === c.id} onClick={() => selectCase(c.id)}>
            <span><strong>{c.awb}</strong><small>{c.brand}</small></span><Badge value={c.status} />
            <span className="ops-row-context">{reasonLabels[c.reason] || c.reason} <span>·</span> {langLabels[c.language]}</span>
          </button>)}
          {queue?.count === 0 && <p className="op-empty">No shipments match these filters.</p>}
          {queue && queue.pageCount > 1 && <nav className="ops-pagination" aria-label="Queue pages">
            <button type="button" disabled={queue.page <= 1} onClick={() => setPage(queue.page - 1)}>Previous</button>
            <span>{queue.page} of {queue.pageCount}</span>
            <button type="button" disabled={queue.page >= queue.pageCount} onClick={() => setPage(queue.page + 1)}>Next</button>
          </nav>}
        </section>
        <section className="ops-detail" aria-label="Shipment details">
          {selected && <button className="ops-back" onClick={() => selectCase('')} type="button">← Shipment queue</button>}
          {!record ? <div className="op-empty">{selected ? 'Loading shipment…' : 'Select a shipment to see its conversation and timeline.'}</div> : <>
            <header className="ops-detail-header">
              <div><p>{record.brand} · {langLabels[record.language]}</p><h2>{record.awb}</h2><Badge value={record.status} /></div>
              {record.customerPath && <a href={record.customerPath} target="_blank" rel="noreferrer">Open sample customer chat ↗</a>}
            </header>
            <div className="ops-tabs" role="group" aria-label="Shipment views">
              <button type="button" aria-pressed={panel === 'conversation'} onClick={() => setPanel('conversation')}>Conversation</button>
              <button type="button" aria-pressed={panel === 'timeline'} onClick={() => setPanel('timeline')}>Timeline</button>
            </div>
            {panel === 'timeline' ? <div className="ops-timeline">
              <label><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} /> Include conversation events</label>
              <ol>{visibleTimeline?.map((event, index) => <li key={index}>
                <time dateTime={event.at}>{dateTime.format(new Date(event.at))} IST</time>
                <strong>{timelineLabels[event.type] || event.type.replaceAll('_', ' ')}</strong>
                <span>{[event.actor, event.action, event.date, event.slot].filter(Boolean).join(' · ')}</span>
              </li>)}</ol>
            </div> : <>
              <div ref={feed} className="ops-thread" role="log" aria-label="Shipment conversation">
                {record.messages.map(message => {
                  const key = record.id + ':' + message.index;
                  return <article key={message.index} className={`op-message op-${message.role}`}>
                    <header><strong>{message.role === 'customer' ? 'Customer' : message.author || 'Delivery assistant'}</strong><time>{time.format(new Date(message.at))}</time></header>
                    <p>{message.text}</p>
                    {translations[key] && <div className="op-translation"><strong>English translation</strong><p>{translations[key].text}</p>
                      {translations[key].redacted && <small>Masked details are available in the original message.</small>}
                    </div>}
                    {message.role === 'customer' && !translations[key] && <button type="button" disabled={busy}
                      onClick={() => void perform<Translation>('translate', { message_index: message.index }, value => {
                        setTranslations(items => ({ ...items, [key]: value }));
                      })}>Translate to English</button>}
                  </article>;
                })}
              </div>
              <div className="ops-composer">
                {notice && <p role="status">{notice}</p>}
                {readOnly ? <p>This case is read-only.</p> : !record.mine ? <div className="op-takeover">
                  <p>{record.owner ? `${record.owner} owns this conversation.` : 'Take ownership to pause the assistant and reply directly.'}</p>
                  {!record.owner && <button type="button" className="op-primary" disabled={busy}
                    onClick={() => void perform<CaseDetail>('takeover', {}, value => { setRecord(value); setNotice('You own this conversation. The assistant is paused.'); })}>Take over</button>}
                </div> : <>
                  <div className="op-owner"><p>Assigned to you</p><button type="button" disabled={busy || record.pending}
                    onClick={() => void perform<CaseDetail>('resolve', {}, setRecord)}>Resolve case</button></div>
                  <label className="op-draft">Reply to customer
                    <textarea rows={3} value={draft} maxLength={3000} placeholder="Write a reply or choose a saved phrase" onChange={e => setDrafts(items => ({ ...items, [selected]: e.target.value }))} />
                  </label>
                  <select aria-label="Insert a saved reply" value="" onChange={e => { if (e.target.value) setDrafts(items => ({ ...items, [selected]: e.target.value })); }}>
                    <option value="">Insert a saved reply</option>{queue?.phrases.map(phrase => <option key={phrase}>{phrase}</option>)}
                  </select>
                  {activePreview && <div className="op-translation">
                    {activePreview.redacted && <p>Review and replace the [masked] text before sending.</p>}
                    <label>{langLabels[activePreview.target]} preview
                      <textarea rows={3} value={activePreview.text} onChange={e => setPreview({
                        id: selected, sourceText: draft, value: { ...activePreview, text: e.target.value }
                      })} /></label>
                  </div>}
                  <div className="op-reply-actions">
                    <button type="button" disabled={busy || !draft.trim()} onClick={translateDraft}>Translate to {langLabels[record.language]}</button>
                    <button className="op-primary" type="button" disabled={busy || !(activePreview?.text || draft).trim() || Boolean(activePreview?.text.includes('[masked]'))}
                      onClick={() => send(activePreview?.text || draft, activePreview?.target)}>{activePreview ? 'Send translation' : 'Send reply'}</button>
                  </div>
                </>}
              </div>
            </>}
          </>}
        </section>
      </div>
    </main>}
  </div>;
}
