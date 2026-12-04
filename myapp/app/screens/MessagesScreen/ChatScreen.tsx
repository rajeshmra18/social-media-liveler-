import React, { FC, useCallback, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { useFocusEffect } from "@react-navigation/native"
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler"
import Animated, { SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import moment from "moment"
import { ChatTabStackScreenProps } from "../../navigators"
import { EmptyNotice, Screen, Text, TopBar } from "../../components"
import { ApiChatMessage, ApiChatSummary, chatApi } from "../../api/api"
import { colors, typography } from "../../theme"
import { sendOnEnter } from "../../utils/webLayout"
import { refreshUnreadChats } from "../../utils/unreadChats"
import { ChatAvatar } from "./ChatAvatar"
import { TypingDots } from "./TypingDots"
import { MessageOptionsSheet } from "./MessageOptionsSheet"

interface ChatScreenProps extends ChatTabStackScreenProps<"ChatDetail"> {}

/** How often new messages and typing are asked for while the chat is open */
const REFRESH_MS = 2000
/** How often the server is told you are still typing. Must stay well under its TYPING_SECONDS. */
const TYPING_SEND_MS = 2500
/** Messages this close together from one person sit together */
const GROUP_MINUTES = 5
/** How far the messages slide left to show their times, as on Instagram */
const TIME_SLIDE = 72
/** Your own message can be edited or unsent this long after sending it; the server checks it too */
const CHANGE_MINUTES = 5

const canChange = (message: ApiChatMessage) =>
  message.from_me && moment().diff(message.created_at, "seconds") < CHANGE_MINUTES * 60
/** Within this distance of the end, the list follows new messages */
const NEAR_END = 80

/** Adds messages to the list, oldest first, keeping each one only once */
const merge = (current: ApiChatMessage[], incoming: ApiChatMessage[]) => {
  const byId = new Map(current.map((message) => [message.id, message]))
  incoming.forEach((message) => byId.set(message.id, message))
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

const isSameDay = (a: ApiChatMessage, b: ApiChatMessage) => moment(a.created_at).isSame(b.created_at, "day")

const isSameGroup = (a: ApiChatMessage | undefined, b: ApiChatMessage | undefined) =>
  !!a &&
  !!b &&
  a.from_me === b.from_me &&
  isSameDay(a, b) &&
  Math.abs(moment(a.created_at).diff(b.created_at, "minutes")) < GROUP_MINUTES

/** "Today", "Yesterday", "Mon, 12 Aug" this year, "12 Aug 2025" before that */
const dayOf = (iso: string) => {
  const day = moment(iso)
  if (day.isSame(moment(), "day")) return "Today"
  if (day.isSame(moment().subtract(1, "day"), "day")) return "Yesterday"
  return day.isSame(moment(), "year") ? day.format("ddd, D MMM") : day.format("D MMM YYYY")
}

/** "Seen just now", "Seen 5m ago", "Seen 3h ago", "Seen 2d ago", then "Seen 12 Aug", as on Instagram */
const seenText = (iso: string) => {
  const minutes = moment().diff(iso, "minutes")
  if (minutes < 1) return "Seen just now"
  if (minutes < 60) return `Seen ${minutes}m ago`
  if (minutes < 24 * 60) return `Seen ${Math.floor(minutes / 60)}h ago`
  if (minutes < 7 * 24 * 60) return `Seen ${Math.floor(minutes / (24 * 60))}d ago`
  return `Seen ${moment(iso).format(moment(iso).isSame(moment(), "year") ? "D MMM" : "D MMM YYYY")}`
}

/** Under the name at the top when they are not in the app now */
const lastSeenText = (iso: string) => {
  const when = moment(iso)
  const minutes = moment().diff(when, "minutes")
  if (minutes < 1) return "Last seen just now"
  if (minutes < 60) return `Last seen ${minutes}m ago`
  if (when.isSame(moment(), "day")) return `Last seen today at ${when.format("h:mm A")}`
  if (when.isSame(moment().subtract(1, "day"), "day")) return `Last seen yesterday at ${when.format("h:mm A")}`
  return `Last seen ${when.format(when.isSame(moment(), "year") ? "D MMM" : "D MMM YYYY")}`
}

/** One chat. New messages arrive by asking the server every few seconds while it is open. */
export const ChatScreen: FC<ChatScreenProps & { inPane?: boolean }> = function ChatScreen({ navigation, route, inPane }) {
  const { id } = route.params

  const [summary, setSummary] = useState<ApiChatSummary | null>(null)
  const [messages, setMessages] = useState<ApiChatMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [draft, setDraft] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState("")
  const [isUnblocking, setIsUnblocking] = useState(false)
  /** Your message held down, for the Edit / Unsend sheet */
  const [held, setHeld] = useState<ApiChatMessage | null>(null)
  /** Your message being edited in the box at the bottom */
  const [editing, setEditing] = useState<ApiChatMessage | null>(null)

  const listRef = useRef<FlatList<ApiChatMessage>>(null)
  const newestId = useRef(0)
  const isAsking = useRef(false)
  // Someone reading older messages must not be pulled down to the end
  const stickToEnd = useRef(true)
  const typingSentAt = useRef(0)
  // The server's mark for edits and unsends; when it moves, the latest messages are loaded again
  const changedAt = useRef<string | null | undefined>(undefined)

  // Dragging the messages left shows when each was sent; letting go slides them back
  const slide = useSharedValue(0)
  const slideForTimes = usePanGesture({
    // Only a drag to the left starts it; an up or down drag stays a scroll
    activeOffsetX: [-12, 10000],
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      "worklet"
      slide.value = Math.max(-TIME_SLIDE, Math.min(0, event.translationX))
    },
    onFinalize: () => {
      "worklet"
      slide.value = withTiming(0, { duration: 180 })
    },
  })

  const take = useCallback((incoming: ApiChatMessage[]) => {
    if (incoming.length) newestId.current = Math.max(newestId.current, incoming[incoming.length - 1].id)
    setMessages((current) => merge(current, incoming))
  }, [])

  // The number on the Chat tab drops as soon as this chat has been read
  const markRead = useCallback(() => chatApi.markRead(id).then(refreshUnreadChats), [id])

  /** Loads the latest messages again after an edit or unsend, replacing what was shown for them */
  const reloadLatest = useCallback(async () => {
    const askedUpTo = newestId.current
    const result = await chatApi.messages(id, {})
    if (!result.ok) return
    const fresh = result.data.results
    const first = fresh.length ? fresh[0].id : 0
    // Anything up to here that is missing from the answer was unsent
    const upTo = Math.max(askedUpTo, fresh.length ? fresh[fresh.length - 1].id : 0)
    setMessages((current) => [
      ...(fresh.length ? current.filter((message) => message.id < first) : []),
      ...fresh,
      // Anything that arrived while this was being asked for stays
      ...current.filter((message) => message.id > upTo),
    ])
  }, [id])

  const refresh = useCallback(async () => {
    if (isAsking.current) return
    isAsking.current = true
    const isFirst = newestId.current === 0
    const result = await chatApi.messages(id, isFirst ? {} : { after: newestId.current })
    isAsking.current = false
    if (!result.ok) {
      if (isFirst) setLoadError(result.error.message)
      // With no answer there is no telling whether they are still typing
      setSummary((current) => current && { ...current, other_typing: false })
      return
    }
    setLoadError("")
    setSummary(result.data.conversation)
    const changed = result.data.conversation.changed_at ?? null
    if (isFirst || changedAt.current === undefined) changedAt.current = changed
    else if (changed !== changedAt.current) {
      changedAt.current = changed
      reloadLatest()
    }
    if (isFirst) setHasMore(result.data.has_more)
    if (result.data.results.length) {
      take(result.data.results)
      if (result.data.results.some((message) => !message.from_me)) markRead()
    }
  }, [id, markRead, take, reloadLatest])

  const stopTyping = useCallback(() => {
    if (!typingSentAt.current) return
    typingSentAt.current = 0
    chatApi.typing(id, false)
  }, [id])

  useFocusEffect(
    useCallback(() => {
      refresh()
      markRead()
      const timer = setInterval(refresh, REFRESH_MS)
      return () => {
        clearInterval(timer)
        stopTyping()
      }
    }, [refresh, markRead, stopTyping]),
  )

  function changeDraft(text: string) {
    setDraft(text)
    setSendError("")
    // Editing an old message is not typing a new one
    if (editing) return
    if (!text.trim()) {
      stopTyping()
    } else if (Date.now() - typingSentAt.current >= TYPING_SEND_MS) {
      typingSentAt.current = Date.now()
      chatApi.typing(id, true)
    }
  }

  async function loadOlder() {
    if (!messages.length || isLoadingOlder) return
    setIsLoadingOlder(true)
    stickToEnd.current = false
    const result = await chatApi.messages(id, { before: messages[0].id })
    setIsLoadingOlder(false)
    if (result.ok) {
      setHasMore(result.data.has_more)
      setMessages((current) => merge(current, result.data.results))
    }
  }

  function startEdit(message: ApiChatMessage) {
    setHeld(null)
    stopTyping()
    setEditing(message)
    setDraft(message.text)
    setSendError("")
  }

  function cancelEdit() {
    setEditing(null)
    setDraft("")
    setSendError("")
  }

  async function unsend(message: ApiChatMessage) {
    setHeld(null)
    if (editing?.id === message.id) cancelEdit()
    const result = await chatApi.unsend(id, message.id)
    if (result.ok) setMessages((current) => current.filter((item) => item.id !== message.id))
    else setSendError(result.error.message)
  }

  async function saveEdit(text: string) {
    if (!editing) return
    setIsSending(true)
    setSendError("")
    const result = await chatApi.editMessage(id, editing.id, text)
    setIsSending(false)
    if (result.ok) {
      setMessages((current) => current.map((item) => (item.id === result.data.id ? result.data : item)))
      setEditing(null)
      setDraft("")
    } else {
      setSendError(result.error.fieldErrors.text ?? result.error.message)
    }
  }

  async function send() {
    const text = draft.trim()
    if (!text || isSending) return
    if (editing) return saveEdit(text)
    setIsSending(true)
    setSendError("")
    const result = await chatApi.send(id, text)
    setIsSending(false)
    if (result.ok) {
      setDraft("")
      // Sending ends the typing on the server too
      typingSentAt.current = 0
      stickToEnd.current = true
      take([result.data])
    } else {
      setSendError(result.error.fieldErrors.text ?? result.error.message)
      // The answer may be that this account can no longer be messaged
      refresh()
    }
  }

  async function unblock() {
    setIsUnblocking(true)
    setSendError("")
    const result = await chatApi.unblock(id)
    setIsUnblocking(false)
    if (result.ok) setSummary(result.data)
    else setSendError(result.error.message)
  }

  const other = summary?.other
  const name = other?.name ?? route.params.name ?? ""
  const photo = other ? other.profile_photo : route.params.photo
  const isTyping = !!summary?.other_typing
  const isOnline = !!summary?.other_online
  const lastSeen = summary?.other_last_seen
  const seen = summary?.seen
  const canSend = !isSending && !!draft.trim()

  return (
    <Screen
      preset="fixed"
      contentContainerStyle={$screen}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      // Android draws edge to edge, so the screen no longer shrinks for the keyboard by itself; this lifts
      // the message box above the keyboard there too, as on iPhone
      KeyboardAvoidingViewProps={{ behavior: Platform.OS === "web" ? undefined : "padding" }}
    >
      <TopBar
        onBack={inPane ? undefined : () => navigation.goBack()}
        title={
          name ? (
            <View style={$header}>
              <ChatAvatar name={name} photo={photo} size={38} />
              <View style={$headerText}>
                <Text text={name} style={$headerName} numberOfLines={1} />
                {isTyping ? (
                  <Text text="typing…" style={$headerTyping} accessibilityLiveRegion="polite" />
                ) : isOnline ? (
                  <View style={$headerOnline}>
                    <View style={$headerOnlineDot} />
                    <Text text="Online" style={$headerTyping} />
                  </View>
                ) : lastSeen ? (
                  <Text text={lastSeenText(lastSeen)} style={$headerTyping} numberOfLines={1} />
                ) : null}
              </View>
            </View>
          ) : undefined
        }
      />

      {!summary && !loadError && <ActivityIndicator size="large" color={colors.theme} style={$loading} />}
      {!summary && !!loadError && <EmptyNotice icon="exclamation-circle" text={loadError} />}

      {!!summary && (
        <>
          <GestureHandlerRootView style={$messages}>
            <GestureDetector gesture={slideForTimes}>
              <View style={$messages} collapsable={false}>
                <FlatList
                  ref={listRef}
                  data={messages}
                  keyExtractor={(message) => String(message.id)}
                  style={$messages}
                  contentContainerStyle={$messagesContent}
                  // The "Seen" under the last message changes without the messages changing
                  extraData={seen}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  scrollEventThrottle={100}
                  onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
                    stickToEnd.current = contentSize.height - layoutMeasurement.height - contentOffset.y < NEAR_END
                  }}
                  onContentSizeChange={() => {
                    if (stickToEnd.current) listRef.current?.scrollToEnd({ animated: false })
                  }}
                  // The list gets shorter when the keyboard opens; the newest message stays in sight
                  onLayout={() => {
                    if (stickToEnd.current) listRef.current?.scrollToEnd({ animated: false })
                  }}
                  ListHeaderComponent={
                    hasMore ? (
                      <Pressable onPress={loadOlder} disabled={isLoadingOlder} style={$older} accessibilityRole="button">
                        {isLoadingOlder ? (
                          <ActivityIndicator color={colors.theme} />
                        ) : (
                          <Text text="Load earlier messages" style={$olderText} />
                        )}
                      </Pressable>
                    ) : undefined
                  }
                  ListEmptyComponent={
                    <View style={$hello}>
                      <ChatAvatar name={name} photo={photo} size={84} />
                      <Text text={name} style={$helloName} numberOfLines={1} />
                      <Text text={`Say hello to ${name}.`} style={$helloText} />
                    </View>
                  }
                  ListFooterComponent={
                    isTyping ? (
                      <View style={[$row, $rowFirst]} accessibilityLabel={`${name} is typing`}>
                        <View style={$avatarSlot}>
                          <ChatAvatar name={name} photo={photo} size={28} />
                        </View>
                        <View style={[$bubble, $bubbleTheirs, $typingBubble]}>
                          <TypingDots />
                        </View>
                      </View>
                    ) : undefined
                  }
                  renderItem={({ item, index }) => (
                    <MessageRow
                      item={item}
                      before={messages[index - 1]}
                      after={messages[index + 1]}
                      name={name}
                      photo={photo}
                      // "Seen" only under the very last message, and only when it is yours, as on Instagram
                      seenAt={
                        index === messages.length - 1 && item.from_me && !!seen && seen.message_id >= item.id ? seen.at : null
                      }
                      slide={slide}
                      onHold={setHeld}
                    />
                  )}
                />
              </View>
            </GestureDetector>
          </GestureHandlerRootView>

          <View style={$footer}>
            {!!sendError && <Text text={sendError} style={$error} />}

            {!!editing && summary.can_send && (
              <View style={$editBar}>
                <FontAwesome name="pencil" size={12} color={colors.theme} />
                <Text text="Editing message" style={$editBarText} />
                <Pressable onPress={cancelEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel editing">
                  <FontAwesome name="times" size={16} color={colors.design.msgMuted} />
                </Pressable>
              </View>
            )}

            {summary.can_send ? (
              <View style={$typeBox}>
                <TextInput
                  value={draft}
                  onChangeText={changeDraft}
                  placeholder="Type your message"
                  placeholderTextColor={colors.design.msgMuted}
                  style={$typeInput}
                  onSubmitEditing={send}
                  returnKeyType="send"
                  maxLength={2000}
                  multiline
                  submitBehavior="submit"
                  onKeyPress={sendOnEnter(send)}
                  accessibilityLabel="Type your message"
                />
                <Pressable
                  onPress={send}
                  disabled={!canSend}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={editing ? "Save edit" : "Send"}
                  style={({ pressed }) => [$sendButton, !canSend && $sendButtonOff, pressed && { opacity: 0.85 }]}
                >
                  {isSending ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <FontAwesome name={editing ? "check" : "send"} size={15} color={colors.white} />
                  )}
                </Pressable>
              </View>
            ) : (
              <>
                <Text text={summary.blocked_reason ?? "You cannot message this account."} style={$blocked} />
                {summary.blocked_by_me && (
                  <Pressable
                    onPress={unblock}
                    disabled={isUnblocking}
                    accessibilityRole="button"
                    style={({ pressed }) => [$unblock, pressed && { opacity: 0.85 }]}
                  >
                    {isUnblocking ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text text="Unblock" style={$unblockText} />
                    )}
                  </Pressable>
                )}
              </>
            )}
          </View>
        </>
      )}

      <MessageOptionsSheet
        message={held}
        onClose={() => setHeld(null)}
        onEdit={startEdit}
        onUnsend={unsend}
      />
    </Screen>
  )
}

/**
 * One message. Its time sits just past the right edge and comes into view while the list is dragged left.
 * Holding one of your own messages in its first 5 minutes opens Edit / Unsend.
 */
function MessageRow({
  item,
  before,
  after,
  name,
  photo,
  seenAt,
  slide,
  onHold,
}: {
  item: ApiChatMessage
  before?: ApiChatMessage
  after?: ApiChatMessage
  name: string
  photo?: string | null
  seenAt: string | null
  slide: SharedValue<number>
  onHold: (message: ApiChatMessage) => void
}) {
  const startsGroup = !isSameGroup(before, item)
  const endsGroup = !isSameGroup(item, after)
  const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }))
  const holdable = canChange(item)

  return (
    <View>
      {(!before || !isSameDay(before, item)) && (
        <View style={$dayPill}>
          <Text text={dayOf(item.created_at)} style={$dayText} />
        </View>
      )}
      <Animated.View style={slideStyle}>
        {!!item.edited && (
          <Text
            text="Edited"
            style={[$edited, item.from_me ? $editedMine : $editedTheirs, startsGroup && $editedFirst]}
          />
        )}
        <View style={[$row, startsGroup && !item.edited && $rowFirst, item.from_me && $rowMine]}>
          {!item.from_me && (
            <View style={$avatarSlot}>
              {endsGroup && <ChatAvatar name={name} photo={photo} size={28} />}
            </View>
          )}
          <Pressable
            onLongPress={holdable ? () => onHold(item) : undefined}
            delayLongPress={350}
            disabled={!holdable}
            accessibilityHint={holdable ? "Hold to edit or unsend" : undefined}
            style={[
              $bubble,
              item.from_me ? $bubbleMine : $bubbleTheirs,
              !startsGroup && (item.from_me ? { borderTopRightRadius: 6 } : { borderTopLeftRadius: 6 }),
              item.from_me ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 },
            ]}
          >
            <Text text={item.text} style={item.from_me ? $textMine : $textTheirs} />
          </Pressable>
          <View style={$slideTime} pointerEvents="none">
            <Text text={moment(item.created_at).format("h:mm A")} style={$slideTimeText} numberOfLines={1} />
          </View>
        </View>
      </Animated.View>
      {!!seenAt && <Text text={seenText(seenAt)} style={[$time, $timeMine, $seen]} accessibilityLiveRegion="polite" />}
    </View>
  )
}

const CHAT_BACKGROUND = "#FBF6F6"

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: CHAT_BACKGROUND,
}

const $header: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
  height: 38,
}

const $headerText: ViewStyle = {
  flex: 1,
  marginLeft: 10,
  justifyContent: "center",
}

const $headerName: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 21,
  color: colors.white,
}

const $headerTyping: TextStyle = {
  fontSize: 12,
  lineHeight: 15,
  color: "rgba(255, 255, 255, 0.85)",
}

const $headerOnline: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $headerOnlineDot: ViewStyle = {
  width: 8,
  height: 8,
  borderRadius: 4,
  marginRight: 5,
  backgroundColor: colors.design.online,
  borderWidth: 1,
  borderColor: colors.white,
}

const $loading: ViewStyle = {
  marginTop: 60,
}

const $messages: ViewStyle = {
  flex: 1,
}

const $messagesContent: ViewStyle = {
  flexGrow: 1,
  paddingHorizontal: 12,
  paddingTop: 12,
  paddingBottom: 8,
}

const $older: ViewStyle = {
  alignSelf: "center",
  paddingVertical: 10,
  paddingHorizontal: 14,
}

const $olderText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
}

const $hello: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 40,
}

const $helloName: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 18,
  lineHeight: 24,
  color: colors.design.heading,
  marginTop: 14,
}

const $helloText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.msgMuted,
  marginTop: 2,
}

const $dayPill: ViewStyle = {
  alignSelf: "center",
  backgroundColor: colors.design.navHover,
  borderRadius: 12,
  paddingVertical: 3,
  paddingHorizontal: 12,
  marginTop: 14,
  marginBottom: 2,
}

const $dayText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 11,
  lineHeight: 16,
  color: colors.theme,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-end",
  marginTop: 3,
}

const $rowFirst: ViewStyle = {
  marginTop: 12,
}

const $rowMine: ViewStyle = {
  justifyContent: "flex-end",
}

const $avatarSlot: ViewStyle = {
  width: 28,
  marginRight: 8,
}

const $bubble: ViewStyle = {
  paddingVertical: 9,
  paddingHorizontal: 14,
  maxWidth: "78%",
  borderRadius: 20,
}

const $bubbleTheirs: ViewStyle = {
  backgroundColor: colors.white,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.08,
  shadowRadius: 3,
  elevation: 1,
}

const $bubbleMine: ViewStyle = {
  backgroundColor: colors.theme,
  shadowColor: colors.theme,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.25,
  shadowRadius: 4,
  elevation: 2,
}

const $typingBubble: ViewStyle = {
  paddingVertical: 10,
}

const $textTheirs: TextStyle = {
  textAlign: "left",
  fontSize: 15,
  lineHeight: 21,
  color: colors.design.heading,
}

const $textMine: TextStyle = {
  ...$textTheirs,
  color: colors.white,
}

const $time: TextStyle = {
  fontSize: 10,
  lineHeight: 14,
  marginTop: 4,
  color: colors.design.msgMuted,
}

const $timeMine: TextStyle = {
  textAlign: "right",
  marginRight: 4,
}

const $seen: TextStyle = {
  marginTop: 3,
  fontFamily: typography.primary.medium,
}

/** Just past the right edge, so it only shows while the messages are dragged left */
const $slideTime: ViewStyle = {
  position: "absolute",
  left: "100%",
  top: 0,
  bottom: 0,
  width: TIME_SLIDE - 14,
  marginLeft: 16,
  justifyContent: "center",
}

const $slideTimeText: TextStyle = {
  fontSize: 11,
  lineHeight: 14,
  color: colors.design.msgMuted,
}

const $edited: TextStyle = {
  fontSize: 11,
  lineHeight: 14,
  marginTop: 4,
  marginBottom: 2,
  color: colors.design.msgMuted,
}

const $editedFirst: TextStyle = {
  marginTop: 12,
}

const $editedMine: TextStyle = {
  textAlign: "right",
  marginRight: 6,
}

const $editedTheirs: TextStyle = {
  marginLeft: 42,
}

const $editBar: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  paddingHorizontal: 10,
  paddingBottom: 8,
}

const $editBarText: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
}

const $footer: ViewStyle = {
  backgroundColor: colors.white,
  borderTopLeftRadius: 22,
  borderTopRightRadius: 22,
  paddingHorizontal: 12,
  paddingTop: 10,
  paddingBottom: 10,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: -2 },
  shadowOpacity: 0.06,
  shadowRadius: 6,
  elevation: 6,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginBottom: 8,
  marginHorizontal: 8,
}

const $blocked: TextStyle = {
  textAlign: "center",
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  backgroundColor: "#F4F4F6",
  borderRadius: 14,
  padding: 12,
}

const $unblock: ViewStyle = {
  height: 44,
  borderRadius: 14,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 8,
}

const $unblockText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.white,
}

const $typeBox: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "#F4F4F6",
  borderRadius: 26,
  paddingLeft: 18,
  paddingRight: 6,
  paddingVertical: 4,
}

const $sendButton: ViewStyle = {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}

const $sendButtonOff: ViewStyle = {
  backgroundColor: "#CFCFD4",
}

const $typeInput: TextStyle = {
  flex: 1,
  maxHeight: 110,
  paddingVertical: 10,
  fontSize: 14,
  fontFamily: typography.primary.normal,
  color: colors.design.heading,
}
