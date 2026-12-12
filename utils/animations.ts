import { LayoutAnimation, Platform, UIManager } from 'react-native';

let androidEnabled = false;

export function animateLayout() {
  if (
    Platform.OS === 'android' &&
    !androidEnabled &&
    UIManager.setLayoutAnimationEnabledExperimental
  ) {
    try {
      UIManager.setLayoutAnimationEnabledExperimental(true);
      androidEnabled = true;
    } catch {}
  }
  try {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  } catch {}
}
