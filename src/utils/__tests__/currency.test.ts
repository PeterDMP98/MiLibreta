import {
  centsToEditableString,
  formatCents,
  parseDisplayAmountToCents,
} from '../currency';

describe('currency utilities (centésimas x 100)', () => {
  describe('parseDisplayAmountToCents', () => {
    it('parses COP whole amounts with or without thousands separators', () => {
      expect(parseDisplayAmountToCents('15000', 'COP')).toBe(1500000);
      expect(parseDisplayAmountToCents('15.000', 'COP')).toBe(1500000);
      expect(parseDisplayAmountToCents('$ 1.250.500', 'COP')).toBe(125050000);
    });

    it('parses USD decimal amounts cleanly without floating-point drift', () => {
      expect(parseDisplayAmountToCents('12.50', 'USD')).toBe(1250);
      expect(parseDisplayAmountToCents('12,5', 'USD')).toBe(1250);
      expect(parseDisplayAmountToCents('1,250.75', 'USD')).toBe(125075);
      expect(parseDisplayAmountToCents('19.99', 'USD')).toBe(1999);
      expect(parseDisplayAmountToCents('1,500', 'USD')).toBe(150000);
    });

    it('rejects empty, zero, or invalid values', () => {
      expect(parseDisplayAmountToCents('', 'COP')).toBeNull();
      expect(parseDisplayAmountToCents('0', 'COP')).toBeNull();
      expect(parseDisplayAmountToCents('0.00', 'USD')).toBeNull();
      expect(parseDisplayAmountToCents('abc', 'USD')).toBeNull();
    });
  });

  describe('formatCents', () => {
    it('formats COP with 0 decimals and dot thousands separator', () => {
      expect(formatCents(1500000, 'COP')).toBe('$15.000');
      expect(formatCents(0, 'COP')).toBe('$0');
      expect(formatCents(-500000, 'COP')).toBe('-$5.000');
      expect(formatCents(-500000, 'COP', { absolute: true })).toBe('$5.000');
      expect(formatCents(500000, 'COP', { showSign: true })).toBe('+$5.000');
    });

    it('formats USD and EUR with 2 decimals', () => {
      expect(formatCents(1250, 'USD')).toBe('$12.50');
      expect(formatCents(125075, 'USD')).toBe('$1,250.75');
      expect(formatCents(125075, 'EUR')).toBe('€1.250,75');
    });
  });

  describe('centsToEditableString', () => {
    it('returns plain editable string for input fields', () => {
      expect(centsToEditableString(1500000, 'COP')).toBe('15000');
      expect(centsToEditableString(1250, 'USD')).toBe('12.50');
      expect(centsToEditableString(1200, 'USD')).toBe('12');
    });
  });
});
