import React, { useCallback, useState } from "react"
import { Image, ImageStyle, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import Ionicons from "@expo/vector-icons/Ionicons"
import { useFocusEffect, useNavigation } from "@react-navigation/native"
import { observer } from "mobx-react-lite"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { colors, typography } from "../../theme"
import { designLogo } from "../../../assets/design"
import { notificationsApi } from "../../api/api"
import { useWebLayout } from "../../utils/webLayout"
import { Text } from "../Text"

/** How often a main screen asks whether something new has happened */
const NOTIFICATIONS_REFRESH_MS = 30000

export interface TopBarProps {
  /**
   * Shows a back button before the logo, for screens opened from another screen.
   */
  onBack?: () => void
  /**
   * Shown in place of the logo, for a screen that belongs to one person or thing.
   */
  title?: React.ReactNode
  /**
   * Search text. The search bar is hidden when no onSearch is given.
   */
  search?: string
  onSearch?: (text: string) => void
  /** Hint shown in the empty search bar */
  searchPlaceholder?: string
}

/**
 * Red top bar: the logo, with a back button before it on screens opened from another screen,
 * and an optional search bar underneath. The main screens also get the notifications button.
 */
export const TopBar = observer(function TopBar(props: TopBarProps) {
  const { onBack, title, search, onSearch, searchPlaceholder } = props

  const insets = useSafeAreaInsets()
  const { isWide } = useWebLayout()
  // On a wide window the side menu has the logo and the notifications, so only what is left shows here
  const hasRow = !isWide || !!onBack || !!title

  if (isWide && !hasRow && !onSearch) return <View style={$wideGap} />

  if (isWide && onBack && !title && !onSearch) {
    return (
      <View style={$wideBackRow}>
        <Pressable
          style={(state: any) => [$wideBack, state.hovered && $wideBackHovered]}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <FontAwesome name="chevron-left" size={13} color={colors.design.heading} />
          <Text text="Back" style={$wideBackText} />
        </Pressable>
      </View>
    )
  }

  return (
    <View style={[$topBar, { paddingTop: insets.top + 12 }, isWide && $topBarWide]}>
      {hasRow && (
        <View style={$row}>
          {!!onBack && (
            <Pressable
              style={[$iconButton, $backButton]}
              onPress={onBack}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <FontAwesome name="chevron-left" size={15} color={colors.white} />
            </Pressable>
          )}
          {title ?? (!isWide && <Image style={$logo} source={designLogo} resizeMode="contain" />)}
          {!isWide && !onBack && !title && <NotificationsButton />}
        </View>
      )}

      {!!onSearch && (
        <View style={[$searchBar, !hasRow && $searchBarAlone]}>
          <FontAwesome name="search" size={15} color={colors.theme} style={$searchIcon} />
          <TextInput
            style={$searchInput}
            value={search}
            onChangeText={onSearch}
            placeholder={searchPlaceholder ?? "Search Something here"}
            placeholderTextColor={colors.design.inputText}
          />
        </View>
      )}
    </View>
  )
})

/** A heart like Instagram that opens the notifications: filled, with how many, when some are new */
function NotificationsButton() {
  const navigation = useNavigation<any>()
  const [unread, setUnread] = useState(0)

  useFocusEffect(
    useCallback(() => {
      let stopped = false
      const ask = async () => {
        const result = await notificationsApi.unread()
        if (!stopped && result.ok) setUnread(result.data.unread)
      }
      ask()
      const timer = setInterval(ask, NOTIFICATIONS_REFRESH_MS)
      return () => {
        stopped = true
        clearInterval(timer)
      }
    }, []),
  )

  return (
    <Pressable
      style={$notifications}
      onPress={() => navigation.navigate("Notifications")}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
    >
      <Ionicons name={unread > 0 ? "heart" : "heart-outline"} size={21} color={colors.white} />
      {unread > 0 && (
        <View style={$notificationsBadge}>
          <Text text={unread > 9 ? "9+" : String(unread)} style={$notificationsCount} />
        </View>
      )}
    </Pressable>
  )
}

const $topBar: ViewStyle = {
  backgroundColor: colors.theme,
  paddingBottom: 16,
  paddingHorizontal: 16,
  borderBottomLeftRadius: 22,
  borderBottomRightRadius: 22,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.25,
  shadowRadius: 6,
  elevation: 6,
  zIndex: 1,
}

const $topBarWide: ViewStyle = {
  marginHorizontal: 16,
  marginTop: 16,
  borderRadius: 18,
  paddingTop: 12,
  paddingBottom: 12,
  shadowOpacity: 0.12,
}

const $wideBackRow: ViewStyle = {
  paddingHorizontal: 12,
  paddingTop: 14,
  alignItems: "flex-start",
}

const $wideBack: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  height: 36,
  paddingHorizontal: 12,
  borderRadius: 18,
}

const $wideBackHovered: ViewStyle = {
  backgroundColor: "#F2F2F4",
}

const $wideBackText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
}

const $wideGap: ViewStyle = {
  height: 28,
}

const $searchBarAlone: ViewStyle = {
  marginTop: 0,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $logo: ImageStyle = {
  width: 118,
  height: 38,
}

const $iconButton: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: "rgba(255, 255, 255, 0.16)",
  alignItems: "center",
  justifyContent: "center",
  marginRight: 10,
}

const $notifications: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: "rgba(255, 255, 255, 0.16)",
  alignItems: "center",
  justifyContent: "center",
  marginLeft: "auto",
}

const $notificationsBadge: ViewStyle = {
  position: "absolute",
  top: -3,
  right: -3,
  minWidth: 18,
  height: 18,
  borderRadius: 9,
  paddingHorizontal: 4,
  backgroundColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $notificationsCount: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 10,
  lineHeight: 14,
  color: colors.theme,
}

const $backButton: ViewStyle = {
  marginRight: 12,
}

const $searchBar: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 24,
  height: 46,
  marginTop: 16,
  paddingHorizontal: 16,
}

const $searchIcon: TextStyle = {
  marginRight: 10,
}

const $searchInput: TextStyle = {
  flex: 1,
  height: 44,
  paddingVertical: 0,
  color: "#060606",
  fontFamily: typography.primary.normal,
  fontSize: 15,
}
