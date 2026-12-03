/**
 * How many people wrote something you have not read yet: the number on the Chat tab.
 *
 * One count is shared by everything that shows it (the phone's bottom tabs and the side menu in a wide
 * browser window). It is asked for every few seconds while something shows it and the app is open, and at
 * once after a chat is read, so the number drops without waiting.
 */
import { useEffect, useSyncExternalStore } from "react"
import { AppState } from "react-native"
import { chatApi } from "../api/api"

/** How often the server is asked while the app is open */
const REFRESH_MS = 10000

let people = 0
const listeners = new Set<() => void>()

function set(value: number) {
  if (value === people) return
  people = value
  listeners.forEach((listener) => listener())
}

/** Asks the server again now, for example right after a chat was read */
export async function refreshUnreadChats() {
  const result = await chatApi.unreadPeople()
  if (result.ok) set(result.data.people)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The current count. Used once, by the tabs, which keep it up to date while signed in. */
export function useUnreadChats() {
  const count = useSyncExternalStore(subscribe, () => people, () => people)

  useEffect(() => {
    refreshUnreadChats()
    const timer = setInterval(() => {
      if (AppState.currentState === "active") refreshUnreadChats()
    }, REFRESH_MS)
    // Coming back to the app shows the latest number straight away
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshUnreadChats()
    })
    return () => {
      clearInterval(timer)
      appState.remove()
      // Gone after signing out, so the next account never sees this one's number
      set(0)
    }
  }, [])

  return count
}
