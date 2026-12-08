import type { DebtorWithBalance, Transaction } from '../../types/models';
import {
  buildWhatsAppSummaryMessage,
  buildWhatsAppUrls,
  normalizeWhatsAppPhone,
} from '../whatsappService';

const BASE_DEBTOR: DebtorWithBalance = {
  id: 'debtor-1',
  business_id: null,
  name: 'Carlos Ramírez',
  nickname: 'Vecino',
  phone: '300 123 4567',
  notes: null,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  deleted_at: null,
  sync_status: 'pending',
  balance: 1200000, // $12.000 COP
  last_transaction_at: '2026-12-05T15:00:00.000Z',
};

const SAMPLE_TXS: Transaction[] = [
  {
    id: 'tx-2',
    debtor_id: 'debtor-1',
    business_id: null,
    type: 'payment',
    amount: 800000,
    detail: 'Abono efectivo',
    photo_local_uri: null,
    photo_remote_path: null,
    occurred_at: '2026-12-05T15:00:00.000Z',
    created_at: '2026-12-05T15:00:00.000Z',
    updated_at: '2026-12-05T15:00:00.000Z',
    deleted_at: null,
    sync_status: 'pending',
  },
  {
    id: 'tx-1',
    debtor_id: 'debtor-1',
    business_id: null,
    type: 'debt',
    amount: 2000000,
    detail: '2 sacos de arroz',
    photo_local_uri: null,
    photo_remote_path: null,
    occurred_at: '2026-12-01T10:00:00.000Z',
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    deleted_at: null,
    sync_status: 'pending',
  },
];

describe('whatsappService', () => {
  describe('normalizeWhatsAppPhone', () => {
    it('prepends default country code to local numbers', () => {
      expect(normalizeWhatsAppPhone('300 123 4567', '57')).toBe('573001234567');
      expect(normalizeWhatsAppPhone('(310)-555-8899', '+57')).toBe('573105558899');
    });

    it('preserves explicit international prefixes and avoids double-prefixing', () => {
      expect(normalizeWhatsAppPhone('+1 555 222 3333', '57')).toBe('15552223333');
      expect(normalizeWhatsAppPhone('0057 300 123 4567', '57')).toBe('573001234567');
      expect(normalizeWhatsAppPhone('573001234567', '57')).toBe('573001234567');
    });

    it('handles empty country code and missing phone gracefully', () => {
      expect(normalizeWhatsAppPhone('3001234567', '')).toBe('3001234567');
      expect(normalizeWhatsAppPhone(null, '57')).toBeNull();
      expect(normalizeWhatsAppPhone('   ', '57')).toBeNull();
    });
  });

  describe('buildWhatsAppSummaryMessage', () => {
    it('builds Spanish summary with pending balance and recent movements', () => {
      const msg = buildWhatsAppSummaryMessage({
        debtor: BASE_DEBTOR,
        transactions: SAMPLE_TXS,
        currencyCode: 'COP',
        language: 'es',
      });

      expect(msg).toContain('Hola Carlos Ramírez,');
      expect(msg).toContain('Saldo pendiente: $12.000');
      expect(msg).toContain('Abono efectivo');
      expect(msg).toContain('2 sacos de arroz');
      expect(msg).toContain('Deuda');
      expect(msg).toContain('Abono');
    });

    it('builds English summary for credit and settled balances', () => {
      const creditMsg = buildWhatsAppSummaryMessage({
        debtor: { ...BASE_DEBTOR, balance: -50000 },
        transactions: [],
        currencyCode: 'USD',
        language: 'en',
      });
      expect(creditMsg).toContain('Hi Carlos Ramírez,');
      expect(creditMsg).toContain('Credit balance: $500.00');

      const settledMsg = buildWhatsAppSummaryMessage({
        debtor: { ...BASE_DEBTOR, balance: 0 },
        transactions: [],
        currencyCode: 'USD',
        language: 'en',
      });
      expect(settledMsg).toContain('Your account is settled ($0).');
    });
  });

  describe('buildWhatsAppUrls', () => {
    it('uses wa.me with phone when available and contact picker URL when phone is null', () => {
      const withPhone = buildWhatsAppUrls('Hola', '573001234567');
      expect(withPhone.primaryUrl).toBe('https://wa.me/573001234567?text=Hola');

      const withoutPhone = buildWhatsAppUrls('Hola', null);
      expect(withoutPhone.primaryUrl).toBe('whatsapp://send?text=Hola');
      expect(withoutPhone.fallbackUrl).toBe('https://api.whatsapp.com/send?text=Hola');
    });
  });
});
