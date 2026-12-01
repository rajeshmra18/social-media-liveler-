import { Platform, ToastAndroid } from "react-native"

/**
 * Short message at the bottom of the screen. Only Android has a toast; on iOS and web
 * (where ToastAndroid does not exist) nothing is shown, so screens must also show
 * important messages on the page itself.
 */
export function showToast(message: string) {
  if (Platform.OS === "android") ToastAndroid.show(message, ToastAndroid.SHORT)
}
