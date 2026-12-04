/**
 * Push notifications (OneSignal). The phone version is push.native.ts; the web app has no pushes,
 * so here every function does nothing.
 */

/** What the server puts in a push, read when it is tapped (see backend/notifications/push.py) */
export type PushData = {
  kind?: "message" | "like" | "comment" | "follow" | "follow_request"
  conversation_id?: number
  name?: string
  user_id?: number
  post_id?: number | null
}

export type PushHandlers = {
  /** A push was tapped */
  open: (data: PushData) => void
  /** True when the push is about what is already on screen, so it is not shown */
  isOnScreen: (data: PushData) => boolean
}

/** Starts OneSignal once, when the app opens. */
export function startPush(): void {}

/** Pushes for this account reach this phone from now on. */
export function pushSignIn(_userId: number): void {}

/** This phone stops getting the account's pushes. */
export function pushSignOut(): void {}

/** Set while someone is signed in; a push tapped before that waits for it. Pass null on sign out. */
export function setPushHandlers(_handlers: PushHandlers | null): void {}
