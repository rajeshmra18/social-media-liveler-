import React, { useState } from "react"
import { ActivityIndicator, Pressable, TextStyle, View, ViewStyle } from "react-native"
import Modal from "react-native-modal"
import { TextInput } from "react-native-paper"
import { Text } from "../../../components"
import { profileApi } from "../../../api/api"
import { useStores } from "../../../models"
import { colors, typography } from "../../../theme"
import { showToast } from "../../../utils"
import { useWideDialog } from "../../../utils/webLayout"

/**
 * Closes the account for good, after the person types their password. The server removes their details,
 * posts, stories, comments, likes, follows and chats; then they are signed out on this phone.
 */
export function DeleteAccountModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const {
    auth: { logout },
  } = useStores()
  const dialog = useWideDialog(440)
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)

  const close = () => {
    if (isDeleting) return
    setPassword("")
    setError("")
    onClose()
  }

  const remove = async () => {
    if (!password) {
      setError("Enter your password")
      return
    }
    setError("")
    setIsDeleting(true)
    const result = await profileApi.deleteAccount(password)
    if (!result.ok) {
      setIsDeleting(false)
      setError(result.error.fieldErrors.password ?? result.error.message)
      return
    }
    showToast("Your account has been deleted")
    await logout()
  }

  return (
    <Modal
      supportedOrientations={["portrait"]}
      isVisible={visible}
      onBackdropPress={close}
      onBackButtonPress={close}
      backdropOpacity={0.5}
      animationIn="zoomIn"
      animationOut="zoomOut"
      avoidKeyboard
      style={[$modal, dialog.frame]}
    >
      <View style={[$card, dialog.centered]}>
        <Text text="Delete your account?" style={$title} />
        <Text
          text="Your profile, posts, stories, comments, likes, followers and chats will be removed for good. Earnings not yet paid will be lost. This cannot be undone."
          style={$message}
        />
        <TextInput
          mode="outlined"
          label="Your password"
          value={password}
          onChangeText={(text) => {
            setPassword(text)
            setError("")
          }}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          outlineColor={colors.design.inputBorder}
          activeOutlineColor={colors.theme}
          textColor={colors.design.heading}
          style={$input}
          outlineStyle={$inputOutline}
          error={!!error}
          onSubmitEditing={remove}
        />
        {!!error && <Text text={error} size="xs" style={$error} />}
        <Pressable
          onPress={remove}
          disabled={isDeleting}
          accessibilityRole="button"
          style={({ pressed }) => [$deleteButton, pressed && { opacity: 0.85 }]}
        >
          {isDeleting ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text text="Delete account" style={$deleteText} />
          )}
        </Pressable>
        <Pressable onPress={close} disabled={isDeleting} accessibilityRole="button" style={$cancelButton}>
          <Text text="Cancel" style={$cancelText} />
        </Pressable>
      </View>
    </Modal>
  )
}

const $modal: ViewStyle = {
  justifyContent: "center",
  margin: 0,
  paddingHorizontal: 24,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 20,
  padding: 20,
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 18,
  lineHeight: 24,
  color: colors.design.heading,
}

const $message: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  marginTop: 8,
  marginBottom: 14,
}

const $input: TextStyle = {
  backgroundColor: colors.white,
}

const $inputOutline: ViewStyle = {
  borderRadius: 12,
}

const $error: TextStyle = {
  color: colors.error,
  marginTop: 6,
}

const $deleteButton: ViewStyle = {
  marginTop: 16,
  backgroundColor: colors.theme,
  borderRadius: 24,
  height: 48,
  alignItems: "center",
  justifyContent: "center",
}

const $deleteText: TextStyle = {
  color: colors.white,
  fontSize: 16,
  lineHeight: 22,
  fontFamily: typography.primary.medium,
}

const $cancelButton: ViewStyle = {
  marginTop: 6,
  height: 44,
  alignItems: "center",
  justifyContent: "center",
}

const $cancelText: TextStyle = {
  color: colors.design.heading,
  fontSize: 15,
  lineHeight: 20,
  fontFamily: typography.primary.medium,
}
