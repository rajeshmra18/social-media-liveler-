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
import { useSafeAreaInsets } from "react-native-safe-area-context"
import moment from "moment"
import { ClipsTabStackScreenProps } from "../../navigators"
import { EmptyNotice, LikesMeter, Post, SectionTitle, Text, TopBar, timeUntil, useLikesClock, utcClock } from "../../components"
import { useStores } from "../../models"
import { colors, typography } from "../../theme"
import { useContentWidth, useWideModalPage } from "../../utils/webLayout"
import { LikedPost, mediaUrl, postsApi } from "../../api/api"

interface LikeHistoryScreenProps extends ClipsTabStackScreenProps<"LikeHistory"> {}

const COLUMNS = 3
const GAP = 3
const PAGE_PADDING = 16

/**
 * Your likes: how many of today's ten are left and when they come back, then a grid of the posts
 * you liked, the latest first. Tapping a picture opens the post, where it can be unliked.
 */
export const LikeHistoryScreen: FC<LikeHistoryScreenProps> = observer(function LikeHistoryScreen({ navigation }) {
  const {
    post: { likesLeft, loadLikesLeft },
  } = useStores()
  const now = useLikesClock()
  const insets = useSafeAreaInsets()
  const width = useContentWidth()
  const modalPage = useWideModalPage()
  const tile = (width - PAGE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS

  const [items, setItems] = useState<LikedPost[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState("")
  const [opened, setOpened] = useState<LikedPost | null>(null)

  const load = useCallback(async (cursor?: string) => {
    setIsLoading(true)
    setError("")
    const result = await postsApi.liked(cursor)
    setIsLoading(false)
    setHasLoaded(true)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setItems((current) => (cursor ? [...current, ...result.data.results] : result.data.results))
    setNextCursor(result.data.next_cursor)
  }, [])

  useEffect(() => {
    loadLikesLeft()
    load()
  }, [])

  const closePost = () => {
    setOpened(null)
    // A post unliked while it was open leaves the list
    load()
    loadLikesLeft()
  }

  const left = likesLeft?.likes_left_today ?? 0
  const total = likesLeft?.daily_limit ?? 10

  const header = (
    <View>
      <SectionTitle title="Your likes" />
      {likesLeft && (
        <View style={$card}>
          <View style={$cardTop}>
            <View>
              <Text style={$big}>
                <Text text={String(left)} style={$bigNumber} />
                {` / ${total}`}
              </Text>
              <Text text="likes left today" style={$cardLabel} />
            </View>
            <View style={$resetPill}>
              <Ionicons name="time-outline" size={14} color={colors.theme} />
              <Text text={`Resets ${utcClock(likesLeft.resets_at)} (${timeUntil(likesLeft.resets_at, now)})`} style={$resetText} />
            </View>
          </View>
          <LikesMeter left={left} total={total} />
          <Text
            text={`Everyone gets ${total} likes per day. They come back at midnight UTC. Taking a like back does not return it.`}
            style={$cardNote}
          />
        </View>
      )}
      <Text text="Posts you liked" style={$gridTitle} />
    </View>
  )

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.post.id)}
        numColumns={COLUMNS}
        columnWrapperStyle={$row}
        contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
        ListHeaderComponent={header}
        onEndReachedThreshold={0.5}
        onEndReached={() => nextCursor && !isLoading && load(nextCursor)}
        renderItem={({ item }) => {
          const picture = item.post.thumbnail ?? item.post.poster ?? (item.post.media_type === "image" ? item.post.media : null)
          return (
            <Pressable
              onPress={() => setOpened(item)}
              accessibilityLabel={`Post by ${item.post.author.name}, liked ${moment(item.liked_at).fromNow()}`}
              style={({ pressed }) => [$tile, { width: tile, height: tile }, pressed && { opacity: 0.85 }]}
            >
              {picture ? (
                <Image source={{ uri: mediaUrl(picture) }} style={$fill} contentFit="cover" cachePolicy="memory-disk" />
              ) : (
                // Old videos saved before cover pictures existed
                <View style={[$fill, $noPicture]}>
                  <Ionicons name="videocam-outline" size={26} color="rgba(255, 255, 255, 0.6)" />
                </View>
              )}
              {item.post.media_type === "video" && (
                <Ionicons name="play" size={16} color={colors.white} style={$videoMark} />
              )}
              <View style={$likedAt}>
                <Ionicons name="heart" size={10} color={colors.white} />
                <Text text={moment(item.liked_at).fromNow(true)} style={$likedAtText} numberOfLines={1} />
              </View>
            </Pressable>
          )
        }}
        ListEmptyComponent={
          !hasLoaded || isLoading ? (
            <ActivityIndicator color={colors.theme} style={$spinner} />
          ) : error ? (
            <EmptyNotice icon="exclamation-circle" text={error} />
          ) : (
            <EmptyNotice icon="heart-o" text="Posts you like will show here." />
          )
        }
        ListFooterComponent={isLoading && !!items.length ? <ActivityIndicator color={colors.theme} style={$spinner} /> : undefined}
      />

      <Modal visible={!!opened} animationType="slide" onRequestClose={closePost}>
        <View style={[$screen, { paddingTop: insets.top }, modalPage]}>
          <View style={$modalHeader}>
            <Pressable onPress={closePost} hitSlop={12} accessibilityLabel="Back to your likes" style={$modalBack}>
              <Ionicons name="chevron-back" size={24} color={colors.design.heading} />
            </Pressable>
            <Text text="Post" style={$modalTitle} />
            <View style={$modalBack} />
          </View>
          <ScrollView contentContainerStyle={[$modalBody, { paddingBottom: insets.bottom + 24 }]}>
            {opened && <Post data={opened.post} navigation={navigation} isActive />}
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
})

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $list: ViewStyle = {
  paddingHorizontal: PAGE_PADDING,
  paddingTop: 18,
}

const $row: ViewStyle = {
  gap: GAP,
  marginBottom: GAP,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 22,
  padding: 18,
  marginBottom: 22,
  shadowColor: colors.theme,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.1,
  shadowRadius: 14,
  elevation: 3,
}

const $cardTop: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  alignItems: "flex-start",
  justifyContent: "space-between",
  marginBottom: 14,
}

const $big: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 20,
  lineHeight: 34,
  color: colors.design.cardLabel,
}

const $bigNumber: TextStyle = {
  fontSize: 32,
  color: colors.theme,
}

const $cardLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
}

const $resetPill: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.design.cardPink,
  borderRadius: 14,
  paddingVertical: 6,
  paddingHorizontal: 10,
}

const $resetText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 12,
  lineHeight: 16,
  color: colors.theme,
  marginLeft: 5,
}

const $cardNote: TextStyle = {
  fontSize: 12,
  lineHeight: 18,
  color: colors.design.cardLabel,
  marginTop: 12,
}

const $gridTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
  marginBottom: 10,
}

const $tile: ViewStyle = {
  borderRadius: 10,
  overflow: "hidden",
  backgroundColor: "#111111",
}

const $fill = { width: "100%", height: "100%" } as const

const $noPicture: ViewStyle = {
  backgroundColor: "#2A2A2A",
  alignItems: "center",
  justifyContent: "center",
}

const $videoMark = {
  position: "absolute",
  top: 7,
  right: 7,
  textShadowColor: "rgba(0, 0, 0, 0.5)",
  textShadowRadius: 3,
} as const

const $likedAt: ViewStyle = {
  position: "absolute",
  left: 6,
  bottom: 6,
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  borderRadius: 10,
  paddingVertical: 2,
  paddingHorizontal: 6,
  maxWidth: "90%",
}

const $likedAtText: TextStyle = {
  color: colors.white,
  fontSize: 10,
  lineHeight: 14,
  marginLeft: 4,
}

const $spinner: ViewStyle = { marginVertical: 30 }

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
