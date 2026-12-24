import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { requestJson, RequestError } from './client';
import './pairing.css';

export type PairInfo = {
  state: 'idle' | 'offered' | 'requested' | 'paired'; origin?: string; path?: string; code?: string; expires_at?: number;
};

export function PairDialog({ pair, busy, error, onAction, onClose }: {
  pair?: PairInfo; busy: boolean; error: string;
  onAction: (action: string, code?: string) => void; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState('');
  const [qrError, setQrError] = useState('');
  const link = pair?.path ? new URL(pair.path, pair.origin || location.origin).href : '';
  const localOnly = link && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(link).hostname);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (!link) return;
    let current = true;
    void QRCode.toDataURL(link, { width: 244, margin: 3, color: { dark: '#112a23', light: '#ffffff' } })
      .then(data => { if (current) { setImage(data); setQrError(''); } })
      .catch(() => { if (current) { setImage(''); setQrError('The QR image could not load. Use the pairing link below.'); } });
    return () => { current = false; };
  }, [link]);

  return <dialog className="pair-dialog" ref={dialog} onCancel={onClose} aria-labelledby="pair-title">
    <header><div><p className="eyebrow">TWO-DEVICE DEMO</p><h2 id="pair-title">{pair?.state === 'paired' ? 'Phone connected' : 'Pair a phone'}</h2></div>
      <button type="button" aria-label="Close pairing dialog" onClick={onClose}>×</button></header>
    {pair?.state === 'offered' && <>
      <p>Scan this code with your phone, then approve the request here. The invitation expires in five minutes.</p>
      {image && <img className="pair-qr" src={image} width="244" height="244" alt="QR code for this demonstration shipment" />}
      <a className="pair-link" href={link} target="_blank" rel="noreferrer">Open pairing link ↗</a>
      {localOnly && <p className="pair-note">This link uses localhost. To scan with a physical phone, open the demo through its network address.</p>}
      <button type="button" className="pair-secondary" disabled={busy} onClick={() => onAction('end')}>Cancel invitation</button>
    </>}
    {pair?.state === 'requested' && <>
      <p>Check that your phone shows this code before approving.</p>
      <div className="pair-code">{pair.code}</div>
      <div className="pair-buttons"><button type="button" className="pair-secondary" disabled={busy} onClick={() => onAction('end')}>Decline</button>
        <button type="button" className="pair-primary" disabled={busy} onClick={() => onAction('approve', pair.code)}>Approve phone</button></div>
    </>}
    {pair?.state === 'paired' && <>
      <p>The phone can send customer messages. You can keep watching the chat and open operations from this screen.</p>
      <button type="button" className="pair-secondary" disabled={busy} onClick={() => onAction('end')}>Disconnect phone</button>
    </>}
    {(!pair || pair.state === 'idle') && <button type="button" className="pair-primary" disabled={busy} onClick={() => onAction('start')}>Create pairing code</button>}
    {(error || qrError) && <p className="pair-error" role="alert">{error || qrError}</p>}
  </dialog>;
}

export function PairPhone() {
  const [invitation] = useState(() => location.hash.slice(1));
  const [code, setCode] = useState('');
  const [phoneToken, setPhoneToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function request() {
    setError('');
    setBusy(true);
    try {
      const result = await requestJson<{ code: string; phone_token: string }>('/api/pair/request', { body: { invite: invitation } });
      setCode(result.code);
      setPhoneToken(result.phone_token);
      history.replaceState(null, '', '/pair');
    } catch (reason) {
      setError((reason as Error).message);
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!phoneToken) return;
    let closed = false;
    const timer = setInterval(async () => {
      try {
        const result = await requestJson<{ state: string; path?: string }>('/api/pair/status', { token: phoneToken });
        if (!closed && result.state === 'paired' && result.path) location.replace(result.path);
      } catch (reason) {
        if (!closed && reason instanceof RequestError && reason.status === 404) {
          setError(reason.message);
          setPhoneToken('');
          setCode('');
        }
      }
    }, 1100);
    return () => { closed = true; clearInterval(timer); };
  }, [phoneToken]);

  return <main className="phone-pair-screen">
    <a className="wordmark" href="/"><span className="brand-mark" aria-hidden="true">D</span>Dellivery</a>
    <section>
      <p className="eyebrow">DEMO SHIPMENT</p>
      <h1>{code ? 'Waiting for approval' : 'Join the delivery chat'}</h1>
      {code ? <><p>Check that this code matches the one on the laptop, then approve the connection there.</p><div className="pair-code" role="status">{code}</div></>
        : !error && <><p>Reply from this phone. Use sample details only. Confirmed changes may be sent to the TMS sandbox.</p>
          <button type="button" className="pair-primary" disabled={busy || !/^[a-f0-9]{48}$/u.test(invitation)} onClick={() => void request()}>Request pairing</button></>}
      {error && <p className="pair-error" role="alert">{error}</p>}
      {!invitation && !code && !error && <p>Scan the QR code from the laptop to join.</p>}
    </section>
  </main>;
}
