import React, { FC, useCallback, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { Image } from "expo-image"
import Ionicons from "@expo/vector-icons/Ionicons"
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { HomeTabStackScreenProps } from "../../navigators"
import { EmptyNotice, FollowButton, Post, Text, TopBar } from "../../components"
import { compactCount } from "../../components/Post/compactCount"
import { colors, typography } from "../../theme"
import { useContentWidth, useWideModalPage } from "../../utils/webLayout"
import { ApiPost, ApiPublicProfile, chatApi, mediaUrl, postsApi, profileApi } from "../../api/api"
import { designProfile } from "../../../assets/design"

interface AccountProfileScreenProps extends HomeTabStackScreenProps<"AccountProfile"> {}

type Tab = "posts" | "clips"

/** One tab's list of posts, loaded a page at a time */
interface Feed {
  items: ApiPost[]
  cursor: string | null
  isLoading: boolean
  hasLoaded: boolean
  error: string
}

const emptyFeed = (): Feed => ({ items: [], cursor: null, isLoading: false, hasLoaded: false, error: "" })

const COLUMNS = 3
const GAP = 4
const PAGE_PADDING = 12
/** How far the list slides up under the top bar's rounded corners, so the banner fills them */
const UNDER_BAR = 24
const BANNER_HEIGHT = 150
/** How far the white sheet with the profile rises over the banner */
const SHEET_RISE = 30
const AVATAR = 108

/**
 * Someone's profile, like Instagram: a red banner, then a white sheet with their photo, name, bio and
 * their posts, followers and following counts (tap the last two for the lists), Follow and Message buttons,
 * then two tabs: Posts (photos and videos, square tiles) and Clips (videos only, tall tiles with their views).
 * Tapping a tile opens the post. A private account you do not follow shows a lock instead, and an
 * account you blocked shows only Unblock.
 */
export const AccountProfileScreen: FC<AccountProfileScreenProps> = observer(function AccountProfileScreen({
  navigation,
  route,
}) {
  const { id, name } = route.params
  const insets = useSafeAreaInsets()
  const width = useContentWidth()
  const modalPage = useWideModalPage()
  const tileWidth = (width - PAGE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS

  const [profile, setProfile] = useState<ApiPublicProfile | null>(null)
  const [profileError, setProfileError] = useState("")
  const [tab, setTab] = useState<Tab>("posts")
  const [feeds, setFeeds] = useState<Record<Tab, Feed>>({ posts: emptyFeed(), clips: emptyFeed() })
  const [opened, setOpened] = useState<ApiPost | null>(null)
  const [isOpeningChat, setIsOpeningChat] = useState(false)
  const [chatError, setChatError] = useState("")

  const changeFeed = (which: Tab, changes: Partial<Feed>) =>
    setFeeds((current) => ({ ...current, [which]: { ...current[which], ...changes } }))

  const load = useCallback(
    async (which: Tab, cursor?: string) => {
      changeFeed(which, { isLoading: true, error: "" })
      const result = await postsApi.feed(cursor, id, which === "clips" ? "video" : undefined)
      if (!result.ok) {
        changeFeed(which, { isLoading: false, hasLoaded: true, error: result.error.message })
        return
      }
      setFeeds((current) => ({
        ...current,
        [which]: {
          items: cursor ? [...current[which].items, ...result.data.results] : result.data.results,
          cursor: result.data.next_cursor,
          isLoading: false,
          hasLoaded: true,
          error: "",
        },
      }))
    },
    [id],
  )

  useEffect(() => {
    let outdated = false
    // The screen can be reused for another account, and nothing of the last one may stay if this one fails
    setProfile(null)
    setProfileError("")
    setChatError("")
    setFeeds({ posts: emptyFeed(), clips: emptyFeed() })
    setTab("posts")
    profileApi.getPublic(id).then((result) => {
      if (outdated) return
      if (result.ok) setProfile(result.data)
      else setProfileError(result.error.message)
    })
    load("posts")
    return () => {
      outdated = true
    }
  }, [id])

  // The Clips tab loads the first time it is opened
  const openTab = (which: Tab) => {
    setTab(which)
    if (!feeds[which].hasLoaded && !feeds[which].isLoading) load(which)
  }

  // Following a public account (or being let in) shows the posts; unfollowing a private one hides them
  const onFollowChange = (_status: unknown, updated?: ApiPublicProfile) => {
    setChatError("")
    if (!updated) return
    const couldSee = profile?.can_see_posts
    setProfile(updated)
    if (updated.can_see_posts && !couldSee) {
      setFeeds({ posts: emptyFeed(), clips: emptyFeed() })
      load(tab)
    }
    if (!updated.can_see_posts) setFeeds({ posts: emptyFeed(), clips: emptyFeed() })
  }

  // The server decides who can be messaged, and answers with the reason when this person cannot be
  const openChat = async () => {
    if (!profile || isOpeningChat) return
    setChatError("")
    setIsOpeningChat(true)
    const result = await chatApi.start(profile.id)
    setIsOpeningChat(false)
    if (result.ok) {
      navigation.push("ChatDetail", { id: result.data.id, name: profile.name, photo: profile.profile_photo })
    } else {
      setChatError(result.error.message)
    }
  }

  // Blocking happens in a chat, so the same chat is what gets unblocked
  const unblock = async () => {
    if (!profile || isOpeningChat) return
    setChatError("")
    setIsOpeningChat(true)
    const chat = await chatApi.start(profile.id)
    const result = chat.ok ? await chatApi.unblock(chat.data.id) : chat
    if (!result.ok) {
      setIsOpeningChat(false)
      setChatError(result.error.message)
      return
    }
    const updated = await profileApi.getPublic(id)
    setIsOpeningChat(false)
    if (updated.ok) onFollowChange(null, updated.data)
  }

  const isLocked = !!profile && !profile.can_see_posts
  const openList = (which: "followers" | "following") => {
    if (!profile || isLocked) return
    navigation.push("FollowList", { id, which, name: profile.name })
  }

  const feed = feeds[tab]
  const counts = profile?.counts

  const header = (
    <View>
      {/* The banner runs on from the red top bar, with soft light circles for depth */}
      <Svg width="100%" height={BANNER_HEIGHT}>
        <Defs>
          <LinearGradient id="profileBanner" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.theme} />
            <Stop offset="0.55" stopColor="#C8102E" />
            <Stop offset="1" stopColor="#F25A6E" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height={BANNER_HEIGHT} fill="url(#profileBanner)" />
        <Circle cx="90%" cy="40" r="78" fill="#FFFFFF" fillOpacity={0.08} />
        <Circle cx="6%" cy={BANNER_HEIGHT - 20} r="60" fill="#FFFFFF" fillOpacity={0.07} />
        <Circle cx="70%" cy={BANNER_HEIGHT - 34} r="22" fill="#FFFFFF" fillOpacity={0.09} />
        <Circle cx="24%" cy="52" r="10" fill="#FFFFFF" fillOpacity={0.12} />
      </Svg>

      {/* A white sheet rises over the banner, with the photo sitting on its edge */}
      <View style={$sheet}>
        <View style={$avatarRing}>
          <Image
            source={profile?.profile_photo ? { uri: mediaUrl(profile.profile_photo) } : designProfile}
            style={$avatar}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
          {profile?.is_private && (
            <View style={$lockBadge}>
              <Ionicons name="lock-closed" size={12} color={colors.white} />
            </View>
          )}
        </View>

        <Text text={profile?.name ?? name ?? ""} style={$name} numberOfLines={1} />

        {(!!profile?.follows_you || !!profile?.is_private) && (
          <View style={$chips}>
            {!!profile?.follows_you && (
              <View style={$chip}>
                <Ionicons name="person-add" size={11} color={colors.theme} />
                <Text text="Follows you" style={$chipText} />
              </View>
            )}
            {!!profile?.is_private && (
              <View style={[$chip, $chipGrey]}>
                <Ionicons name="lock-closed" size={11} color={colors.design.cardLabel} />
                <Text text="Private" style={[$chipText, { color: colors.design.cardLabel }]} />
              </View>
            )}
          </View>
        )}
        {!!profile?.bio && <Text text={profile.bio} style={$bio} />}
        {!!profileError && <Text text={profileError} style={$error} />}

        <View style={$stats}>
          <Stat value={counts?.posts} label={counts?.posts === 1 ? "Post" : "Posts"} />
          <View style={$statDivider} />
          <Stat value={counts?.followers} label="Followers" onPress={() => openList("followers")} />
          <View style={$statDivider} />
          <Stat value={counts?.following} label="Following" onPress={() => openList("following")} />
        </View>

        {!!profile && !profile.is_me && (
          <View style={$actions}>
            {profile.blocked_by_me ? (
              <Pressable
                onPress={unblock}
                disabled={isOpeningChat}
                accessibilityRole="button"
                accessibilityLabel={`Unblock ${profile.name}`}
                style={({ pressed }) => [$messageButton, $unblockButton, pressed && { opacity: 0.8 }]}
              >
                {isOpeningChat ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text text="Unblock" style={$unblockText} />
                )}
              </Pressable>
            ) : (
              <View style={$actionsRow}>
                <View style={$action}>
                  <FollowButton
                    userId={profile.id}
                    name={profile.name}
                    isPrivate={profile.is_private}
                    status={profile.follow_status}
                    followsYou={profile.follows_you}
                    onChange={onFollowChange}
                  />
                </View>
                <Pressable
                  onPress={openChat}
                  disabled={isOpeningChat}
                  accessibilityRole="button"
                  accessibilityLabel={`Message ${profile.name}`}
                  style={({ pressed }) => [$action, $messageButton, pressed && { opacity: 0.8 }]}
                >
                  {isOpeningChat ? (
                    <ActivityIndicator size="small" color={colors.design.heading} />
                  ) : (
                    <>
                      <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.design.heading} />
                      <Text text="Message" style={$messageText} />
                    </>
                  )}
                </Pressable>
              </View>
            )}
            {!!chatError && <Text text={chatError} style={$error} />}
          </View>
        )}
      </View>

      <View style={$tabs}>
        <TabButton icon="grid" label="Posts" active={tab === "posts"} onPress={() => openTab("posts")} />
        <TabButton icon="film" label="Clips" active={tab === "clips"} onPress={() => openTab("clips")} />
      </View>
    </View>
  )

  const renderTile = ({ item }: { item: ApiPost }) => {
    const picture = item.thumbnail ?? item.poster ?? (item.media_type === "image" ? item.media : null)
    const isClip = tab === "clips"
    return (
      <Pressable
        onPress={() => setOpened(item)}
        accessibilityLabel={item.caption || (item.media_type === "video" ? "Open video" : "Open photo")}
        style={({ pressed }) => [
          isClip ? $clipTile : $tile,
          { width: tileWidth, height: isClip ? (tileWidth * 16) / 9 : tileWidth },
          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        ]}
      >
        {picture ? (
          <Image source={{ uri: mediaUrl(picture) }} style={$fill} contentFit="cover" cachePolicy="memory-disk" transition={120} />
        ) : (
          <View style={[$fill, $noPicture]}>
            <View style={$playCircle}>
              <Ionicons name="play" size={16} color={colors.white} style={{ marginLeft: 2 }} />
            </View>
          </View>
        )}
        {isClip ? (
          // Views at the bottom of each clip, like Instagram Reels
          <View style={$clipFooter}>
            <Ionicons name="play" size={12} color={colors.white} />
            <Text text={compactCount(item.view_count)} style={$clipViews} />
          </View>
        ) : (
          item.media_type === "video" && (
            <View style={$videoBadge}>
              <Ionicons name="play" size={11} color={colors.white} style={{ marginLeft: 1 }} />
            </View>
          )
        )}
      </Pressable>
    )
  }

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={isLocked ? [] : feed.items}
        keyExtractor={(item) => `${tab}-${item.id}`}
        numColumns={COLUMNS}
        style={$list}
        columnWrapperStyle={$row}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        ListHeaderComponent={header}
        showsVerticalScrollIndicator={false}
        onEndReachedThreshold={0.5}
        onEndReached={() => feed.cursor && !feed.isLoading && load(tab, feed.cursor)}
        renderItem={renderTile}
        ListEmptyComponent={
          profileError ? undefined : profile?.blocked_by_me ? (
            <EmptyState
              icon="ban-outline"
              title="You blocked this account"
              text="Unblock it to see their photos and videos."
            />
          ) : isLocked ? (
            <EmptyState
              icon="lock-closed-outline"
              title="This account is private"
              text={
                profile?.follow_status === "requested"
                  ? "Your request is waiting. You'll see their photos and videos once they accept."
                  : "Follow this account to see their photos and videos."
              }
            />
          ) : !feed.hasLoaded || feed.isLoading ? (
            <ActivityIndicator color={colors.theme} style={$spinner} />
          ) : feed.error ? (
            <EmptyNotice icon="exclamation-circle" text={feed.error} />
          ) : tab === "clips" ? (
            <EmptyState icon="film-outline" title="No clips yet" text="Videos they share will show here." />
          ) : (
            <EmptyState icon="camera-outline" title="No posts yet" text="Photos and videos they share will show here." />
          )
        }
        ListFooterComponent={
          feed.isLoading && !!feed.items.length ? <ActivityIndicator color={colors.theme} style={$spinner} /> : undefined
        }
      />

      <Modal visible={!!opened} animationType="slide" onRequestClose={() => setOpened(null)}>
        <View style={[$screen, { paddingTop: insets.top }, modalPage]}>
          <View style={$modalHeader}>
            <Pressable onPress={() => setOpened(null)} hitSlop={12} accessibilityLabel="Back to the profile" style={$modalBack}>
              <Ionicons name="chevron-back" size={24} color={colors.design.heading} />
            </Pressable>
            <Text text={tab === "clips" ? "Clip" : "Post"} style={$modalTitle} />
            <View style={$modalBack} />
          </View>
          <ScrollView contentContainerStyle={[$modalBody, { paddingBottom: insets.bottom + 24 }]}>
            {opened && <Post data={opened} navigation={navigation} isActive />}
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
})

/** A number with its label under it in the stats card; tappable when it opens a list */
function Stat({ value, label, onPress }: { value?: number; label: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={`${value ?? 0} ${label}`}
      style={({ pressed }) => [$stat, pressed && { opacity: 0.6 }]}
    >
      <Text text={value === undefined ? "–" : compactCount(value)} style={$statValue} />
      <Text text={label} style={$statLabel} />
    </Pressable>
  )
}

/** One side of the Posts / Clips switch */
function TabButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: "grid" | "film"
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={$tabButton}
    >
      <View style={$tabInner}>
        <Ionicons
          name={active ? icon : (`${icon}-outline` as "grid-outline" | "film-outline")}
          size={18}
          color={active ? colors.theme : "#A3A3A8"}
        />
        <Text text={label} style={[$tabLabel, active && $tabLabelActive]} />
      </View>
      <View style={[$tabLine, active && $tabLineActive]} />
    </Pressable>
  )
}

/** A round icon with a title and a line of text, for an empty or locked tab */
function EmptyState({
  icon,
  title,
  text,
}: {
  icon: "lock-closed-outline" | "film-outline" | "camera-outline" | "ban-outline"
  title: string
  text: string
}) {
  return (
    <View style={$empty}>
      <View style={$emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.theme} />
      </View>
      <Text text={title} style={$emptyTitle} />
      <Text text={text} style={$emptyText} />
    </View>
  )
}

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $list: ViewStyle = {
  marginTop: -UNDER_BAR,
}

const $sheet: ViewStyle = {
  alignItems: "center",
  backgroundColor: colors.white,
  borderTopLeftRadius: 32,
  borderTopRightRadius: 32,
  marginTop: -SHEET_RISE,
  paddingHorizontal: 20,
}

const $avatarRing: ViewStyle = {
  width: AVATAR,
  height: AVATAR,
  borderRadius: AVATAR / 2,
  padding: 4,
  marginTop: -AVATAR / 2,
  backgroundColor: colors.white,
  shadowColor: colors.theme,
  shadowOpacity: 0.28,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
}

const $avatar = {
  width: "100%",
  height: "100%",
  borderRadius: AVATAR / 2,
} as const

const $lockBadge: ViewStyle = {
  position: "absolute",
  right: 4,
  bottom: 4,
  width: 26,
  height: 26,
  borderRadius: 13,
  backgroundColor: colors.theme,
  borderWidth: 2,
  borderColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $name: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 23,
  lineHeight: 30,
  color: "#222226",
  marginTop: 12,
  textAlign: "center",
}

const $chips: ViewStyle = {
  flexDirection: "row",
  justifyContent: "center",
  gap: 6,
  marginTop: 6,
}

const $chip: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.design.cardPink,
  borderRadius: 11,
  paddingHorizontal: 9,
  paddingVertical: 3,
}

const $chipGrey: ViewStyle = { backgroundColor: "#F1F1F4" }

const $chipText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 11,
  lineHeight: 15,
  color: colors.theme,
  marginLeft: 4,
}

const $bio: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: "#6B6B70",
  textAlign: "center",
  marginTop: 8,
  paddingHorizontal: 8,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
  marginTop: 6,
  textAlign: "center",
}

const $stats: ViewStyle = {
  alignSelf: "stretch",
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "#FBF4F5",
  borderRadius: 20,
  borderWidth: 1,
  borderColor: "#F4E4E6",
  marginTop: 18,
  paddingVertical: 14,
}

const $stat: ViewStyle = {
  flex: 1,
  alignItems: "center",
}

const $statDivider: ViewStyle = {
  width: 1,
  height: 32,
  backgroundColor: "#EBD9DB",
}

const $statValue: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 20,
  lineHeight: 26,
  color: "#222226",
}

const $statLabel: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
  marginTop: 2,
}

const $actions: ViewStyle = {
  alignSelf: "stretch",
  marginTop: 14,
}

const $actionsRow: ViewStyle = {
  flexDirection: "row",
  gap: 8,
}

const $action: ViewStyle = {
  flex: 1,
}

const $messageButton: ViewStyle = {
  height: 38,
  borderRadius: 10,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  backgroundColor: "#EFEFF2",
}

const $unblockButton: ViewStyle = {
  alignSelf: "stretch",
  backgroundColor: colors.theme,
}

const $unblockText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.white,
}

const $messageText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
}

const $tabs: ViewStyle = {
  flexDirection: "row",
  backgroundColor: colors.white,
  borderBottomWidth: 1,
  borderBottomColor: "#EFEFF2",
  marginTop: 18,
  marginBottom: 12,
}

const $tabButton: ViewStyle = {
  flex: 1,
  alignItems: "center",
}

const $tabInner: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  height: 46,
}

const $tabLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 19,
  color: "#A3A3A8",
  marginLeft: 7,
}

const $tabLabelActive: TextStyle = {
  fontFamily: typography.primary.semiBold,
  color: colors.theme,
}

const $tabLine: ViewStyle = {
  width: 56,
  height: 3,
  borderRadius: 2,
  marginBottom: -1,
  backgroundColor: "transparent",
}

const $tabLineActive: ViewStyle = { backgroundColor: colors.theme }

const $row: ViewStyle = {
  gap: GAP,
  marginBottom: GAP,
  paddingHorizontal: PAGE_PADDING,
}

const $tile: ViewStyle = {
  borderRadius: 10,
  overflow: "hidden",
  backgroundColor: "#1A1A1A",
}

const $clipTile: ViewStyle = {
  borderRadius: 14,
  overflow: "hidden",
  backgroundColor: "#1A1A1A",
}

const $fill = { width: "100%", height: "100%" } as const

const $noPicture: ViewStyle = {
  backgroundColor: "#2B2B31",
  alignItems: "center",
  justifyContent: "center",
}

const $playCircle: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: "rgba(255, 255, 255, 0.18)",
  alignItems: "center",
  justifyContent: "center",
}

const $videoBadge: ViewStyle = {
  position: "absolute",
  top: 6,
  right: 6,
  width: 22,
  height: 22,
  borderRadius: 11,
  backgroundColor: "rgba(0, 0, 0, 0.45)",
  alignItems: "center",
  justifyContent: "center",
}

const $clipFooter: ViewStyle = {
  position: "absolute",
  left: 0,
  right: 0,
  bottom: 0,
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 8,
  paddingTop: 16,
  paddingBottom: 7,
  backgroundColor: "rgba(0, 0, 0, 0.32)",
}

const $clipViews: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 12,
  lineHeight: 16,
  color: colors.white,
  marginLeft: 4,
}

const $spinner: ViewStyle = { marginVertical: 30 }

const $empty: ViewStyle = {
  alignItems: "center",
  paddingVertical: 36,
  paddingHorizontal: 40,
}

const $emptyIcon: ViewStyle = {
  width: 68,
  height: 68,
  borderRadius: 34,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 14,
}

const $emptyTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 23,
  color: colors.design.heading,
}

const $emptyText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  textAlign: "center",
  marginTop: 6,
}

const $modalHeader: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 12,
  paddingVertical: 10,
  borderBottomWidth: 1,
  borderBottomColor: "#F0F0F0",
  backgroundColor: colors.white,
}

const $modalBack: ViewStyle = {
  width: 36,
  alignItems: "center",
}

const $modalTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 24,
  color: colors.design.heading,
}

const $modalBody: ViewStyle = {
  padding: 16,
}
