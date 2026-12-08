import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, layout, radii, spacing, typography } from '../theme/tokens';

export interface PhotoViewerModalProps {
  uri: string | null;
  caption?: string | null;
  onClose: () => void;
}

export function PhotoViewerModal({ uri, caption, onClose }: PhotoViewerModalProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoading(true);
    setFailed(false);
  }, [uri]);

  return (
    <Modal
      visible={uri !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {caption || t('photo.viewerTitle')}
            </Text>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={24} color={colors.white} />
            </Pressable>
          </View>

          <View style={styles.imageContainer}>
            {uri && !failed ? (
              <>
                <Image
                  source={{ uri }}
                  style={styles.fullImage}
                  resizeMode="contain"
                  onLoadEnd={() => setLoading(false)}
                  onError={() => {
                    setLoading(false);
                    setFailed(true);
                  }}
                />
                {loading ? (
                  <View style={styles.loaderOverlay}>
                    <ActivityIndicator size="large" color={colors.white} />
                  </View>
                ) : null}
              </>
            ) : (
              <View style={styles.errorState}>
                <Ionicons name="image-outline" size={40} color={colors.white} />
                <Text style={styles.errorText}>{t('photo.loadError')}</Text>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.viewerBackdrop,
  },
  safeArea: {
    flex: 1,
  },
  header: {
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
  },
  closeButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: colors.neutralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  loaderOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorState: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    ...typography.body,
    color: colors.white,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
