export type Transport = {
  status: string; checked_at: string; payment_pending?: boolean;
  timeline: { event: string; at: string }[];
};

const time = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata'
});

export function TransportReceipt({ transport, pending }: { transport: Transport; pending?: boolean }) {
  const latest = transport.timeline.at(-1);
  const code = latest?.event || transport.status;
  const label = ({
    DELIVERY_FAILED: 'Failed delivery reported',
    ADDRESS_UPDATED: 'Address updated',
    REATTEMPT_SCHEDULED: 'Reattempt scheduled',
    RTO_CONFIRMED: 'Return confirmed',
    CUSTOMER_OPTED_OUT: 'Customer opted out',
    PAYMENT_LINK_SENT: 'Prepaid selected'
  } as Record<string, string>)[code] || code.replaceAll('_', ' ');
  return <div className="transport-receipt">
    <strong>{pending ? 'Verification pending' : label}</strong>
    {transport.payment_pending && <span>Payment pending</span>}
    <small>{pending ? 'Last known status' : 'TMS status'} · {transport.status.replaceAll('_', ' ')}</small>
    <small>Checked at {time.format(new Date(transport.checked_at))} IST</small>
  </div>;
}
