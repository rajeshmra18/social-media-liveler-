import React, { useState } from "react"
import { ActivityIndicator, ImageStyle, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { observer } from "mobx-react-lite"
import { colors, typography } from "../../theme"
import { useStores } from "../../models"
import { Text } from "../Text"
import { designProfile } from "../../../assets/design"
import { mediaUrl } from "../../api/api"

/**
 * Pieces of the Account (profile) screens, in the same card style as the Home screen.
 */

const $shadow: ViewStyle = {
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
}

// ---------------------------------------------------------------------------

export interface ProfileHeroProps {
  /** Shows a small pencil on the photo when given */
  onEditPhoto?: () => void
}

/** Red banner with the profile photo on its edge, then name, email and bio */
export const ProfileHero = observer(function ProfileHero(props: ProfileHeroProps) {
  const { onEditPhoto } = props
  const {
    userProfile: { user, profile },
  } = useStores()

  const fullName = [user?.name, profile?.last_name].filter(Boolean).join(" ")

  return (
    <View style={[$hero, $shadow]}>
      <View style={$banner} />
      <View style={$avatarWrap}>
        <Image
          style={$avatar}
          source={profile?.profile_picture ? { uri: profile.profile_picture } : designProfile}
        />
        {!!onEditPhoto && (
          <Pressable style={$editBadge} onPress={onEditPhoto} hitSlop={8}>
            <FontAwesome name="pencil" size={13} color={colors.white} />
          </Pressable>
        )}
      </View>
      <Text text={fullName || "Your name"} style={$name} numberOfLines={1} />
      {!!user?.email && <Text text={user.email} style={$email} numberOfLines={1} />}
      {!!profile?.about && <Text text={profile.about} style={$bio} />}
    </View>
  )
})

// ---------------------------------------------------------------------------

export interface MenuItem {
  icon: React.ComponentProps<typeof FontAwesome>["name"]
  label: string
  onPress: () => void
  /** Red text, for actions like Log Out */
  danger?: boolean
}

/** One white card with a row for each item: round icon, label, arrow */
export function MenuCard(props: { items: MenuItem[] }) {
  const { items } = props
  return (
    <View style={[$menu, $shadow]}>
      {items.map((item, index) => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          style={({ pressed }) => [
            $menuRow,
            index > 0 && $menuRowBorder,
            pressed && { backgroundColor: colors.design.navHover },
          ]}
        >
          <View style={$menuIcon}>
            <FontAwesome name={item.icon} size={16} color={colors.theme} />
          </View>
          <Text text={item.label} style={[$menuLabel, item.danger && { color: colors.theme }]} />
          <FontAwesome name="angle-right" size={20} color={colors.design.actionText} />
        </Pressable>
      ))}
    </View>
  )
}

// ---------------------------------------------------------------------------

const AVATAR = 96

const $hero: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  alignItems: "center",
  overflow: "hidden",
  paddingBottom: 22,
  marginBottom: 16,
}

const $banner: ViewStyle = {
  alignSelf: "stretch",
  height: 84,
  backgroundColor: colors.theme,
}

const $avatarWrap: ViewStyle = {
  marginTop: -AVATAR / 2,
}

const $avatar: ImageStyle = {
  width: AVATAR,
  height: AVATAR,
  borderRadius: AVATAR / 2,
  borderWidth: 4,
  borderColor: colors.white,
  backgroundColor: colors.white,
}

const $editBadge: ViewStyle = {
  position: "absolute",
  right: 0,
  bottom: 2,
  width: 30,
  height: 30,
  borderRadius: 15,
  backgroundColor: colors.theme,
  borderWidth: 2,
  borderColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $name: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 22,
  lineHeight: 30,
  color: colors.design.heading,
  marginTop: 10,
  paddingHorizontal: 20,
}

const $email: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  paddingHorizontal: 20,
}

const $bio: TextStyle = {
  fontSize: 14,
  lineHeight: 21,
  color: colors.design.heading,
  textAlign: "center",
  marginTop: 12,
  paddingHorizontal: 24,
}

const $menu: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  overflow: "hidden",
}

const $menuRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 14,
  paddingHorizontal: 16,
}

const $menuRowBorder: ViewStyle = {
  borderTopWidth: 1,
  borderTopColor: "#F3F3F3",
}

const $menuIcon: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 14,
}

const $menuLabel: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}

// ---------------------------------------------------------------------------

/** How many more posts each press of Show more adds; three rows of the grid */
const GRID_STEP = 9

/** Your posts as a grid of small squares, like an Instagram profile. Tapping one opens it. */
export const PostsGrid = observer(function PostsGrid(props: { onOpen: (id: number) => void }) {
  const {
    post: { mine, loadPosts },
  } = useStores()
  const [shown, setShown] = useState(GRID_STEP)

  if (!mine.posts.length) return null

  const showMore = () => {
    const next = shown + GRID_STEP
    setShown(next)
    if (next > mine.posts.length && mine.nextCursor) loadPosts("mine")
  }

  return (
    <>
      <View style={$grid}>
        {mine.posts.slice(0, shown).map((post) => (
          <Pressable key={post.id} onPress={() => props.onOpen(post.id)} style={$cell}>
            {post.thumbnail || post.media_type === "image" ? (
              <Image
                // The small picture when there is one: a grid of full-size photos would be slow
                source={{ uri: mediaUrl(post.thumbnail ?? post.media) }}
                style={$thumb}
                contentFit="cover"
                transition={120}
                cachePolicy="memory-disk"
                recyclingKey={post.thumbnail ?? post.media}
              />
            ) : (
              <View style={[$thumb, $videoThumb]}>
                <FontAwesome name="play" size={22} color={colors.white} />
              </View>
            )}
            {post.media_type === "video" && !!post.thumbnail && (
              <View style={$videoMark} pointerEvents="none">
                <FontAwesome name="play" size={12} color={colors.white} />
              </View>
            )}
          </Pressable>
        ))}
      </View>
      {(shown < mine.posts.length || !!mine.nextCursor) && (
        <Pressable
          onPress={showMore}
          disabled={mine.isLoading}
          accessibilityRole="button"
          style={({ pressed }) => [$more, pressed && { opacity: 0.7 }]}
        >
          {mine.isLoading ? (
            <ActivityIndicator size="small" color={colors.theme} />
          ) : (
            <Text text="Show more" style={$moreText} />
          )}
        </Pressable>
      )}
    </>
  )
})

const $more: ViewStyle = {
  alignSelf: "center",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 140,
  height: 40,
  paddingHorizontal: 22,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: colors.theme,
  marginBottom: 16,
}

const $moreText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.theme,
}

const $grid: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  marginHorizontal: -1.5,
  marginBottom: 16,
}

const $cell: ViewStyle = {
  width: "33.333%",
  aspectRatio: 1,
  padding: 1.5,
}

const $thumb: ImageStyle = {
  width: "100%",
  height: "100%",
  borderRadius: 6,
  backgroundColor: colors.design.cardPink,
}

const $videoMark: ViewStyle = {
  position: "absolute",
  top: 8,
  right: 8,
  width: 22,
  height: 22,
  borderRadius: 11,
  backgroundColor: "rgba(0, 0, 0, 0.5)",
  alignItems: "center",
  justifyContent: "center",
}

const $videoThumb: ViewStyle = {
  backgroundColor: colors.black,
  alignItems: "center",
  justifyContent: "center",
}
