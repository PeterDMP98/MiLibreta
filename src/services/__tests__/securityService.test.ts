const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStore.delete(key);
  }),
}));

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as {
    randomUUID: () => string;
    createHash: (alg: string) => {
      update: (data: string) => { digest: (enc: string) => string };
    };
  };
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    randomUUID: () => nodeCrypto.randomUUID(),
    digestStringAsync: async (_alg: string, input: string) =>
      nodeCrypto.createHash('sha256').update(input).digest('hex'),
  };
});

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

import {
  authenticateWithBiometrics,
  clearAppPin,
  hasConfiguredPin,
  isBiometricsAvailable,
  isValidPinFormat,
  saveAppPin,
  verifyAppPin,
} from '../securityService';

describe('securityService (salted SHA-256 PIN + biometrics)', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('validates 4 to 6 digit numeric PINs only', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12ab')).toBe(false);
  });

  it('stores PIN as salted SHA-256 hash and verifies correctly', async () => {
    expect(await hasConfiguredPin()).toBe(false);

    await saveAppPin('4829');
    expect(await hasConfiguredPin()).toBe(true);

    // Ensure plaintext PIN is never stored
    const rawStored = Array.from(mockStore.values())[0] ?? '';
    expect(rawStored).not.toContain('4829');

    expect(await verifyAppPin('4829')).toBe(true);
    expect(await verifyAppPin('0000')).toBe(false);

    await clearAppPin();
    expect(await hasConfiguredPin()).toBe(false);
    expect(await verifyAppPin('4829')).toBe(false);
  });

  it('checks biometric availability and authenticates', async () => {
    expect(await isBiometricsAvailable()).toBe(true);
    expect(await authenticateWithBiometrics('Verify', 'Cancel')).toBe(true);
  });
});
