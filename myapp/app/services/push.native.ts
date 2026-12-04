/**
 * Push notifications on Android and iPhone, through OneSignal.
 *
 * The app signs in to OneSignal with the account id, and the server sends each push to that id, so a push reaches
 * every phone the account is signed in on and stops once it signs out here. Nothing happens without
 * EXPO_PUBLIC_ONESIGNAL_APP_ID (myapp/.env on a PC; for the APK an EAS environment variable on expo.dev,
 * "preview" environment), or in Expo Go, which cannot receive these pushes.
 */
import Constants, { ExecutionEnvironment } from "expo-constants"
import type { PushData, PushHandlers } from "./push"

export type { PushData, PushHandlers } from "./push"

const APP_ID = process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID ?? ""

type OneSignalModule = typeof import("react-native-onesignal")
let sdk: OneSignalModule["OneSignal"] | null = null
let handlers: PushHandlers | null = null
/** A push tapped while the app was still opening or signed out; opened once someone is signed in */
let waiting: PushData | null = null

function oneSignal() {
  if (sdk || !APP_ID || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return sdk
  try {
    // Loaded only here: in Expo Go the native part is missing and loading it would fail
    sdk = (require("react-native-onesignal") as OneSignalModule).OneSignal
  } catch (error) {
    console.warn("Push notifications are not available in this build", error)
  }
  return sdk
}

export function startPush() {
  const OneSignal = oneSignal()
  if (!OneSignal) return
  OneSignal.initialize(APP_ID)

  OneSignal.Notifications.addEventListener("click", (event) => {
    const data = (event.notification.additionalData ?? {}) as PushData
    if (handlers) handlers.open(data)
    else waiting = data
  })

  OneSignal.Notifications.addEventListener("foregroundWillDisplay", (event) => {
    // A message for the chat that is open already shows there
    const data = (event.getNotification().additionalData ?? {}) as PushData
    if (handlers?.isOnScreen(data)) event.preventDefault()
  })
}

export function pushSignIn(userId: number) {
  const OneSignal = oneSignal()
  if (!OneSignal) return
  // Same name the server sends to (backend/notifications/push.py). Not the bare id: OneSignal refuses "1"
  OneSignal.login(`liveler-${userId}`)
  // Android 13 and newer ask once; after a "Don't allow" the phone's settings decide
  OneSignal.Notifications.requestPermission(false).catch(() => {})
}

export function pushSignOut() {
  oneSignal()?.logout()
}

export function setPushHandlers(next: PushHandlers | null) {
  handlers = next
  if (next && waiting) {
    const data = waiting
    waiting = null
    next.open(data)
  }
}
