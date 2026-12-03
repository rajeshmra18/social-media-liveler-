import React, { useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { Image } from "expo-image"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Ionicons from "@expo/vector-icons/Ionicons"
import moment from "moment"
import { colors, typography } from "../../theme"
import { sendOnEnter, useWideDialog } from "../../utils/webLayout"
import { Text } from "../Text"
import { Overlay } from "../Overlay"
import { ApiComment, mediaUrl, postsApi } from "../../api/api"
import { designProfile } from "../../../assets/design"

const MAX_COMMENT = 500

/** True while the phone's keyboard is open */
function useKeyboardShown() {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setShown(true))
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setShown(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return shown
}

export interface CommentsSheetProps {
  visible: boolean
  postId: number
  onClose: () => void
  /** Called with the post's new comment count after a comment is added or deleted */
  onCountChange: (count: number) => void
  /** Opens a commenter's profile; without it, their name and photo cannot be tapped */
  onOpenAccount?: (id: number, name: string) => void
}

/**
 * The comments of a post in a sheet that slides up from the bottom, like Instagram: oldest first,
 * with a box at the bottom to add one. Your own comments, and any comment on your own post, can be deleted.
 */
export function CommentsSheet({ visible, postId, onClose, onCountChange, onOpenAccount }: CommentsSheetProps) {
  const insets = useSafeAreaInsets()
  const keyboardShown = useKeyboardShown()
  const dialog = useWideDialog(600)
  const list = useRef<FlatList<ApiComment>>(null)
  const [comments, setComments] = useState<ApiComment[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [text, setText] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState("")
  // The comment whose Delete was tapped once; a second tap deletes it
  const [confirmId, setConfirmId] = useState<number | null>(null)

  const load = async (cursor?: string) => {
    setIsLoading(true)
    setLoadError("")
    const result = await postsApi.comments(postId, cursor)
    setIsLoading(false)
    if (!result.ok) {
      setLoadError(result.error.message)
      return
    }
    setComments((current) => (cursor ? [...current, ...result.data.results] : result.data.results))
    setNextCursor(result.data.next_cursor)
  }

  // Fresh comments every time the sheet opens
  useEffect(() => {
    if (!visible) return
    setComments([])
    setNextCursor(null)
    setSendError("")
    setConfirmId(null)
    load()
  }, [visible, postId])

  const send = async () => {
    const words = text.trim()
    if (!words || isSending) return
    setIsSending(true)
    setSendError("")
    const result = await postsApi.addComment(postId, words)
    setIsSending(false)
    if (!result.ok) {
      setSendError(result.error.fieldErrors.text ?? result.error.message)
      return
    }
    setText("")
    setComments((current) => [...current, result.data.comment])
    onCountChange(result.data.comment_count)
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 100)
  }

  const remove = async (comment: ApiComment) => {
    if (confirmId !== comment.id) {
      setConfirmId(comment.id)
      return
    }
    setConfirmId(null)
    const result = await postsApi.deleteComment(postId, comment.id)
    if (!result.ok) {
      setSendError(result.error.message)
      return
    }
    setComments((current) => current.filter((item) => item.id !== comment.id))
    onCountChange(result.data.comment_count)
  }

  const canSend = !!text.trim() && !isSending

  return (
    // Drawn in the app's own window (not a Modal) so the keyboard lifts the comment box on Android too
    <Overlay visible={visible} onRequestClose={onClose} animation="slide">
      <KeyboardAvoidingView style={$fill} behavior={Platform.OS === "web" ? undefined : "padding"}>
        <Pressable
          style={[$backdrop, { minHeight: insets.top + 16 }]}
          onPress={onClose}
          accessibilityLabel="Close comments"
        />
        {/* The keyboard covers the phone's bottom edge, so the gap for it is only needed while it is closed */}
        <View style={[$sheet, { paddingBottom: keyboardShown ? 8 : insets.bottom + 8 }, dialog.floating]}>
          <View style={$handle} />
          <View style={$header}>
            <Text text="Comments" style={$title} />
            <Pressable onPress={onClose} hitSlop={12} style={$closeButton} accessibilityLabel="Close comments">
              <Ionicons name="close" size={22} color={colors.design.heading} />
            </Pressable>
          </View>

          <FlatList
            ref={list}
            data={comments}
            keyExtractor={(item) => String(item.id)}
            style={$list}
            contentContainerStyle={$listContent}
            keyboardShouldPersistTaps="handled"
            onEndReachedThreshold={0.4}
            onEndReached={() => nextCursor && !isLoading && load(nextCursor)}
            renderItem={({ item }) => (
              <View style={$row}>
                <Pressable
                  onPress={() => onOpenAccount?.(item.author.id, item.author.name)}
                  disabled={!onOpenAccount}
                  accessibilityLabel={`Open ${item.author.name}'s profile`}
                >
                  <Image
                    source={item.author.profile_photo ? { uri: mediaUrl(item.author.profile_photo) } : designProfile}
                    style={$avatar}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                </Pressable>
                <View style={$body}>
                  <Pressable
                    onPress={() => onOpenAccount?.(item.author.id, item.author.name)}
                    disabled={!onOpenAccount}
                    accessibilityLabel={`Open ${item.author.name}'s profile`}
                    style={$metaLink}
                  >
                    <Text style={$meta} numberOfLines={1}>
                      <Text text={item.author.name} style={$name} />
                      {"  "}
                      <Text text={moment(item.created_at).fromNow(true)} style={$time} />
                    </Text>
                  </Pressable>
                  <Text text={item.text} style={$text} />
                  {item.can_delete && (
                    <Pressable onPress={() => remove(item)} hitSlop={8} style={$deleteLink}>
                      <Text
                        text={confirmId === item.id ? "Tap again to delete" : "Delete"}
                        style={[$deleteText, confirmId === item.id && { color: colors.theme }]}
                      />
                    </Pressable>
                  )}
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View style={$empty}>
                {isLoading ? (
                  <ActivityIndicator color={colors.theme} />
                ) : loadError ? (
                  <Text text={loadError} style={$emptyText} />
                ) : (
                  <>
                    <View style={$emptyIcon}>
                      <Ionicons name="chatbubbles-outline" size={30} color={colors.theme} />
                    </View>
                    <Text text="No comments yet" style={$emptyTitle} />
                    <Text text="Start the conversation." style={$emptyText} />
                  </>
                )}
              </View>
            }
            ListFooterComponent={
              isLoading && !!comments.length ? <ActivityIndicator color={colors.theme} style={$more} /> : undefined
            }
          />

          {!!sendError && <Text text={sendError} size="xs" style={$error} />}
          <View style={$inputBar}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Add a comment..."
              placeholderTextColor={colors.design.inputText}
              maxLength={MAX_COMMENT}
              multiline
              onKeyPress={sendOnEnter(send)}
              editable={!isSending}
              style={$input}
            />
            <Pressable
              onPress={send}
              disabled={!canSend}
              accessibilityLabel="Post comment"
              style={({ pressed }) => [$sendButton, !canSend && $sendOff, pressed && { opacity: 0.8 }]}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Ionicons name="arrow-up" size={20} color={colors.white} />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Overlay>
  )
}

const $fill: ViewStyle = { flex: 1 }

// Only as wide as the name, so tapping beside it does nothing
const $metaLink: ViewStyle = { alignSelf: "flex-start" }

const $backdrop: ViewStyle = {
  flex: 1,
  backgroundColor: "rgba(0, 0, 0, 0.4)",
}

const $sheet: ViewStyle = {
  height: "72%",
  // With the keyboard open there is less room: the sheet gets shorter (the list shrinks), never pushed off the top
  flexShrink: 1,
  backgroundColor: colors.white,
  borderTopLeftRadius: 26,
  borderTopRightRadius: 26,
  marginTop: -26,
}

const $handle: ViewStyle = {
  alignSelf: "center",
  width: 40,
  height: 5,
  borderRadius: 3,
  backgroundColor: "#DDDDDD",
  marginTop: 10,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 12,
  borderBottomWidth: 1,
  borderBottomColor: "#F0F0F0",
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
}

const $closeButton: ViewStyle = {
  position: "absolute",
  right: 16,
}

const $list: ViewStyle = { flex: 1 }

const $listContent: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 8,
  paddingBottom: 12,
  flexGrow: 1,
}

const $row: ViewStyle = {
  flexDirection: "row",
  paddingVertical: 10,
}

const $avatar = {
  width: 36,
  height: 36,
  borderRadius: 18,
  marginRight: 12,
} as const

const $body: ViewStyle = { flex: 1 }

const $meta: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
}

const $name: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  color: colors.design.heading,
}

const $time: TextStyle = {
  fontSize: 12,
  color: colors.design.cardLabel,
}

const $text: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
  marginTop: 2,
}

const $deleteLink: ViewStyle = {
  alignSelf: "flex-start",
  marginTop: 4,
}

const $deleteText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
}

const $empty: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 40,
}

const $emptyIcon: ViewStyle = {
  width: 64,
  height: 64,
  borderRadius: 32,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 12,
}

const $emptyTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
}

const $emptyText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  textAlign: "center",
}

const $more: ViewStyle = { marginVertical: 12 }

const $error: TextStyle = {
  color: colors.theme,
  paddingHorizontal: 16,
  paddingBottom: 6,
}

const $inputBar: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-end",
  paddingHorizontal: 12,
  paddingTop: 10,
  borderTopWidth: 1,
  borderTopColor: "#F0F0F0",
}

const $input: TextStyle = {
  flex: 1,
  minHeight: 44,
  maxHeight: 110,
  backgroundColor: "#F6F6F8",
  borderRadius: 22,
  paddingHorizontal: 16,
  paddingTop: 12,
  paddingBottom: 12,
  marginRight: 10,
  fontFamily: typography.primary.normal,
  fontSize: 15,
  color: colors.design.heading,
}

const $sendButton: ViewStyle = {
  width: 44,
  height: 44,
  borderRadius: 22,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}

const $sendOff: ViewStyle = { opacity: 0.4 }
