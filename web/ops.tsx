import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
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
const queueWidthKey = 'dellivery.ops.queueWidth';
const minQueueWidth = 268;
const defaultQueueWidth = 350;
const maxQueueWidth = 660;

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
  const [preferredWidth, setPreferredWidth] = useState(() => Number(localStorage.getItem(queueWidthKey)) || defaultQueueWidth);
  const [availableWidth, setAvailableWidth] = useState(1240);
  const [resizing, setResizing] = useState(false);
  const workspace = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; startX: number; width: number } | null>(null);
  const mobileActions = useRef<HTMLDetailsElement>(null);
  const activeAction = useRef(false);
  const revision = useRef(0);
  const replyAttempt = useRef<{ caseId: string; text: string; id: string } | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  const renderedMessageCount = useRef('');
  const followLatest = useRef(true);
  const draft = drafts[selected] || '';
  const connection = useRef(0);

  const queuePath = '/queue?' + new URLSearchParams({ status, language, q: search, page: String(page) });
  const queueMax = Math.max(minQueueWidth, Math.min(maxQueueWidth, Math.floor(availableWidth) - 414));
  const clampWidth = (width: number) => Math.round(Math.max(minQueueWidth, Math.min(queueMax, width)));
  const queueWidth = clampWidth(preferredWidth);

  function saveWidth(width: number) {
    const next = clampWidth(width);
    setPreferredWidth(next);
    localStorage.setItem(queueWidthKey, String(next));
  }

  useEffect(() => {
    const element = workspace.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [token]);

  useEffect(() => {
    if (!selected) return;
    const dismiss = (event: Event) => {
      const menu = mobileActions.current;
      if (menu?.open && (event instanceof KeyboardEvent
        ? event.key === 'Escape'
        : event.target instanceof Node && !menu.contains(event.target))) {
        menu.open = false;
        if (event instanceof KeyboardEvent) menu.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [selected]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      if (Math.abs(viewport.scale - 1) < .01) {
        document.documentElement.style.setProperty('--ops-viewport', `${viewport.height}px`);
      }
    };
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);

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
    if (!feed.current || !record) {
      renderedMessageCount.current = '';
      return;
    }
    const key = record.id + ':' + record.messages.length + ':' + panel;
    if (renderedMessageCount.current !== key) {
      followLatest.current = true;
      feed.current.scrollTop = feed.current.scrollHeight;
    }
    renderedMessageCount.current = key;
  }, [record, panel]);

  useEffect(() => {
    const thread = feed.current;
    if (!thread) return;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) thread.scrollTop = thread.scrollHeight;
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, [record?.id, panel]);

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

  function applyCaseUpdate(value: CaseDetail) {
    setRecord(previous => ({
      ...value,
      customerPath: value.customerPath || (previous?.id === value.id ? previous.customerPath : undefined)
    }));
  }

  function send(text: string, target?: string) {
    if (!text.trim()) return;
    const previous = replyAttempt.current;
    const id = previous?.caseId === selected && previous.text === text ? previous.id : crypto.randomUUID();
    replyAttempt.current = { caseId: selected, text, id };
    void perform<CaseDetail>('reply', { text, message_id: id, target }, value => {
      applyCaseUpdate(value);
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
  function caseActions(compact = false) {
    if (!record) return null;
    return <>
      {record.customerPath && <a href={record.customerPath} target="_blank" rel="noreferrer"
        onClick={() => { if (compact && mobileActions.current) mobileActions.current.open = false; }}>Open sample customer chat ↗</a>}
      {record.mine && !readOnly && <button type="button" disabled={busy || record.pending}
        onClick={() => {
          if (compact && mobileActions.current) mobileActions.current.open = false;
          void perform<CaseDetail>('resolve', {}, applyCaseUpdate);
        }}>Resolve case</button>}
    </>;
  }
  const hasActions = Boolean(record && (record.customerPath || (record.mine && !readOnly)));

  return <div className={`ops-shell ${token ? 'has-workspace' : ''} ${selected ? 'has-case' : ''}`}>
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
    </main> : <main ref={workspace} className={`ops-main ${selected ? 'has-selection' : ''} ${resizing ? 'is-resizing' : ''}`}
      style={{ '--ops-queue-width': `${queueWidth}px` } as CSSProperties}>
      <div id="ops-queue-pane" className="ops-sidebar">
      <div className="ops-overview">
        <div className="ops-heading"><div><p className="eyebrow">NON-DELIVERY REPORTS</p><h1>Shipment queue</h1></div>
          <small title="The queue refreshes automatically"><span className="live-indicator" />{queue ? 'Live' : 'Connecting'}</small>
        </div>
        <div className="ops-metrics" aria-label="Shipment metrics">
          <div><span>Contacted</span><strong>{metrics?.contacted ?? '—'}</strong></div>
          <div><span>Resolved</span><strong>{metrics?.resolved ?? '—'}</strong></div>
          <div title="Verified recovery actions as a share of contacted cases"><span>Recovery actions</span><strong>{metrics ? `${metrics.rescueRate}%` : '—'}</strong></div>
          <div><span>Median resolution</span><strong>{metrics?.medianMinutes == null ? '—' : `${metrics.medianMinutes} min`}</strong></div>
        </div>
      </div>
      {error && !selected && <p role="alert" className="ops-error">{error}</p>}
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
      </div>
        <div className="ops-divider" role="separator" aria-label="Resize shipment queue" aria-controls="ops-queue-pane"
          aria-orientation="vertical" aria-valuemin={minQueueWidth} aria-valuemax={queueMax} aria-valuenow={queueWidth}
          tabIndex={0} title="Drag to resize. Double-click to reset."
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, startX: event.clientX, width: queueWidth };
            setResizing(true);
          }}
          onPointerMove={event => {
            const start = drag.current;
            if (start?.id === event.pointerId) setPreferredWidth(clampWidth(start.width + event.clientX - start.startX));
          }}
          onPointerUp={event => {
            const start = drag.current;
            if (start?.id === event.pointerId) saveWidth(start.width + event.clientX - start.startX);
            drag.current = null;
            setResizing(false);
          }}
          onLostPointerCapture={() => { drag.current = null; setResizing(false); }}
          onDoubleClick={() => saveWidth(defaultQueueWidth)}
          onKeyDown={event => {
            const step = event.shiftKey ? 48 : 16;
            const targets: Record<string, number> = { ArrowLeft: queueWidth - step, ArrowRight: queueWidth + step,
              Home: minQueueWidth, End: queueMax, Enter: defaultQueueWidth };
            const target = targets[event.key];
            if (target === undefined) return;
            event.preventDefault();
            saveWidth(target);
          }}>
          <span aria-hidden="true" />
        </div>
        <section className="ops-detail" aria-label="Shipment details">
          {!record ? <div className="op-empty" role={error && selected ? 'alert' : undefined}>
            {selected && <button className="ops-back" aria-label="Shipment queue" onClick={() => selectCase('')} type="button">←</button>}
            {error && selected ? error : selected ? 'Loading shipment…' : 'Select a shipment to see its conversation and timeline.'}
          </div> : <>
            <header className="ops-detail-header">
              <button className="ops-back" aria-label="Shipment queue" onClick={() => selectCase('')} type="button">←</button>
              <div className="ops-shipment-heading"><p>{record.brand} · {langLabels[record.language]}</p>
                <div className="ops-shipment-title"><h2>{record.awb}</h2><Badge value={record.status} /></div>
              </div>
              <div className="ops-detail-actions">{caseActions()}</div>
              {hasActions && <details className="ops-mobile-actions" ref={mobileActions} key={record.id}>
                <summary aria-label="Case actions" title="Case actions">···</summary>
                <div className="ops-actions-menu">{caseActions(true)}</div>
              </details>}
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
              <div ref={feed} className="ops-thread" role="log" aria-label="Shipment conversation" tabIndex={0}
                onScroll={event => {
                  const thread = event.currentTarget;
                  followLatest.current = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 24;
                }}>
                {record.messages.map(message => {
                  const key = record.id + ':' + message.index;
                  return <article key={message.index} className={`op-message op-${message.role}`}>
                    <header><strong>{message.role === 'customer' ? 'Customer' : message.author || 'Delivery assistant'}</strong><time>{time.format(new Date(message.at))}</time></header>
                    <p>{message.text}</p>
                    {translations[key] && <div className="op-translation"><strong>English translation</strong><p>{translations[key].text}</p>
                      {translations[key].redacted && <small>The phone number is visible in the original message.</small>}
                    </div>}
                    {message.role === 'customer' && !translations[key] && <button type="button" disabled={busy}
                      onClick={() => void perform<Translation>('translate', { message_index: message.index }, value => {
                        setTranslations(items => ({ ...items, [key]: value }));
                      })}>Translate to English</button>}
                  </article>;
                })}
              </div>
              <div className="ops-composer">
                {error && <p role="alert" className="ops-error">{error}</p>}
                {notice && !activePreview && <p role="status" className="ops-composer-notice">{notice}</p>}
                {readOnly ? <p>This case is read-only.</p> : !record.mine ? <div className="op-takeover">
                  <p>{record.owner ? `${record.owner} owns this conversation.` : 'Take ownership to pause the assistant and reply directly.'}</p>
                  {!record.owner && <button type="button" className="op-primary" disabled={busy}
                    onClick={() => void perform<CaseDetail>('takeover', {}, value => { applyCaseUpdate(value); setNotice('You own this conversation. The assistant is paused.'); })}>Take over</button>}
                </div> : <>
                  <div className="op-composer-heading">
                    <label htmlFor={activePreview ? 'ops-translation-preview' : 'ops-reply-draft'}>
                      {activePreview ? `${langLabels[activePreview.target]} preview` : 'Reply to customer'}
                    </label>
                    <span>Assigned to you</span>
                  </div>
                  {activePreview
                    ? <textarea id="ops-translation-preview" rows={2} maxLength={3000} value={activePreview.text} onChange={e => setPreview({
                      id: selected, sourceText: draft, value: { ...activePreview, text: e.target.value }
                    })} />
                    : <textarea id="ops-reply-draft" rows={2} value={draft} maxLength={3000} placeholder="Write a reply" onChange={e => setDrafts(items => ({ ...items, [selected]: e.target.value }))} />}
                  <div className="op-composer-toolbar">
                    {activePreview
                      ? <button type="button" disabled={busy} onClick={() => setPreview(null)}>Edit original</button>
                      : <select aria-label="Insert a saved reply" value="" onChange={e => { if (e.target.value) setDrafts(items => ({ ...items, [selected]: e.target.value })); }}>
                        <option value="">Insert a saved reply</option>{queue?.phrases.map(phrase => <option key={phrase}>{phrase}</option>)}
                      </select>}
                    <div className="op-reply-actions">
                      {!activePreview && <button type="button" disabled={busy || !draft.trim()} onClick={translateDraft}>Translate to {langLabels[record.language]}</button>}
                      <button className="op-primary" type="button" disabled={busy || !(activePreview ? activePreview.text : draft).trim()}
                        onClick={() => send(activePreview ? activePreview.text : draft, activePreview?.target)}>
                        {activePreview ? 'Send translation' : 'Send reply'} <span aria-hidden="true">↗</span>
                      </button>
                    </div>
                  </div>
                </>}
              </div>
            </>}
          </>}
        </section>
    </main>}
  </div>;
}
