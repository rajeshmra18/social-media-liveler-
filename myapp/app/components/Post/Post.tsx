import React, { memo, useEffect, useRef, useState } from "react"
import { Animated, Pressable, StyleProp, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import { observer } from "mobx-react-lite"
import Ionicons from "@expo/vector-icons/Ionicons"
import moment from "moment"
import { colors, typography } from "../../theme"
import { Text } from "../Text"
import { useStores } from "../../models"
import { PostImage } from "./PostImage"
import { PostVideo } from "./PostVideo"
import { PostVideoViewer } from "./PostVideoViewer"
import { sharePost } from "./sharePost"
import { viewsText } from "./compactCount"
import { CommentsSheet } from "./CommentsSheet"
import { HeartBurst } from "./HeartBurst"
import { ConfirmModal } from "../confirm-modal/confirm-modal"
import { EditCaptionModal, PostActionSheet } from "./PostMenus"
import { ApiPost, mediaUrl } from "../../api/api"
import { designProfile } from "../../../assets/design"
import { StoryRing } from "../Story/StoryRing"

export interface PostProps {
  data: ApiPost
  /** An optional style override useful for padding & margin. */
  style?: StyleProp<ViewStyle>
  navigation?: any
  /** For a video post: true while it is the video on screen, so it plays */
  isActive?: boolean
  /** Opens someone's profile. Given only by Clips; without it, names and photos cannot be tapped. */
  onOpenAccount?: (id: number, name: string) => void
  /** Opens the comments as soon as the post shows, for a post opened from a comment's notification */
  startWithComments?: boolean
  /**
   * The author's live stories as one character each, oldest first: "1" watched, "0" not watched yet (for
   * example "110"). It puts a ring of that many arcs round the author's photo. Given only by Clips.
   */
  storyRing?: string
  /** Opens the author's stories; tapping the photo does this when the author has stories */
  onOpenStories?: (authorId: number) => void
}

/** Photos from 4:5 (tall) to 1.91:1 (wide) keep their own shape; anything else is cropped to those limits */
const MIN_RATIO = 4 / 5
const MAX_RATIO = 1.91

/** Space for the media: its own shape within those limits (tall when the server does not know it) */
const mediaRatio = (post: ApiPost) => {
  if (!post.width || !post.height) return MIN_RATIO
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, post.width / post.height))
}

/**
 * A post: who and where at the top, the photo or video in a rounded frame, the like and comment
 * counts with a Share button, the caption and when it was posted. Your own posts have a "..." button
 * to edit the caption or delete the post.
 */
/**
 * A post only needs to draw again when something it shows has changed. After a refresh the list holds
 * new copies of the same posts, and drawing all of them again would make the photos flash.
 */
/** The tagged people as one line of text, for comparing and showing */
const withNames = (post: ApiPost) => post.tagged.map((person) => person.name).join(", ")

const samePost = (before: PostProps, after: PostProps) => {
  const a = before.data
  const b = after.data
  return (
    before.navigation === after.navigation &&
    before.isActive === after.isActive &&
    before.onOpenAccount === after.onOpenAccount &&
    before.storyRing === after.storyRing &&
    before.onOpenStories === after.onOpenStories &&
    before.style === after.style &&
    (a === b ||
      (a.id === b.id &&
        a.caption === b.caption &&
        a.location === b.location &&
        withNames(a) === withNames(b) &&
        a.media === b.media &&
        a.poster === b.poster &&
        a.like_count === b.like_count &&
        a.liked_by_me === b.liked_by_me &&
        a.comment_count === b.comment_count &&
        a.view_count === b.view_count &&
        a.is_mine === b.is_mine &&
        a.author.name === b.author.name &&
        a.author.profile_photo === b.author.profile_photo))
  )
}

export const Post = memo(
  observer(function Post(props: PostProps) {
    const { data, style, isActive, onOpenAccount, storyRing, onOpenStories } = props
    const {
      post: { deletePost, editCaption, toggleLike, setCommentCount, feedMuted, toggleFeedMuted },
    } = useStores()

    const [sheetOpen, setSheetOpen] = useState(false)
    const [viewerOpen, setViewerOpen] = useState(false)
    const [editing, setEditing] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    // Shown for a moment under the Share button when the link was copied instead (computer browsers)
    const [copied, setCopied] = useState(false)
    const [commentsOpen, setCommentsOpen] = useState(false)
    // The popups are made the first time they are needed. Most posts are never opened, and
    // a long list would otherwise carry four popups for every post.
    const [made, setMade] = useState({ sheet: false, edit: false, confirm: false, comments: false })
    const make = (name: "sheet" | "edit" | "confirm" | "comments") =>
      setMade((current) => ({ ...current, [name]: true }))

    // The heart and the counts change at once on a tap, then follow the server's answer
    const [liked, setLiked] = useState(data.liked_by_me)
    const [likeCount, setLikeCount] = useState(data.like_count)
    const [commentCount, setCommentCountHere] = useState(data.comment_count)
    const [notice, setNotice] = useState("")
    const isLiking = useRef(false)
    // Goes up on each double tap, which plays the big heart over the photo or video
    const [burst, setBurst] = useState(0)
    const pop = useRef(new Animated.Value(1)).current

    useEffect(() => {
      setLiked(data.liked_by_me)
      setLikeCount(data.like_count)
      setCommentCountHere(data.comment_count)
    }, [data.liked_by_me, data.like_count, data.comment_count])

    const like = async () => {
      if (isLiking.current) return
      isLiking.current = true
      const before = { liked, likeCount }
      setLiked(!liked)
      setLikeCount(Math.max(0, likeCount + (liked ? -1 : 1)))
      if (!liked) {
        pop.setValue(0.7)
        Animated.spring(pop, { toValue: 1, friction: 3, tension: 160, useNativeDriver: true }).start()
      }
      const result = await toggleLike({ ...data, liked_by_me: before.liked })
      isLiking.current = false
      if (!result.ok) {
        setLiked(before.liked)
        setLikeCount(before.likeCount)
        setNotice(result.message)
        setTimeout(() => setNotice(""), 3500)
      }
    }

    // Like Instagram: a double tap only ever likes (never takes a like back), and always shows the heart
    const likeByDoubleTap = () => {
      setBurst((count) => count + 1)
      if (!liked) like()
    }

    const openComments = () => {
      make("comments")
      setCommentsOpen(true)
    }

    useEffect(() => {
      if (props.startWithComments) openComments()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const onCommentCount = (count: number) => {
      setCommentCountHere(count)
      setCommentCount(data.id, count)
    }
    // The comments and the full-screen video close first, or they would stay on top of the profile
    const openAccount = onOpenAccount
      ? (id: number, name: string) => {
          setCommentsOpen(false)
          setViewerOpen(false)
          onOpenAccount(id, name)
        }
      : undefined

    // The popup to open once the sheet has finished closing
    const next = useRef<"edit" | "delete" | null>(null)

    const author = data.author
    const storySeen = (storyRing ?? "").split("").map((watched) => watched === "1")
    // Your own posts show only your photo; your stories are opened from the row at the top
    const hasStories = !data.is_mine && storySeen.length > 0

    const choose = (what: "edit" | "delete") => {
      next.current = what
      setSheetOpen(false)
    }

    const onSheetHidden = () => {
      if (next.current === "edit") {
        make("edit")
        setEditing(true)
      }
      if (next.current === "delete") {
        make("confirm")
        setConfirmDelete(true)
      }
      next.current = null
    }

    const share = async () => {
      if ((await sharePost(data)) === "copied") {
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      }
    }

    const saveCaption = async (caption: string) => {
      const result = await editCaption(data.id, caption)
      return result.ok ? "" : result.error.fieldErrors.caption ?? result.error.message
    }

    return (
      <View style={[$container, style]}>
        {data.is_mine && made.sheet && (
          <PostActionSheet
            isVisible={sheetOpen}
            onClose={() => setSheetOpen(false)}
            onEdit={() => choose("edit")}
            onDelete={() => choose("delete")}
            onHidden={onSheetHidden}
          />
        )}
        {data.is_mine && made.edit && (
          <EditCaptionModal
            isVisible={editing}
            caption={data.caption}
            onClose={() => setEditing(false)}
            onSave={saveCaption}
          />
        )}
        {data.is_mine && made.confirm && (
          <ConfirmModal
            cancelModalShow={confirmDelete}
            setCancelModalShow={setConfirmDelete}
            title={"comformations.postDeleteTitle"}
            confirmLabel={"comformations.postConfirmLabel"}
            cancelLabel={"comformations.postCancelLabel"}
            onConfirm={() => deletePost(data.id)}
          />
        )}

        {made.comments && (
          <CommentsSheet
            visible={commentsOpen}
            postId={data.id}
            onClose={() => setCommentsOpen(false)}
            onCountChange={onCommentCount}
            onOpenAccount={openAccount}
          />
        )}

        {viewerOpen && (
          <PostVideoViewer
            post={data}
            liked={liked}
            likeCount={likeCount}
            commentCount={commentCount}
            notice={notice}
            onLike={like}
            onCommentCount={onCommentCount}
            onClose={() => setViewerOpen(false)}
            onOpenAccount={openAccount}
          />
        )}

        <View style={$header}>
          <View style={$headerLink}>
            {/* With stories, the photo opens them and the ring shows how many there are */}
            <Pressable
              onPress={() => (hasStories ? onOpenStories?.(author.id) : openAccount?.(author.id, author.name))}
              disabled={hasStories ? !onOpenStories : !openAccount}
              accessibilityLabel={hasStories ? `Open ${author.name}'s stories` : `Open ${author.name}'s profile`}
              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
            >
              <View style={[$avatarRing, hasStories && $avatarRingStories]}>
                {hasStories && <StoryRing seen={storySeen} size={48} stroke={2.5} />}
                <Image
                  source={author.profile_photo ? { uri: mediaUrl(author.profile_photo) } : designProfile}
                  style={$avatar}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              </View>
            </Pressable>
            <Pressable
              onPress={() => openAccount?.(author.id, author.name)}
              disabled={!openAccount}
              accessibilityLabel={`Open ${author.name}'s profile`}
              style={({ pressed }) => [$who, pressed && { opacity: 0.7 }]}
            >
              <Text text={author.name} style={$name} numberOfLines={1} />
              {!!data.location && (
                <View style={$place}>
                  <Ionicons name="location-outline" size={13} color={colors.theme} />
                  <Text text={data.location} style={$placeText} numberOfLines={1} />
                </View>
              )}
            </Pressable>
          </View>
          {data.is_mine && (
            <Pressable
              onPress={() => {
                make("sheet")
                setSheetOpen(true)
              }}
              hitSlop={10}
              accessibilityLabel="Post options"
              style={({ pressed }) => [$more, pressed && { backgroundColor: colors.design.cardPink }]}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={colors.design.heading} />
            </Pressable>
          )}
        </View>

        <View style={[$media, { aspectRatio: mediaRatio(data) }]}>
          {data.media_type === "video" ? (
            <PostVideo
              uri={mediaUrl(data.media) ?? ""}
              poster={mediaUrl(data.poster)}
              duration={data.duration}
              isActive={!!isActive && !viewerOpen}
              muted={feedMuted}
              onToggleMute={toggleFeedMuted}
              onPress={() => setViewerOpen(true)}
              onDoubleTap={likeByDoubleTap}
            />
          ) : (
            <PostImage
              uri={mediaUrl(data.media) ?? ""}
              thumbnail={mediaUrl(data.thumbnail)}
              onDoubleTap={likeByDoubleTap}
            />
          )}
          <HeartBurst burst={burst} />
        </View>

        <View style={$actions}>
          <Pressable
            onPress={like}
            accessibilityLabel={liked ? "Unlike" : "Like"}
            hitSlop={6}
            style={({ pressed }) => [$pill, liked && $pillLiked, pressed && { opacity: 0.8 }]}
          >
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <Ionicons
                name={liked ? "heart" : "heart-outline"}
                size={21}
                color={liked ? colors.theme : colors.design.heading}
              />
            </Animated.View>
            <Text text={String(likeCount)} style={[$pillText, liked && { color: colors.theme }]} />
          </Pressable>
          <Pressable
            onPress={openComments}
            accessibilityLabel="Comments"
            hitSlop={6}
            style={({ pressed }) => [$pill, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="chatbubble-outline" size={19} color={colors.design.heading} />
            <Text text={String(commentCount)} style={$pillText} />
          </Pressable>
          <Pressable
            onPress={share}
            accessibilityLabel="Share post"
            hitSlop={6}
            style={({ pressed }) => [$shareButton, pressed && { opacity: 0.75 }]}
          >
            <Ionicons name="paper-plane-outline" size={17} color={colors.theme} />
            <Text text={copied ? "Copied" : "Share"} style={$shareText} />
          </Pressable>
        </View>

        {/* For example when today's ten likes are used up */}
        {!!notice && <Text text={notice} style={$notice} />}

        {!!data.tagged.length && (
          <View style={$tagged}>
            <Ionicons name="people-outline" size={15} color={colors.theme} />
            <Text text={`With ${withNames(data)}`} style={$taggedText} numberOfLines={2} />
          </View>
        )}

        {!!data.caption && (
          <View style={$captionWrap}>
            <Caption name={author.name} caption={data.caption} />
          </View>
        )}

        {commentCount > 0 && (
          <Pressable onPress={openComments} hitSlop={6} style={$viewComments}>
            <Text
              text={commentCount === 1 ? "View 1 comment" : `View all ${commentCount} comments`}
              style={$viewCommentsText}
            />
          </Pressable>
        )}

        {/* When it was posted and how many people saw it, at the bottom like Instagram */}
        <View style={$foot}>
          <Text text={moment(data.created_at).fromNow()} style={$footDate} />
          <Text text={viewsText(data.view_count)} style={$footDate} />
        </View>
      </View>
    )
  }),
  samePost,
)

/** "name caption" in two lines, with "more" under it to read the rest of a long caption */
const Caption = ({ name, caption }: { name: string; caption: string }) => {
  const [expanded, setExpanded] = useState(false)
  // Measuring the text is not reliable on every platform, so a long caption is judged by its length
  const isLong = caption.length > 100 || caption.includes("\n")

  return (
    <View>
      <Text style={$caption} numberOfLines={expanded || !isLong ? undefined : 2}>
        <Text text={`${name} `} style={$captionName} />
        {caption}
      </Text>
      {isLong && !expanded && (
        <Pressable onPress={() => setExpanded(true)} hitSlop={8}>
          <Text text="more" style={$more_}/>
        </Pressable>
      )}
    </View>
  )
}

const $container: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 26,
  marginBottom: 22,
  paddingBottom: 14,
  shadowColor: colors.theme,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.12,
  shadowRadius: 16,
  elevation: 4,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 14,
  paddingTop: 14,
  paddingBottom: 12,
}

const $headerLink: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
}

const $avatarRing = {
  width: 48,
  height: 48,
  borderRadius: 24,
  borderWidth: 2.5,
  borderColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 12,
} as const

// The arcs of the story ring take the place of the plain ring
const $avatarRingStories: ViewStyle = {
  borderWidth: 0,
}

const $avatar = {
  width: 39,
  height: 39,
  borderRadius: 19.5,
} as const

const $who: ViewStyle = {
  flex: 1,
}

const $name: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 21,
  color: colors.design.heading,
}

const $place: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginTop: 1,
}

const $placeText: TextStyle = {
  flexShrink: 1,
  fontFamily: typography.primary.medium,
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.heading,
  marginLeft: 5,
}

const $more: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: "#F6F6F8",
  alignItems: "center",
  justifyContent: "center",
}

const $media: ViewStyle = {
  marginHorizontal: 10,
  borderRadius: 20,
  backgroundColor: colors.black,
  overflow: "hidden",
}

const $actions: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 14,
  paddingTop: 14,
}

const $pill: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "#F6F6F8",
  borderRadius: 20,
  paddingVertical: 8,
  paddingHorizontal: 14,
  marginRight: 10,
}

const $pillText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 18,
  color: colors.design.heading,
  marginLeft: 8,
}

const $pillLiked: ViewStyle = {
  backgroundColor: colors.design.cardPink,
}

const $notice: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
  paddingHorizontal: 14,
  paddingTop: 10,
}

const $viewComments: ViewStyle = {
  alignSelf: "flex-start",
  paddingHorizontal: 14,
  paddingTop: 8,
}

const $viewCommentsText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
}

// Pushed to the right end of the row
const $shareButton: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginLeft: "auto",
  backgroundColor: colors.design.cardPink,
  borderRadius: 20,
  paddingVertical: 8,
  paddingHorizontal: 14,
}

const $shareText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 18,
  color: colors.theme,
  marginLeft: 7,
}

const $tagged: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 14,
  paddingTop: 12,
}

const $taggedText: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
  marginLeft: 8,
}

const $captionWrap: ViewStyle = {
  paddingHorizontal: 14,
  paddingTop: 10,
}

const $foot: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 14,
  paddingTop: 8,
}

const $footDate: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
}

const $caption: TextStyle = {
  fontSize: 15,
  lineHeight: 22,
  color: colors.design.heading,
}

const $captionName: TextStyle = {
  fontFamily: typography.primary.semiBold,
}

const $more_: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  marginTop: 2,
}
