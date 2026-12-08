import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export const EVIDENCE_FOLDER = 'evidence';
const MAX_IMAGE_WIDTH = 1080;
const JPEG_COMPRESSION_QUALITY = 0.7;

export type CapturePhotoResult =
  | { status: 'ok'; relativePath: string; localUri: string }
  | { status: 'cancelled' }
  | { status: 'permission_denied' };

function ensureEvidenceDirectory(): Directory {
  const dir = new Directory(Paths.document, EVIDENCE_FOLDER);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

/**
 * Resolves a stored relative path (e.g. `evidence/<id>.jpg`) into a live runtime file URI.
 * Keeping relative paths in SQLite prevents broken image links after iOS container UUID changes.
 */
export function resolveLocalPhotoUri(relativePath: string | null | undefined): string | null {
  if (!relativePath) {
    return null;
  }
  const trimmed = relativePath.trim();
  if (!trimmed) {
    return null;
  }
  if (
    trimmed.startsWith('file://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('content://')
  ) {
    return trimmed;
  }
  const segments = trimmed.split('/').filter((part) => part.length > 0);
  if (segments.length === 0) {
    return null;
  }
  return new File(Paths.document, ...segments).uri;
}

export function localPhotoExists(relativePath: string | null | undefined): boolean {
  const uri = resolveLocalPhotoUri(relativePath);
  if (!uri || uri.startsWith('http://') || uri.startsWith('https://')) {
    return false;
  }
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function deleteLocalPhoto(relativePath: string | null | undefined): void {
  if (!relativePath) {
    return;
  }
  const uri = resolveLocalPhotoUri(relativePath);
  if (!uri || !uri.startsWith('file://')) {
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Non-fatal cleanup error; ignore missing or locked files.
  }
}

/**
 * Compresses any picked/captured image to max 1080px width and 70% JPEG quality,
 * then saves it persistently inside `evidence/<uuid>.jpg` and returns its relative path.
 */
export async function compressAndPersistPhoto(
  sourceUri: string,
  sourceWidth?: number,
): Promise<{ relativePath: string; localUri: string }> {
  const context = ImageManipulator.manipulate(sourceUri);
  if (!sourceWidth || sourceWidth > MAX_IMAGE_WIDTH) {
    context.resize({ width: MAX_IMAGE_WIDTH });
  }

  const rendered = await context.renderAsync();
  const compressed = await rendered.saveAsync({
    compress: JPEG_COMPRESSION_QUALITY,
    format: SaveFormat.JPEG,
  });

  const evidenceDir = ensureEvidenceDirectory();
  const fileName = `${Crypto.randomUUID()}.jpg`;
  const relativePath = `${EVIDENCE_FOLDER}/${fileName}`;
  const destinationFile = new File(evidenceDir, fileName);
  const tempFile = new File(compressed.uri);

  await tempFile.copy(destinationFile);

  // Clean up temporary cache file silently
  try {
    if (tempFile.exists) {
      tempFile.delete();
    }
  } catch {
    // Ignore cache cleanup errors
  }

  return {
    relativePath,
    localUri: destinationFile.uri,
  };
}

export async function capturePhotoFromCamera(): Promise<CapturePhotoResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return { status: 'permission_denied' };
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets[0]) {
    return { status: 'cancelled' };
  }

  const asset = result.assets[0];
  const saved = await compressAndPersistPhoto(asset.uri, asset.width);
  return {
    status: 'ok',
    relativePath: saved.relativePath,
    localUri: saved.localUri,
  };
}

export async function pickPhotoFromGallery(): Promise<CapturePhotoResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { status: 'permission_denied' };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
    selectionLimit: 1,
  });

  if (result.canceled || !result.assets[0]) {
    return { status: 'cancelled' };
  }

  const asset = result.assets[0];
  const saved = await compressAndPersistPhoto(asset.uri, asset.width);
  return {
    status: 'ok',
    relativePath: saved.relativePath,
    localUri: saved.localUri,
  };
}
