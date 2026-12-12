import { View, Text, TouchableOpacity, Modal, Animated } from 'react-native';
import { useAlertStore } from '../store/useAlertStore';
import { useAppTheme } from '../store/useThemeStore';
import { Typography } from '../constants/Colors';
import { useEffect, useRef } from 'react';

export default function CustomAlert() {
  const { visible, title, message, buttons, hideAlert } = useAlertStore();
  const { theme, isDark } = useAppTheme();
  const accentColor = theme.primary;
  
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 8, tension: 100, useNativeDriver: true })
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 0.95, duration: 150, useNativeDriver: true })
      ]).start();
    }
  }, [visible]);

  const bg = isDark ? 'rgba(0,0,0,0.72)' : 'rgba(0,0,0,0.35)';
  const card = theme.elevated;
  const ink = theme.ink;
  const muted = theme.muted;
  const border = theme.border;
  const danger = theme.danger;

  const handlePress = (onPress?: () => void) => {
    hideAlert();
    setTimeout(() => { if (onPress) onPress(); }, 150);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={hideAlert}>
      <Animated.View style={{ flex: 1, backgroundColor: bg, justifyContent: 'center', alignItems: 'center', padding: 20, opacity: fadeAnim }}>
        <Animated.View style={{ backgroundColor: card, borderRadius: 20, width: '100%', maxWidth: 320, overflow: 'hidden', borderWidth: 1, borderColor: border, transform: [{ scale: scaleAnim }], elevation: isDark ? 0 : 10, shadowColor: '#000', shadowOpacity: isDark ? 0 : 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}>
          
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: ink, marginBottom: 8, textAlign: 'center', fontFamily: Typography.bodyBold }}>{title}</Text>
            {!!message && (
              <Text style={{ fontSize: 13, color: muted, textAlign: 'center', lineHeight: 20, fontFamily: Typography.body }}>{message}</Text>
            )}
          </View>

          <View style={{ borderTopWidth: 1, borderTopColor: border, flexDirection: buttons.length > 2 ? 'column' : 'row' }}>
            {buttons.map((btn, idx) => {
              const isLast = idx === buttons.length - 1;
              const isDestructive = btn.style === 'destructive';
              const isCancel = btn.style === 'cancel';
              const textColor = isDestructive ? danger : isCancel ? muted : accentColor;

              return (
                <TouchableOpacity key={idx} activeOpacity={0.7} onPress={() => handlePress(btn.onPress)}
                  style={{ flex: buttons.length > 2 ? 0 : 1, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', borderRightWidth: (buttons.length <= 2 && !isLast) ? 1 : 0, borderRightColor: border, borderBottomWidth: (buttons.length > 2 && !isLast) ? 1 : 0, borderBottomColor: border }}>
                  <Text style={{ fontSize: 14, fontWeight: isCancel ? '600' : '700', color: textColor, fontFamily: isCancel ? Typography.bodySemiBold : Typography.bodyBold }}>{btn.text}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
