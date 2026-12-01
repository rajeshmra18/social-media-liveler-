import React, { useState } from "react"
import { ActivityIndicator, Modal, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { colors, typography } from "../../theme"
import { useWideDialog } from "../../utils/webLayout"
import { Text } from "../Text"
import { ApiPublicProfile, FollowStatus, profileApi } from "../../api/api"

export interface FollowButtonProps {
  /** The account this button follows */
  userId: number
  name: string
  /** Private accounts get a request instead of an instant follow */
  isPrivate?: boolean
  status: FollowStatus
  /** True when they already follow you: the button then says "Follow back" */
  followsYou?: boolean
  /** Big for a profile page, small for a row in a list */
  size?: "large" | "small"
  /** Called with the new status, and the account's profile as the server now sees it */
  onChange: (status: FollowStatus, profile?: ApiPublicProfile) => void
}

/**
 * Follow, Requested or Following, like Instagram. Follow follows a public account at once and asks a
 * private one; Requested takes the request back; Following asks before unfollowing.
 */
export function FollowButton({
  userId,
  name,
  isPrivate,
  status,
  followsYou,
  size = "large",
  onChange,
}: FollowButtonProps) {
  const [isBusy, setIsBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState("")

  const send = async (follow: boolean) => {
    setIsBusy(true)
    setError("")
    const result = follow ? await profileApi.follow(userId) : await profileApi.unfollow(userId)
    setIsBusy(false)
    if (result.ok) onChange(result.data.follow_status, result.data)
    else setError(result.error.message)
  }

  const onPress = () => {
    if (isBusy) return
    if (status === "following") setConfirming(true)
    else send(status === "none")
  }

  const filled = status === "none"
  const label = status === "following" ? "Following" : status === "requested" ? "Requested" : followsYou ? "Follow back" : "Follow"

  return (
    <>
      <Pressable
        onPress={onPress}
        disabled={isBusy}
        accessibilityLabel={`${label} ${name}`}
        style={({ pressed }) => [
          size === "large" ? $large : $small,
          filled ? $filled : $outlined,
          pressed && { opacity: 0.8 },
        ]}
      >
        {isBusy ? (
          <ActivityIndicator size="small" color={filled ? colors.white : colors.design.heading} />
        ) : (
          <Text text={label} style={[size === "large" ? $labelLarge : $labelSmall, filled ? $labelFilled : $labelOutlined]} />
        )}
      </Pressable>
      {!!error && size === "large" && <Text text={error} style={$error} />}

      <UnfollowSheet
        visible={confirming}
        name={name}
        isPrivate={!!isPrivate}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          send(false)
        }}
      />
    </>
  )
}

/** "Unfollow Ben?" from the bottom of the screen, like Instagram */
function UnfollowSheet({
  visible,
  name,
  isPrivate,
  onCancel,
  onConfirm,
}: {
  visible: boolean
  name: string
  isPrivate: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const insets = useSafeAreaInsets()
  const dialog = useWideDialog()
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <Pressable style={$backdrop} onPress={onCancel} accessibilityLabel="Keep following" />
      <View style={[$sheet, { paddingBottom: insets.bottom + 12 }, dialog.floating]}>
        <View style={$handle} />
        <Text text={`Unfollow ${name}?`} style={$sheetTitle} />
        {isPrivate && (
          <Text
            text="Their posts will be hidden. If you change your mind, you'll have to ask to follow again."
            style={$sheetText}
          />
        )}
        <Pressable onPress={onConfirm} style={({ pressed }) => [$sheetButton, pressed && { opacity: 0.8 }]}>
          <Text text="Unfollow" style={$sheetDanger} />
        </Pressable>
        <Pressable onPress={onCancel} style={({ pressed }) => [$sheetButton, $sheetCancel, pressed && { opacity: 0.8 }]}>
          <Text text="Cancel" style={$sheetCancelText} />
        </Pressable>
      </View>
    </Modal>
  )
}

const $large: ViewStyle = {
  height: 38,
  borderRadius: 10,
  alignItems: "center",
  justifyContent: "center",
}

const $small: ViewStyle = {
  minWidth: 96,
  height: 32,
  paddingHorizontal: 14,
  borderRadius: 9,
  alignItems: "center",
  justifyContent: "center",
}

const $filled: ViewStyle = {
  backgroundColor: colors.theme,
}

const $outlined: ViewStyle = {
  backgroundColor: "#EFEFF2",
}

const $labelLarge: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
}

const $labelSmall: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  lineHeight: 18,
}

const $labelFilled: TextStyle = { color: colors.white }

const $labelOutlined: TextStyle = { color: colors.design.heading }

const $error: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.theme,
  marginTop: 6,
}

const $backdrop: ViewStyle = {
  flex: 1,
  backgroundColor: "rgba(0, 0, 0, 0.4)",
}

const $sheet: ViewStyle = {
  backgroundColor: colors.white,
  borderTopLeftRadius: 22,
  borderTopRightRadius: 22,
  paddingHorizontal: 20,
  paddingTop: 10,
}

const $handle: ViewStyle = {
  alignSelf: "center",
  width: 40,
  height: 5,
  borderRadius: 3,
  backgroundColor: "#DDDDDD",
  marginBottom: 16,
}

const $sheetTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 24,
  color: colors.design.heading,
  textAlign: "center",
}

const $sheetText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  textAlign: "center",
  marginTop: 6,
}

const $sheetButton: ViewStyle = {
  height: 48,
  borderRadius: 12,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 16,
  backgroundColor: colors.design.cardPink,
}

const $sheetDanger: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  color: colors.theme,
}

const $sheetCancel: ViewStyle = {
  backgroundColor: "#F2F2F4",
  marginTop: 10,
}

const $sheetCancelText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}
