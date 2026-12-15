import { Ionicons } from '@expo/vector-icons';
import { CameraView, type FlashMode } from 'expo-camera';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { compressAndPersistPhoto } from '../services/photoService';
import { colors, layout, radii, spacing, typography } from '../theme/tokens';

export interface CameraCaptureModalProps {
  visible: boolean;
  onCaptured: (relativePath: string) => void;
  onClose: () => void;
}

/**
 * Clean in-app camera with a single shutter button and flash toggle.
 * Avoids system camera quirks (e.g. Samsung floating shutter button or location toasts)
 * and never modifies system camera settings.
 */
export function CameraCaptureModal({
  visible,
  onCaptured,
  onClose,
}: CameraCaptureModalProps) {
  const { t } = useTranslation();
  const cameraRef = useRef<CameraView>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('off');

  const handleToggleFlash = () => {
    setFlash((prev) => (prev === 'off' ? 'on' : 'off'));
  };

  const handleCapture = async () => {
    if (!cameraReady || capturing || !cameraRef.current) {
      return;
    }

    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        return;
      }

      const saved = await compressAndPersistPhoto(photo.uri, photo.width);
      onCaptured(saved.relativePath);
    } catch {
      Alert.alert(t('common.appName'), t('errors.generic'));
    } finally {
      setCapturing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {visible ? (
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing="back"
            flash={flash}
            onCameraReady={() => setCameraReady(true)}
          />
        ) : null}

        <SafeAreaView style={styles.overlay} pointerEvents="box-none">
          {/* Top Bar: Close + Title + Flash */}
          <View style={styles.topBar}>
            <Pressable
              onPress={onClose}
              disabled={capturing}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={24} color={colors.white} />
            </Pressable>

            <Text style={styles.title} numberOfLines={1}>
              {t('photo.cameraTitle')}
            </Text>

            <Pressable
              onPress={handleToggleFlash}
              disabled={capturing}
              style={({ pressed }) => [
                styles.iconButton,
                flash === 'on' && styles.iconButtonActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                flash === 'on' ? t('photo.flashOn') : t('photo.flashOff')
              }
            >
              <Ionicons
                name={flash === 'on' ? 'flash' : 'flash-off-outline'}
                size={22}
                color={colors.white}
              />
            </Pressable>
          </View>

          {/* Bottom Bar: Single Clean Shutter Button */}
          <View style={styles.bottomBar}>
            <Pressable
              onPress={() => void handleCapture()}
              disabled={!cameraReady || capturing}
              style={({ pressed }) => [
                styles.shutterOuter,
                (!cameraReady || capturing) && styles.shutterDisabled,
                pressed && styles.shutterPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('photo.capture')}
            >
              {capturing ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.viewerBackdrop,
  },
  camera: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenPadding,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  title: {
    ...typography.bodyStrong,
    color: colors.white,
    flex: 1,
    textAlign: 'center',
  },
  iconButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonActive: {
    backgroundColor: colors.primary,
  },
  bottomBar: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: spacing.lg + spacing.xs,
    paddingTop: spacing.md,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: radii.pill,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  shutterDisabled: {
    opacity: 0.5,
  },
  shutterPressed: {
    transform: [{ scale: 0.94 }],
  },
  pressed: {
    opacity: 0.8,
  },
});
