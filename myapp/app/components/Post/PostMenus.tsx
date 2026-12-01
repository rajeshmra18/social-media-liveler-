import React, { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"
import Modal from "react-native-modal"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { useWideDialog } from "../../utils/webLayout"
import { Text } from "../Text"

/**
 * The popups of your own posts: a bottom sheet to pick Edit or Delete, and a card to change the caption.
 */

export interface PostActionSheetProps {
  isVisible: boolean
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  /** Called when the sheet has finished closing, so the next popup can open without overlapping */
  onHidden?: () => void
}

export function PostActionSheet(props: PostActionSheetProps) {
  const { isVisible, onClose, onEdit, onDelete, onHidden } = props
  const dialog = useWideDialog()

  return (
    <Modal
      isVisible={isVisible}
      onBackdropPress={onClose}
      onBackButtonPress={onClose}
      onModalHide={onHidden}
      backdropOpacity={0.5}
      animationInTiming={250}
      animationOutTiming={200}
      backdropTransitionOutTiming={0}
      style={[$sheetModal, dialog.frame]}
    >
      <View style={[$sheet, dialog.centered]}>
        <View style={$handle} />
        <SheetRow icon="pencil" label="Edit caption" onPress={onEdit} />
        <SheetRow icon="trash" label="Delete post" onPress={onDelete} danger />
        <Pressable onPress={onClose} style={({ pressed }) => [$cancel, pressed && { opacity: 0.7 }]}>
          <Text text="Cancel" style={$cancelText} />
        </Pressable>
      </View>
    </Modal>
  )
}

function SheetRow(props: { icon: "pencil" | "trash"; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [$row, pressed && { backgroundColor: colors.design.navHover }]}
    >
      <View style={$rowIcon}>
        <FontAwesome name={props.icon} size={16} color={colors.theme} />
      </View>
      <Text text={props.label} style={[$rowLabel, props.danger && { color: colors.theme }]} />
    </Pressable>
  )
}

// ---------------------------------------------------------------------------

const MAX_CAPTION = 2200

export interface EditCaptionModalProps {
  isVisible: boolean
  caption: string
  onClose: () => void
  /** Saves the new caption. Returns an error text, or "" when it worked. */
  onSave: (caption: string) => Promise<string>
}

export function EditCaptionModal(props: EditCaptionModalProps) {
  const { isVisible, caption, onClose, onSave } = props
  const [text, setText] = useState(caption)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState("")

  // Start from the saved caption each time the popup opens
  useEffect(() => {
    if (isVisible) {
      setText(caption)
      setError("")
    }
  }, [isVisible])

  async function save() {
    setIsSaving(true)
    const problem = await onSave(text.trim())
    setIsSaving(false)
    if (problem) setError(problem)
    else onClose()
  }

  return (
    <Modal
      isVisible={isVisible}
      onBackdropPress={isSaving ? undefined : onClose}
      onBackButtonPress={isSaving ? undefined : onClose}
      backdropOpacity={0.5}
      animationIn="zoomIn"
      animationOut="zoomOut"
      animationInTiming={250}
      animationOutTiming={200}
      avoidKeyboard
      style={$centerModal}
    >
      <View style={$card}>
        <Text text="Edit caption" style={$title} />
        <TextInput
          value={text}
          onChangeText={(value) => {
            setText(value)
            setError("")
          }}
          placeholder="Write a caption..."
          placeholderTextColor={colors.design.inputText}
          multiline
          maxLength={MAX_CAPTION}
          editable={!isSaving}
          autoFocus
          style={$input}
        />
        <Text text={`${text.length}/${MAX_CAPTION}`} style={$counter} />
        {!!error && <Text text={error} size="xs" style={$error} />}
        <View style={$buttons}>
          <Pressable onPress={onClose} disabled={isSaving} style={[$button, $buttonOutline]}>
            <Text text="Cancel" style={$buttonOutlineText} />
          </Pressable>
          <Pressable onPress={save} disabled={isSaving} style={[$button, $buttonSolid]}>
            {isSaving ? <ActivityIndicator color={colors.white} /> : <Text text="Save" style={$buttonSolidText} />}
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

// ---------------------------------------------------------------------------

const $sheetModal: ViewStyle = { justifyContent: "flex-end", margin: 0 }

const $sheet: ViewStyle = {
  backgroundColor: colors.white,
  borderTopLeftRadius: 24,
  borderTopRightRadius: 24,
  paddingHorizontal: 16,
  paddingTop: 10,
  paddingBottom: 24,
}

const $handle: ViewStyle = {
  alignSelf: "center",
  width: 40,
  height: 4,
  borderRadius: 2,
  backgroundColor: "#E0E0E5",
  marginBottom: 12,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 12,
  paddingHorizontal: 8,
  borderRadius: 14,
}

const $rowIcon: ViewStyle = {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 14,
}

const $rowLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
}

const $cancel: ViewStyle = {
  marginTop: 8,
  height: 48,
  borderRadius: 24,
  backgroundColor: "#F4F4F6",
  alignItems: "center",
  justifyContent: "center",
}

const $cancelText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
}

const $centerModal: ViewStyle = { justifyContent: "center", margin: 0, paddingHorizontal: 20 }

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 20,
  padding: 18,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 8,
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 18,
  lineHeight: 24,
  color: colors.design.heading,
  marginBottom: 12,
}

const $input: TextStyle = {
  minHeight: 110,
  maxHeight: 220,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  borderRadius: 14,
  padding: 12,
  fontSize: 15,
  lineHeight: 22,
  color: colors.design.heading,
  textAlignVertical: "top",
}

const $counter: TextStyle = {
  alignSelf: "flex-end",
  fontSize: 12,
  color: colors.design.cardLabel,
  marginTop: 6,
}

const $error: TextStyle = {
  color: colors.error,
  marginTop: 8,
}

const $buttons: ViewStyle = {
  flexDirection: "row",
  marginTop: 16,
}

const $button: ViewStyle = {
  flex: 1,
  height: 46,
  borderRadius: 23,
  alignItems: "center",
  justifyContent: "center",
  marginHorizontal: 6,
}

const $buttonOutline: ViewStyle = {
  borderWidth: 1,
  borderColor: colors.theme,
  backgroundColor: colors.white,
}

const $buttonSolid: ViewStyle = {
  backgroundColor: colors.theme,
}

const $buttonOutlineText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.theme,
}

const $buttonSolidText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.white,
}
