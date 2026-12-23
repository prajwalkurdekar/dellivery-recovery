export const scenarios = {
  reschedule: 'CUSTOMER_NOT_REACHABLE',
  address: 'ADDRESS_ISSUE',
  cash: 'COD_NOT_READY',
  refused: 'CUSTOMER_REFUSED',
  future: 'FUTURE_DELIVERY_REQUESTED'
};

// The labeled practice chat never receives a live tenant key or makes a network call.
export class PracticeTms {
  async ndr(key, awb) {
    const [, scenario, language] = key.split(':');
    return {
      ndr_id: awb, awb, brand: 'Sample store', reason_code: scenarios[scenario],
      customer: { preferred_language: language }, address: { city: 'Bengaluru' }
    };
  }

  async shipment() {
    return { opted_out: false };
  }

  async request(_key, path) {
    const code = path.split('/').at(-1);
    return { serviceable: ['560038', '560001', '560034'].includes(code), city: 'Bengaluru' };
  }

  async apply(_key, _awb, action) {
    return action.type === 'payment-mode' ? { payment_mode: 'PREPAID_PENDING' } : {};
  }
}
