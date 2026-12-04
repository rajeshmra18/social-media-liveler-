import React from "react"
import { Modal, Pressable, TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Text } from "../../components"
import { ApiChatMessage } from "../../api/api"
import { colors, typography } from "../../theme"
import { useWideDialog } from "../../utils/webLayout"

export interface MessageOptionsSheetProps {
  /** Your message that was held down. The sheet is closed while this is null. */
  message: ApiChatMessage | null
  onClose: () => void
  onEdit: (message: ApiChatMessage) => void
  onUnsend: (message: ApiChatMessage) => void
}

/** What comes up when you hold one of your messages in its first 5 minutes: edit or unsend it, as on Instagram */
export function MessageOptionsSheet({ message, onClose, onEdit, onUnsend }: MessageOptionsSheetProps) {
  const insets = useSafeAreaInsets()
  const dialog = useWideDialog()
  if (!message) return null

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={$backdrop} onPress={onClose} accessibilityLabel="Close options" />
      <View style={[$sheet, { paddingBottom: insets.bottom + 14 }, dialog.floating]}>
        <View style={$handle} />
        <View style={$quote}>
          <Text text={message.text} style={$quoteText} numberOfLines={3} />
        </View>
        <Option icon="pencil" label="Edit" onPress={() => onEdit(message)} />
        <Option icon="undo" label="Unsend" danger onPress={() => onUnsend(message)} />
        <Text text="You can edit or unsend a message for 5 minutes after sending it." style={$note} />
      </View>
    </Modal>
  )
}

function Option({
  icon,
  label,
  danger,
  onPress,
}: {
  icon: React.ComponentProps<typeof FontAwesome>["name"]
  label: string
  danger?: boolean
  onPress: () => void
}) {
  const color = danger ? colors.theme : colors.design.heading
  return (
    <Pressable
      onPress={onPress}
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

const $quote: ViewStyle = {
  alignSelf: "flex-end",
  maxWidth: "80%",
  backgroundColor: colors.theme,
  borderRadius: 18,
  paddingVertical: 8,
  paddingHorizontal: 14,
  marginHorizontal: 8,
  marginBottom: 10,
}

const $quoteText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.white,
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

const $note: TextStyle = {
  fontSize: 12,
  lineHeight: 17,
  color: colors.design.msgMuted,
  textAlign: "center",
  marginTop: 6,
  paddingHorizontal: 8,
}
