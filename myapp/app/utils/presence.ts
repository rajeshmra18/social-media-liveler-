/**
 * Tells the server the app is open, for the green dot and "Online" in other people's chats with you.
 *
 * Said every 30 seconds while the app is in front, and "gone" once when it goes to the background. A phone that
 * stops without saying so (switched off, no signal) counts as gone on the server after about a minute
 * (backend/chat/presence.py). Signing out says "gone" too (the Auth store).
 */
import { useEffect } from "react"
import { AppState } from "react-native"
import { chatApi } from "../api/api"

const HEARTBEAT_MS = 30000

/** Runs while someone is signed in; used once, by the app's main stack. */
export function usePresence(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return
    const isOpen = () => AppState.currentState === "active"
    if (isOpen()) chatApi.presence(true)
    const timer = setInterval(() => {
      if (isOpen()) chatApi.presence(true)
    }, HEARTBEAT_MS)
    const appState = AppState.addEventListener("change", (state) => {
      // "inactive" is only a moment on iPhone (a call, the app switcher), so it is left alone
      if (state === "active") chatApi.presence(true)
      else if (state === "background") chatApi.presence(false)
    })
    return () => {
      clearInterval(timer)
      appState.remove()
    }
  }, [signedIn])
}
