import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Schedule the daily 8 PM expense reminder on native dev clients and release APKs/IPAs.
 * Skipped on web and Expo Go on Android (SDK 53+ removed Android push/notification support in Expo Go).
 */
export async function setupDailyReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android' && Constants.appOwnership === 'expo') return;

  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const hasReminder = scheduled.some(
      (n) => n.content.data?.type === 'daily_expense_reminder'
    );

    if (!hasReminder) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Log today's expenses 💰",
          body: "Don't forget to track your spending today! It only takes a second.",
          data: { type: 'daily_expense_reminder' },
        },
        trigger: {
          hour: 20,
          minute: 0,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });
    }
  } catch (e) {
    console.warn('Notification setup skipped:', e);
  }
}
