import {
  centsToEditableString,
  formatCents,
  formatEditableAmountInput,
  parseDisplayAmountToCents,
} from '../currency';

describe('currency utilities (centésimas x 100)', () => {
  describe('parseDisplayAmountToCents', () => {
    it('parses COP whole amounts with or without thousands separators', () => {
      expect(parseDisplayAmountToCents('15000', 'COP')).toBe(1500000);
      expect(parseDisplayAmountToCents('15.000', 'COP')).toBe(1500000);
      expect(parseDisplayAmountToCents('8.000.000', 'COP')).toBe(800000000);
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

  describe('formatEditableAmountInput', () => {
    it('formats COP live with dot thousands separators', () => {
      expect(formatEditableAmountInput('100', 'COP')).toBe('100');
      expect(formatEditableAmountInput('1000', 'COP')).toBe('1.000');
      expect(formatEditableAmountInput('100000', 'COP')).toBe('100.000');
      expect(formatEditableAmountInput('8000000', 'COP')).toBe('8.000.000');
      expect(formatEditableAmountInput('8.000.000', 'COP')).toBe('8.000.000');
      expect(formatEditableAmountInput('', 'COP')).toBe('');
    });

    it('formats USD and EUR live preserving decimals', () => {
      expect(formatEditableAmountInput('1000', 'USD')).toBe('1,000');
      expect(formatEditableAmountInput('1000.', 'USD')).toBe('1,000.');
      expect(formatEditableAmountInput('1000.5', 'USD')).toBe('1,000.5');
      expect(formatEditableAmountInput('1000.50', 'USD')).toBe('1,000.50');
      expect(formatEditableAmountInput('1250,75', 'EUR')).toBe('1.250,75');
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
    it('returns formatted editable string with thousands separators for input fields', () => {
      expect(centsToEditableString(1500000, 'COP')).toBe('15.000');
      expect(centsToEditableString(800000000, 'COP')).toBe('8.000.000');
      expect(centsToEditableString(125075, 'USD')).toBe('1,250.75');
      expect(centsToEditableString(120000, 'USD')).toBe('1,200');
    });
  });
});
