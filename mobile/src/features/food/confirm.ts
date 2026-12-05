import { Alert, Platform } from 'react-native';

/** Asks before a permanent delete: a native alert, or the browser's confirm on web (Alert does nothing there). */
export function confirmDelete(title: string, message: string, onDelete: () => void): void {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onDelete();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onDelete },
  ]);
}
