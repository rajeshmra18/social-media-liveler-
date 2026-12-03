import React, { memo, useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  ListViewToken,
  Pressable,
  StyleSheet,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { Image } from "expo-image"
import { useEvent } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Ionicons from "@expo/vector-icons/Ionicons"
import { colors, typography } from "../../theme"
import { isWeb, useStageWidth } from "../../utils/webLayout"
import { Text } from "../Text"
import { useStores } from "../../models"
import { ApiPost, mediaUrl, postsApi } from "../../api/api"
import { sharePost } from "./sharePost"
import { viewsText } from "./compactCount"
import { CommentsSheet } from "./CommentsSheet"
import { Overlay } from "../Overlay"
import { HeartBurst, useDoubleTap } from "./HeartBurst"
import { designProfile } from "../../../assets/design"

export interface PostVideoViewerProps {
  post: ApiPost
  /** The like state and counts as the card shows them, so both always agree */
  liked: boolean
  likeCount: number
  commentCount: number
  /** A short message from the card, for example when today's likes are used up */
  notice: string
  onLike: () => void
  onCommentCount: (count: number) => void
  onClose: () => void
  /** Opens an author's or commenter's profile; without it, their names and photos cannot be tapped */
  onOpenAccount?: (id: number, name: string) => void
}

/** How long a video must be on screen before it counts as seen, as in the feed */
const VIEW_AFTER_MS = 1500
/** After the wheel moves to a video it rests this long, and until the wheel has been still for WHEEL_STILL_MS */
const WHEEL_REST_MS = 500
const WHEEL_STILL_MS = 120

/**
 * Videos full screen, with sound and no timeline, one on each screen. Swipe up for the next video and
 * down to go back, like Instagram Reels; in a browser the wheel moves one video at a time, anywhere in
 * the window. More videos load as you get near the end. Tap a video to pause
 * or play; double tap it to like it (a big heart pops up). Each screen has back, title and a sound
 * button at the top, like, comment and share in a slim column on the right, and the author, place,
 * views, caption and tagged people at the bottom left. Soft dark shades keep the white text readable.
 * The video you opened is first; the ones after it are the newest videos, without that one.
 */
export function PostVideoViewer({
  post,
  liked,
  likeCount,
  commentCount,
  notice,
  onLike,
  onCommentCount,
  onClose,
  onOpenAccount,
}: PostVideoViewerProps) {
  const [items, setItems] = useState<ApiPost[]>([post])
  const [activeIndex, setActiveIndex] = useState(0)
  const [pageHeight, setPageHeight] = useState(0)
  const [muted, setMuted] = useState(false)
  const insets = useSafeAreaInsets()
  const stageWidth = useStageWidth()
  const frame = useRef<any>(null)
  const list = useRef<FlatList<ApiPost>>(null)
  // For the wheel, which has no way to read the latest draw
  const place = useRef({ index: 0, count: 1 }).current
  place.count = items.length
  // Where the next batch of videos starts, and which ones are already in the list
  const more = useRef({ cursor: undefined as string | undefined, done: false, loading: false, seen: new Set([post.id]) }).current

  const loadMore = useCallback(async () => {
    if (more.loading || more.done) return
    more.loading = true
    // A batch can hold only videos already shown; then the next one is asked for straight away
    let added = false
    while (!added && !more.done) {
      const result = await postsApi.feed(more.cursor, undefined, "video")
      if (!result.ok) break
      more.cursor = result.data.next_cursor ?? undefined
      more.done = !result.data.next_cursor
      const fresh = result.data.results.filter((item) => !more.seen.has(item.id))
      fresh.forEach((item) => more.seen.add(item.id))
      if (fresh.length) {
        added = true
        setItems((current) => [...current, ...fresh])
      }
    }
    more.loading = false
  }, [])

  useEffect(() => {
    loadMore()
  }, [])

  // The video that fills the screen is the one that plays. The list tells us when it changes, so nothing
  // runs on every frame of a swipe. The list needs the same function and settings on every draw.
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const index = viewableItems[0]?.index
    if (index !== null && index !== undefined) {
      place.index = index
      setActiveIndex(index)
    }
  }).current
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current

  // One click of a mouse wheel is too small a move: the browser would slide straight back to the same video.
  // So any turn of the wheel goes to the next video, and the long glide of a trackpad counts only once.
  useEffect(() => {
    if (!isWeb || !pageHeight) return
    const element = frame.current as unknown as HTMLElement
    let nextMoveAt = 0
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (!event.deltaY) return
      const now = Date.now()
      if (now < nextMoveAt) {
        nextMoveAt = Math.max(nextMoveAt, now + WHEEL_STILL_MS)
        return
      }
      nextMoveAt = now + WHEEL_REST_MS
      const index = Math.min(place.count - 1, Math.max(0, place.index + Math.sign(event.deltaY)))
      place.index = index
      list.current?.scrollToOffset({ offset: index * pageHeight, animated: true })
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [pageHeight])

  return (
    // Drawn in the app's own window (not a Modal), so the comments opened from here see the keyboard on Android
    <Overlay visible onRequestClose={onClose} animation="fade">
      <View ref={frame} style={$screen}>
      <View
        style={stageWidth ? { flex: 1, width: stageWidth, alignSelf: "center" } : $screen}
        onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
      >
        {pageHeight > 0 && (
          <FlatList
            ref={list}
            data={items}
            extraData={`${activeIndex}-${muted}`}
            keyExtractor={(item) => String(item.id)}
            pagingEnabled
            decelerationRate="fast"
            disableIntervalMomentum
            showsVerticalScrollIndicator={false}
            getItemLayout={(_, index) => ({ length: pageHeight, offset: pageHeight * index, index })}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            onEndReached={loadMore}
            onEndReachedThreshold={1.5}
            initialNumToRender={1}
            windowSize={3}
            renderItem={({ item, index }) => (
              <View style={{ height: pageHeight }}>
                {index === 0 ? (
                  <ReelPage
                    post={item}
                    views={item.view_count}
                    active={activeIndex === 0}
                    preload={false}
                    muted={muted}
                    liked={liked}
                    likeCount={likeCount}
                    commentCount={commentCount}
                    notice={notice}
                    onLike={onLike}
                    onCommentCount={onCommentCount}
                    onOpenAccount={onOpenAccount}
                  />
                ) : (
                  <OtherReel
                    post={item}
                    active={activeIndex === index}
                    preload={activeIndex + 1 === index}
                    muted={muted}
                    onOpenAccount={onOpenAccount}
                  />
                )}
              </View>
            )}
          />
        )}

        {/* Back, title and sound stay where they are while the videos swipe underneath */}
        <Shade edge="top" height={insets.top + 90} />
        <View style={[$topBar, { top: insets.top + 10 }]}>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityLabel="Close video"
            style={({ pressed }) => [$close, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="chevron-back" size={22} color={colors.white} />
          </Pressable>
          <Text text="Clips" style={$topTitle} />
          <Pressable
            onPress={() => setMuted((value) => !value)}
            hitSlop={12}
            accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"}
            style={({ pressed }) => [$close, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name={muted ? "volume-mute" : "volume-high"} size={19} color={colors.white} />
          </Pressable>
        </View>
      </View>
      </View>
    </Overlay>
  )
}

/**
 * A video after the first one: it has no card to share its like and counts with, so it keeps its own,
 * does what the card does for a like (the heart changes at once, then follows the server), and counts
 * a view once it has been on screen for a moment.
 */
const OtherReel = memo(function OtherReel({
  post,
  active,
  preload,
  muted,
  onOpenAccount,
}: {
  post: ApiPost
  active: boolean
  preload: boolean
  muted: boolean
  onOpenAccount?: (id: number, name: string) => void
}) {
  const {
    post: { toggleLike, setCommentCount, setViewCount },
  } = useStores()
  const [liked, setLiked] = useState(post.liked_by_me)
  const [likeCount, setLikeCount] = useState(post.like_count)
  const [commentCount, setCommentCountHere] = useState(post.comment_count)
  const [views, setViews] = useState(post.view_count)
  const [notice, setNotice] = useState("")
  const isLiking = useRef(false)

  const like = async () => {
    if (isLiking.current) return
    isLiking.current = true
    const before = { liked, likeCount }
    setLiked(!liked)
    setLikeCount(Math.max(0, likeCount + (liked ? -1 : 1)))
    const result = await toggleLike({ ...post, liked_by_me: before.liked })
    isLiking.current = false
    if (!result.ok) {
      setLiked(before.liked)
      setLikeCount(before.likeCount)
      setNotice(result.message)
      setTimeout(() => setNotice(""), 3500)
    }
  }

  const onCommentCount = (count: number) => {
    setCommentCountHere(count)
    setCommentCount(post.id, count)
  }

  // The server counts each account once, and never the author
  useEffect(() => {
    if (!active || post.is_mine) return
    const timer = setTimeout(async () => {
      const result = await postsApi.view(post.id)
      if (result.ok) {
        setViews(result.data.view_count)
        setViewCount(post.id, result.data.view_count)
      }
    }, VIEW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [active])

  return (
    <ReelPage
      post={post}
      views={views}
      active={active}
      preload={preload}
      muted={muted}
      liked={liked}
      likeCount={likeCount}
      commentCount={commentCount}
      notice={notice}
      onLike={like}
      onCommentCount={onCommentCount}
      onOpenAccount={onOpenAccount}
    />
  )
})

interface ReelPageProps {
  post: ApiPost
  views: number
  /** True for the video that fills the screen: it plays */
  active: boolean
  /** True for the video just after it: its player is made and held back, so a swipe starts it at once */
  preload: boolean
  muted: boolean
  liked: boolean
  likeCount: number
  commentCount: number
  notice: string
  onLike: () => void
  onCommentCount: (count: number) => void
  onOpenAccount?: (id: number, name: string) => void
}

/** One screen of the viewer: the video (or its cover) with the buttons and text over it */
const ReelPage = memo(function ReelPage({
  post,
  views,
  active,
  preload,
  muted,
  liked,
  likeCount,
  commentCount,
  notice,
  onLike,
  onCommentCount,
  onOpenAccount,
}: ReelPageProps) {
  const insets = useSafeAreaInsets()
  const [captionOpen, setCaptionOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  // The comments open inside this full-screen view, so they show above the video; made when first needed
  const [commentsMade, setCommentsMade] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)

  const share = async () => {
    if ((await sharePost(post)) === "copied") {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  const openComments = () => {
    setCommentsMade(true)
    setCommentsOpen(true)
  }

  return (
    <View style={$screen}>
      {active || preload ? (
        <ReelPlayer post={post} playing={active} muted={muted} liked={liked} onLike={onLike} />
      ) : (
        !!post.poster && (
          <Image
            source={{ uri: mediaUrl(post.poster) }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        )
      )}

      <Shade edge="bottom" height={insets.bottom + 260} />

      <View style={[$side, { bottom: insets.bottom + 24 }]}>
        <SideButton
          icon={liked ? "heart" : "heart-outline"}
          color={liked ? colors.theme : colors.white}
          label={String(likeCount)}
          onPress={onLike}
        />
        <SideButton icon="chatbubble-outline" label={String(commentCount)} onPress={openComments} />
        <SideButton icon="paper-plane-outline" label={copied ? "Copied" : "Share"} onPress={share} />
      </View>

      {!!notice && (
        <View style={[$noticeWrap, { top: insets.top + 64 }]} pointerEvents="none">
          <View style={$noticeBox}>
            <Text text={notice} style={$noticeText} />
          </View>
        </View>
      )}

      {commentsMade && (
        <CommentsSheet
          visible={commentsOpen}
          postId={post.id}
          onClose={() => setCommentsOpen(false)}
          onCountChange={onCommentCount}
          onOpenAccount={onOpenAccount}
        />
      )}

      <View style={[$info, { bottom: insets.bottom + 24 }]}>
        <Pressable
          onPress={() => onOpenAccount?.(post.author.id, post.author.name)}
          disabled={!onOpenAccount}
          accessibilityLabel={`Open ${post.author.name}'s profile`}
          style={({ pressed }) => [$author, pressed && { opacity: 0.7 }]}
        >
          <View style={$avatarRing}>
            <Image
              source={post.author.profile_photo ? { uri: mediaUrl(post.author.profile_photo) } : designProfile}
              style={$avatar}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          </View>
          <View style={$who}>
            <Text text={post.author.name} style={$authorName} numberOfLines={1} />
            {/* Place and views on one quiet line under the name */}
            <View style={$row}>
              {!!post.location && (
                <>
                  <Ionicons name="location-outline" size={12} color={colors.white} style={$placeIcon} />
                  <Text text={post.location} style={[$small, $place]} numberOfLines={1} />
                  <Text text="  ·  " style={$small} />
                </>
              )}
              <Text text={viewsText(views)} style={$small} />
            </View>
          </View>
        </Pressable>
        {!!post.caption && (
          <Pressable onPress={() => setCaptionOpen((open) => !open)} accessibilityLabel="Show the whole caption">
            <Text text={post.caption} style={$caption} numberOfLines={captionOpen ? 8 : 2} />
          </Pressable>
        )}
        {!!post.tagged.length && (
          <View style={[$row, $taggedRow]}>
            <Ionicons name="people-outline" size={13} color={colors.white} style={$placeIcon} />
            <Text text={post.tagged.map((person) => person.name).join(", ")} style={[$small, $place]} numberOfLines={1} />
          </View>
        )}
      </View>
    </View>
  )
})

/**
 * The video of the screen that is open: it plays with sound, a tap pauses or plays it, a double tap
 * likes. The video just after it is made too, but held back at the start until it is swiped to, so it
 * begins without a wait. Any other screen has no player, so swiping on gives its memory back.
 */
function ReelPlayer({
  post,
  playing,
  muted,
  liked,
  onLike,
}: {
  post: ApiPost
  /** False for the video that is only made ready */
  playing: boolean
  muted: boolean
  liked: boolean
  onLike: () => void
}) {
  const hasBeenPaused = useRef(false)
  // Goes up on each double tap, which plays the big heart over the video
  const [burst, setBurst] = useState(0)

  const player = useVideoPlayer(mediaUrl(post.media) ?? "", (instance) => {
    instance.loop = true
    instance.muted = muted
    if (playing) instance.play()
  })
  const { status } = useEvent(player, "statusChange", { status: player.status })
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing })

  useEffect(() => {
    player.muted = muted
  }, [muted, player])

  // A made-ready video waits at its start; one swiped to starts from the beginning
  useEffect(() => {
    if (playing) {
      if (!hasBeenPaused.current) player.play()
    } else {
      player.pause()
      player.currentTime = 0
    }
  }, [playing, player])

  // On the web the player has no video to start until the view is on the page, so it is asked
  // to play again once the video is ready (on a phone this changes nothing)
  useEffect(() => {
    if (playing && status === "readyToPlay" && !hasBeenPaused.current) player.play()
  }, [status, playing, player])

  const togglePlaying = () => {
    if (player.playing) {
      hasBeenPaused.current = true
      player.pause()
    } else {
      player.play()
    }
  }

  // A double tap only ever likes (never takes a like back), and always shows the heart
  const onVideoTap = useDoubleTap(togglePlaying, () => {
    setBurst((count) => count + 1)
    if (!liked) onLike()
  })

  return (
    <>
      {!!post.poster && status !== "readyToPlay" && (
        <Image
          source={{ uri: mediaUrl(post.poster) }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      )}
      <Pressable style={StyleSheet.absoluteFill} onPress={onVideoTap} accessibilityLabel="Pause or play">
        {/* The video itself ignores touches, so a tap anywhere on it reaches the Pressable around it */}
        <View style={$video} pointerEvents="none">
          <VideoView player={player} style={$video} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />
        </View>
      </Pressable>

      <HeartBurst burst={burst} />

      {playing && status === "loading" && (
        <View style={$center} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.white} />
        </View>
      )}
      {playing && status !== "loading" && !isPlaying && (
        <View style={$center} pointerEvents="none">
          <View style={$pausedCircle}>
            <Ionicons name="play" size={32} color={colors.white} style={$pausedIcon} />
          </View>
        </View>
      )}
    </>
  )
}

function SideButton({
  icon,
  color = colors.white,
  label,
  onPress,
}: {
  icon: "heart" | "heart-outline" | "chatbubble-outline" | "paper-plane-outline"
  color?: string
  label: string
  onPress?: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [$sideItem, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={26} color={color} style={$iconShadow} />
      <Text text={label} style={$sideCount} />
    </Pressable>
  )
}

/** A see-through black fade at the top or bottom edge, made of thin bands (no gradient package needed) */
const SHADE_STEPS = 10
function Shade({ edge, height }: { edge: "top" | "bottom"; height: number }) {
  const strongest = edge === "top" ? 0.45 : 0.6
  const bands = Array.from({ length: SHADE_STEPS }, (_, index) => (
    <View key={index} style={{ flex: 1, backgroundColor: "rgba(0, 0, 0, " + (((index + 1) / SHADE_STEPS) * strongest).toFixed(3) + ")" }} />
  ))
  return (
    <View pointerEvents="none" style={[$shade, edge === "top" ? { top: 0 } : { bottom: 0 }, { height }]}>
      {edge === "top" ? bands.reverse() : bands}
    </View>
  )
}

const $screen: ViewStyle = { flex: 1, backgroundColor: colors.black }

// An explicit size: on the web a video otherwise keeps its own size and spills off the screen
const $video: ViewStyle = { width: "100%", height: "100%" }

const $center: ViewStyle = {
  ...StyleSheet.absoluteFill,
  alignItems: "center",
  justifyContent: "center",
}

const $pausedCircle: ViewStyle = {
  width: 76,
  height: 76,
  borderRadius: 38,
  backgroundColor: "rgba(0, 0, 0, 0.45)",
  alignItems: "center",
  justifyContent: "center",
}

const $pausedIcon = { marginLeft: 4 } as const

const $shade: ViewStyle = {
  position: "absolute",
  left: 0,
  right: 0,
}

const $topBar: ViewStyle = {
  position: "absolute",
  left: 14,
  right: 14,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
}

const $close: ViewStyle = {
  width: 36,
  height: 36,
  borderRadius: 18,
  backgroundColor: "rgba(0, 0, 0, 0.28)",
  alignItems: "center",
  justifyContent: "center",
}

const $topTitle: TextStyle = {
  color: colors.white,
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 22,
  letterSpacing: 0.3,
}

const $side: ViewStyle = {
  position: "absolute",
  right: 8,
  width: 52,
  alignItems: "center",
}

const $sideItem: ViewStyle = {
  alignItems: "center",
  marginTop: 18,
}

const $iconShadow = {
  textShadowColor: "rgba(0, 0, 0, 0.35)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
} as const

const $sideCount: TextStyle = {
  color: colors.white,
  fontFamily: typography.primary.medium,
  fontSize: 11,
  lineHeight: 14,
  marginTop: 3,
  textShadowColor: "rgba(0, 0, 0, 0.5)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
}

// Leaves room on the right for the button column
const $info: ViewStyle = {
  position: "absolute",
  left: 16,
  right: 72,
}

const $author: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $avatarRing = {
  width: 38,
  height: 38,
  borderRadius: 19,
  borderWidth: 1.5,
  borderColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 10,
} as const

const $avatar = {
  width: 32,
  height: 32,
  borderRadius: 16,
} as const

const $who: ViewStyle = { flex: 1 }

const $authorName: TextStyle = {
  color: colors.white,
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $small: TextStyle = {
  color: colors.white,
  fontSize: 12,
  lineHeight: 16,
  opacity: 0.85,
}

const $place: TextStyle = { flexShrink: 1 }

const $placeIcon = { marginRight: 3, opacity: 0.85 } as const

const $caption: TextStyle = {
  color: colors.white,
  fontSize: 14,
  lineHeight: 19,
  marginTop: 8,
}

const $taggedRow: ViewStyle = { marginTop: 8 }

const $noticeWrap: ViewStyle = {
  position: "absolute",
  left: 24,
  right: 24,
  alignItems: "center",
}

const $noticeBox: ViewStyle = {
  backgroundColor: "rgba(0, 0, 0, 0.75)",
  borderRadius: 14,
  paddingVertical: 8,
  paddingHorizontal: 14,
}

const $noticeText: TextStyle = {
  color: colors.white,
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  textAlign: "center",
}
