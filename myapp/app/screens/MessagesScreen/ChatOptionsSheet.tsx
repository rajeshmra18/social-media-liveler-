import React, { useState } from "react"
import { ActivityIndicator, Modal, Pressable, TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Text } from "../../components"
import { ApiConversation, chatApi } from "../../api/api"
import { colors, typography } from "../../theme"
import { useWideDialog } from "../../utils/webLayout"
import { ChatAvatar } from "./ChatAvatar"

export interface ChatOptionsSheetProps {
  /** The chat that was held down. The sheet is closed while this is null. */
  chat: ApiConversation | null
  onClose: () => void
  /** Something changed, so the list should be asked for again */
  onChanged: () => void
}

/** What comes up when a chat is held down: pin, delete, mute and block. Delete and block ask first. */
export function ChatOptionsSheet({ chat, onClose, onChanged }: ChatOptionsSheetProps) {
  const insets = useSafeAreaInsets()
  const dialog = useWideDialog()
  const [confirming, setConfirming] = useState<"delete" | "block" | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState("")

  function close() {
    setConfirming(null)
    setError("")
    onClose()
  }

  async function run(action: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    setIsBusy(true)
    setError("")
    const result = await action()
    setIsBusy(false)
    if (result.ok) {
      close()
      onChanged()
    } else {
      setError(result.error?.message ?? "That did not work. Please try again.")
    }
  }

  if (!chat) return null
  const { id, other, pinned, muted, blocked_by_me: blocked } = chat

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={$backdrop} onPress={close} accessibilityLabel="Close options" />
      <View style={[$sheet, { paddingBottom: insets.bottom + 14 }, dialog.floating]}>
        <View style={$handle} />

        {confirming ? (
          <>
            <Text
              text={confirming === "delete" ? `Delete chat with ${other.name}?` : `Block ${other.name}?`}
              style={$confirmTitle}
            />
            <Text
              text={
                confirming === "delete"
                  ? `It goes from your chats only, and ${other.name} keeps their copy. If they write again, the chat comes back without the old messages.`
                  : "Neither of you can message the other or see the other's posts, stories or comments. You also stop following each other, and that does not come back when you unblock."
              }
              style={$confirmText}
            />
            {!!error && <Text text={error} style={$error} />}
            <Pressable
              onPress={() => run(() => (confirming === "delete" ? chatApi.deleteChat(id) : chatApi.block(id)))}
              disabled={isBusy}
              accessibilityRole="button"
              style={({ pressed }) => [$confirmButton, $confirmDanger, pressed && { opacity: 0.85 }]}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text text={confirming === "delete" ? "Delete chat" : "Block"} style={$confirmDangerText} />
              )}
            </Pressable>
            <Pressable
              onPress={() => setConfirming(null)}
              disabled={isBusy}
              accessibilityRole="button"
              style={({ pressed }) => [$confirmButton, $confirmCancel, pressed && { opacity: 0.85 }]}
            >
              <Text text="Cancel" style={$confirmCancelText} />
            </Pressable>
          </>
        ) : (
          <>
            <View style={$who}>
              <ChatAvatar name={other.name} photo={other.profile_photo} size={40} />
              <Text text={other.name} style={$whoName} numberOfLines={1} />
              {isBusy && <ActivityIndicator size="small" color={colors.theme} />}
            </View>
            {!!error && <Text text={error} style={$error} />}

            <Option
              icon="thumb-tack"
              label={pinned ? "Unpin" : "Pin"}
              disabled={isBusy}
              onPress={() => run(() => chatApi.setOptions(id, { pinned: !pinned }))}
            />
            <Option icon="trash" label="Delete" danger disabled={isBusy} onPress={() => setConfirming("delete")} />
            <Option
              icon={muted ? "bell" : "bell-slash"}
              label={muted ? "Unmute messages" : "Mute messages"}
              disabled={isBusy}
              onPress={() => run(() => chatApi.setOptions(id, { muted: !muted }))}
            />
            {blocked ? (
              <Option icon="ban" label="Unblock" disabled={isBusy} onPress={() => run(() => chatApi.unblock(id))} />
            ) : (
              <Option icon="ban" label="Block" danger disabled={isBusy} onPress={() => setConfirming("block")} />
            )}
          </>
        )}
      </View>
    </Modal>
  )
}

function Option({
  icon,
  label,
  danger,
  disabled,
  onPress,
}: {
  icon: React.ComponentProps<typeof FontAwesome>["name"]
  label: string
  danger?: boolean
  disabled: boolean
  onPress: () => void
}) {
  const color = danger ? colors.theme : colors.design.heading
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [$option, pressed && { backgroundColor: colors.design.navHover }]}
    >
      <View style={$optionIcon}>
        <FontAwesome name={icon} size={18} color={color} />
      </View>
      <Text text={label} style={[$optionLabel, { color }]} />
    </Pressable>
  )
}

const $backdrop: ViewStyle = {
  flex: 1,
  backgroundColor: "rgba(0, 0, 0, 0.4)",
}

const $sheet: ViewStyle = {
  backgroundColor: colors.white,
  borderTopLeftRadius: 22,
  borderTopRightRadius: 22,
  paddingHorizontal: 12,
  paddingTop: 10,
}

const $handle: ViewStyle = {
  alignSelf: "center",
  width: 40,
  height: 5,
  borderRadius: 3,
  backgroundColor: "#DDDDDD",
  marginBottom: 14,
}

const $who: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingHorizontal: 8,
  paddingBottom: 12,
  marginBottom: 4,
  borderBottomWidth: 1,
  borderBottomColor: "#F0F0F0",
}

const $whoName: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
}

const $option: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  height: 50,
  borderRadius: 12,
  paddingHorizontal: 8,
}

const $optionIcon: ViewStyle = {
  width: 40,
  alignItems: "center",
}

const $optionLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  lineHeight: 20,
  marginLeft: 6,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  textAlign: "center",
  marginVertical: 6,
}

const $confirmTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 24,
  color: colors.design.heading,
  textAlign: "center",
}

const $confirmText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  textAlign: "center",
  marginTop: 6,
  paddingHorizontal: 8,
}

const $confirmButton: ViewStyle = {
  height: 48,
  borderRadius: 12,
  alignItems: "center",
  justifyContent: "center",
  marginHorizontal: 8,
}

const $confirmDanger: ViewStyle = {
  backgroundColor: colors.theme,
  marginTop: 16,
}

const $confirmDangerText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  color: colors.white,
}

const $confirmCancel: ViewStyle = {
  backgroundColor: "#F2F2F4",
  marginTop: 10,
}

const $confirmCancelText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}
