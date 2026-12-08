import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const PIN_STORAGE_KEY = 'milibreta_app_pin_v1';
const PIN_REGEX = /^\d{4,6}$/;

interface StoredPinRecord {
  salt: string;
  hash: string;
}

export function isValidPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${pin}`,
  );
}

export async function saveAppPin(pin: string): Promise<void> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }

  const salt = Crypto.randomUUID();
  const hash = await hashPinWithSalt(pin, salt);
  const payload: StoredPinRecord = { salt, hash };

  await SecureStore.setItemAsync(PIN_STORAGE_KEY, JSON.stringify(payload));
}

export async function hasConfiguredPin(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(PIN_STORAGE_KEY);
  return raw !== null && raw.length > 0;
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  if (!isValidPinFormat(pin)) {
    return false;
  }

  const raw = await SecureStore.getItemAsync(PIN_STORAGE_KEY);
  if (!raw) {
    return false;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    if (typeof parsed.salt !== 'string' || typeof parsed.hash !== 'string') {
      return false;
    }
    const candidateHash = await hashPinWithSalt(pin, parsed.salt);
    return constantTimeEqual(candidateHash, parsed.hash);
  } catch {
    return false;
  }
}

export async function clearAppPin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_STORAGE_KEY);
}

export async function isBiometricsAvailable(): Promise<boolean> {
  try {
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return hasHardware && isEnrolled;
  } catch {
    return false;
  }
}

/**
 * Triggers native biometric authentication (fingerprint / Face ID).
 * Disables OS device passcode fallback so shared business devices strictly enforce
 * either biometrics or MiLibreta's own in-app PIN.
 */
export async function authenticateWithBiometrics(
  promptMessage: string,
  cancelLabel: string,
): Promise<boolean> {
  try {
    const available = await isBiometricsAvailable();
    if (!available) {
      return false;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}
