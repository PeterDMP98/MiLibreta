import { Ionicons } from '@expo/vector-icons';
import { Camera } from 'expo-camera';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  pickPhotoFromGallery,
  resolveLocalPhotoUri,
} from '../services/photoService';
import { colors, glass, layout, radii, spacing, typography } from '../theme/tokens';
import { CameraCaptureModal } from './CameraCaptureModal';

export interface PhotoEvidencePickerProps {
  /** Stored relative path (e.g. `evidence/<id>.jpg`) or null. */
  photoRelativePath: string | null;
  onChangePhoto: (relativePath: string | null) => void;
  onPreviewPress?: (resolvedUri: string) => void;
}

export function PhotoEvidencePicker({
  photoRelativePath,
  onChangePhoto,
  onPreviewPress,
}: PhotoEvidencePickerProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [cameraVisible, setCameraVisible] = useState(false);

  const resolvedUri = resolveLocalPhotoUri(photoRelativePath);

  const handleOpenCamera = async () => {
    try {
      const permission = await Camera.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('photo.permissionDeniedTitle'), t('photo.cameraPermissionDenied'));
        return;
      }
      setCameraVisible(true);
    } catch {
      Alert.alert(t('common.appName'), t('errors.generic'));
    }
  };

  const handleGallery = async () => {
    setBusy(true);
    try {
      const result = await pickPhotoFromGallery();
      if (result.status === 'permission_denied') {
        Alert.alert(t('photo.permissionDeniedTitle'), t('photo.galleryPermissionDenied'));
        return;
      }
      if (result.status === 'ok') {
        onChangePhoto(result.relativePath);
      }
    } catch {
      Alert.alert(t('common.appName'), t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {busy ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>{t('common.loading')}</Text>
        </View>
      ) : resolvedUri ? (
        <View style={styles.previewContainer}>
          <Pressable
            onPress={() => onPreviewPress?.(resolvedUri)}
            style={({ pressed }) => [styles.thumbnailWrapper, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('photo.viewerTitle')}
          >
            <Image
              source={{ uri: resolvedUri }}
              style={styles.thumbnail}
              resizeMode="cover"
            />
          </Pressable>

          <View style={styles.previewActions}>
            <Pressable
              onPress={() => void handleOpenCamera()}
              style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Ionicons name="camera-outline" size={18} color={colors.primary} />
              <Text style={styles.secondaryActionText}>{t('photo.retake')}</Text>
            </Pressable>

            <Pressable
              onPress={() => onChangePhoto(null)}
              style={({ pressed }) => [styles.removeAction, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={18} color={colors.debt} />
              <Text style={styles.removeActionText}>{t('photo.remove')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.pickerRow}>
          <Pressable
            onPress={() => void handleOpenCamera()}
            style={({ pressed }) => [styles.cameraButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="camera-outline" size={20} color={colors.primary} />
            <Text style={styles.cameraButtonText}>{t('photo.takePhoto')}</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleGallery()}
            style={({ pressed }) => [styles.galleryButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('photo.chooseGallery')}
          >
            <Ionicons name="images-outline" size={20} color={colors.textSecondary} />
            <Text style={styles.galleryButtonText}>{t('photo.chooseGallery')}</Text>
          </Pressable>
        </View>
      )}

      <CameraCaptureModal
        visible={cameraVisible}
        onCaptured={(relativePath) => {
          setCameraVisible(false);
          onChangePhoto(relativePath);
        }}
        onClose={() => setCameraVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  loadingText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  cameraButton: {
    flex: 1.2,
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    borderWidth: glass.borderWidth,
    borderColor: colors.primary,
  },
  cameraButtonText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  galleryButton: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  galleryButtonText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  previewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thumbnailWrapper: {
    borderRadius: radii.thumbnail,
    overflow: 'hidden',
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  thumbnail: {
    width: 72,
    height: 72,
    borderRadius: radii.thumbnail,
  },
  previewActions: {
    flex: 1,
    gap: spacing.xs,
  },
  secondaryAction: {
    minHeight: layout.minTouchTarget - 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
  },
  secondaryActionText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  removeAction: {
    minHeight: layout.minTouchTarget - 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radii.control,
    backgroundColor: colors.debtSoft,
    paddingHorizontal: spacing.sm,
  },
  removeActionText: {
    ...typography.captionStrong,
    color: colors.debt,
  },
  pressed: {
    opacity: 0.82,
  },
});
