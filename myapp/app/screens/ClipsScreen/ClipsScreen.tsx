import React, { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { observer } from "mobx-react-lite"
import { ActivityIndicator, FlatList, Platform, View, ViewStyle } from "react-native"
import { ClipsTabStackScreenProps } from "../../navigators"
import {
  AdCard,
  EarningsTile,
  EmptyNotice,
  LikesTile,
  NewPostBar,
  Post,
  PostSkeleton,
  Screen,
  StoryTray,
  StoryViewer,
  Text,
  TopBar,
  useAutoplay,
  useStoryTray,
} from "../../components"
import { useStores } from "../../models"
import { colors } from "../../theme"
import { ApiAd, ApiPost, adsApi } from "../../api/api"

interface ClipsScreenProps extends ClipsTabStackScreenProps<"Clips"> {}

/** An ad's place in the list. Its media_type lets it play like any other video on screen. */
interface AdItem {
  id: string
  media_type: "video"
  ad: ApiAd
}

type FeedItem = ApiPost | AdItem

/** The first ad comes after this many posts, so a short feed still shows one (proposal 3.7: delivery rules) */
const POSTS_BEFORE_FIRST_AD = 2
/** Then one ad after every this many posts */
const POSTS_PER_AD = 5

/** The posts with ads between them, going round the ads again if there are more places than ads */
const withAds = (posts: readonly ApiPost[], ads: ApiAd[]) => {
  const items: FeedItem[] = []
  posts.forEach((post, index) => {
    items.push(post)
    const place = (index + 1 - POSTS_BEFORE_FIRST_AD) / POSTS_PER_AD
    if (ads.length && place >= 0 && Number.isInteger(place)) {
      const ad = ads[place % ads.length]
      items.push({ id: `ad-${place}-${ad.id}`, media_type: "video", ad })
    }
  })
  return items
}

const keyExtractor = (item: FeedItem) => String(item.id)

/**
 * Clips: everyone's posts, yours included, in a shuffled order. Pull down to shuffle again.
 * Your earnings, today's likes left and the share button stay fixed in one card on the edge of the top
 * bar while the posts scroll past them. Tapping earnings opens the report; tapping likes opens the posts you
 * liked. Stories (yours, then those of the accounts you follow) are the row of round pictures above the posts.
 */
export const ClipsScreen: FC<ClipsScreenProps> = observer(function ClipsScreen(_props) {
  const { navigation } = _props
  const {
    post: { clips, loadPosts, loadLikesLeft },
    userProfile: { user, setEarnings },
  } = useStores()
  const [ads, setAds] = useState<ApiAd[]>([])

  const loadAds = useCallback(async () => {
    const result = await adsApi.feed()
    if (result.ok) setAds(result.data.results)
  }, [])

  const [isRefreshing, setIsRefreshing] = useState(false)
  const { groups: storyGroups, reload: reloadStories } = useStoryTray()
  // Which account's stories are open, or null when none are
  const [openStories, setOpenStories] = useState<number | null>(null)
  const { activeId, onViewableItemsChanged, viewabilityConfig } = useAutoplay()

  useEffect(() => {
    loadPosts("clips", true)
    loadAds()
  }, [])

  // Today's likes left, asked again each time Clips comes back into view
  // Stories too: a new one may have been shared, and they expire
  useEffect(
    () =>
      navigation.addListener("focus", () => {
        loadLikesLeft()
        reloadStories()
      }),
    [navigation],
  )

  const refresh = useCallback(async () => {
    setIsRefreshing(true)
    await Promise.all([loadPosts("clips", true), reloadStories(), loadAds()])
    setIsRefreshing(false)
  }, [])

  const loadMore = useCallback(() => loadPosts("clips"), [])

  // The footer is passed as an element, not as a function. A function made inside the screen is a new
  // component on every draw, and the list would throw it away and build it again each time (that was
  // the flicker). An element is updated in place.
  // Always the same height, so a spinner coming and going does not push the list around
  const footer = (
    <View style={$footer}>
      {clips.isLoading && clips.hasLoaded && <ActivityIndicator size={25} color={colors.theme} />}
      {!clips.isLoading && !!clips.posts.length && clips.hasLoaded && !clips.nextCursor && (
        <Text text="You're all caught up" />
      )}
    </View>
  )

  // Your own name opens your Profile tab; anyone else's opens their profile
  const myId = user?.id
  const openAccount = useCallback(
    (id: number, name: string) => {
      if (id === myId) navigation.getParent()?.navigate("Profile", { screen: "UserProfile" })
      else navigation.push("AccountProfile", { id, name })
    },
    [navigation, myId],
  )

  // Each author's stories as a short text like "110" (one character for each, "1" watched), so a post's
  // ring only redraws when its own stories change, not every time the tray is asked again
  const storyRings = useMemo(
    () =>
      new Map(
        storyGroups.map((group) => [
          group.author.id,
          group.stories.map((story) => (story.seen_by_me ? "1" : "0")).join(""),
        ]),
      ),
    [storyGroups],
  )

  // Always the same function, so the posts are not redrawn when the tray is asked again
  const latestGroups = useRef(storyGroups)
  latestGroups.current = storyGroups
  const openStoriesOf = useCallback((authorId: number) => {
    const index = latestGroups.current.findIndex((group) => group.author.id === authorId)
    if (index >= 0) setOpenStories(index)
  }, [])

  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) =>
      "ad" in item ? (
        <AdCard ad={item.ad} isActive={item.id === activeId} onRewarded={setEarnings} />
      ) : (
        <Post
          navigation={navigation}
          data={item}
          isActive={item.id === activeId}
          onOpenAccount={openAccount}
          storyRing={storyRings.get(item.author.id)}
          onOpenStories={openStoriesOf}
        />
      ),
    [navigation, activeId, openAccount, storyRings, openStoriesOf, setEarnings],
  )

  // Until the first answer arrives, outlines of posts show instead of an empty page
  const empty = !clips.hasLoaded && !clips.error ? (
    <View>
      <PostSkeleton />
      <PostSkeleton />
    </View>
  ) : clips.error ? (
    <EmptyNotice icon="exclamation-circle" text={clips.error} />
  ) : (
    <EmptyNotice icon="camera" text="No posts yet. Be the first to share!" />
  )

  return (
    <Screen preset="fixed" contentContainerStyle={$screen} safeAreaEdges={[]} StatusBarProps={{ style: "light" }}>
      <TopBar />
      {/* Outside the list, so it stays in place while the posts scroll */}
      <View style={$fixedBar}>
        <View style={$card}>
          <EarningsTile onPress={() => navigation.navigate("Earnings")} />
          <View style={$divider} />
          <LikesTile onPress={() => navigation.navigate("LikeHistory")} />
          <NewPostBar onPress={() => navigation.navigate("CreatePost")} />
        </View>
      </View>
      <FlatList
        data={withAds(clips.posts as unknown as ApiPost[], ads)}
        refreshing={isRefreshing}
        onRefresh={refresh}
        contentContainerStyle={$list}
        ListHeaderComponent={
          <StoryTray groups={storyGroups} onOpen={setOpenStories} onAdd={() => navigation.navigate("CreateStory")} />
        }
        renderItem={renderItem}
        extraData={activeId}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        keyExtractor={keyExtractor}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReachedThreshold={0.6}
        onEndReached={loadMore}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        updateCellsBatchingPeriod={60}
        removeClippedSubviews={Platform.OS === "android"}
      />
      {openStories !== null && !!storyGroups[openStories] && (
        <StoryViewer
          groups={storyGroups}
          startGroup={openStories}
          onClose={(changed) => {
            setOpenStories(null)
            if (changed) reloadStories()
          }}
          onOpenAccount={openAccount}
        />
      )}
    </Screen>
  )
})

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $list: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 10,
  paddingBottom: 40,
}

// Half over the red top bar. Nothing behind the card, so the bar's rounded corners still show; on Android
// the elevation is what lifts it above the bar
const $fixedBar: ViewStyle = {
  marginTop: -12,
  paddingHorizontal: 16,
  zIndex: 2,
  elevation: 8,
}

const $card: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  backgroundColor: colors.white,
  borderRadius: 18,
  paddingVertical: 8,
  paddingLeft: 12,
  paddingRight: 8,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.1,
  shadowRadius: 10,
  elevation: 4,
}

const $divider: ViewStyle = {
  width: 1,
  height: 28,
  backgroundColor: "#EEEEF1",
}

const $footer: ViewStyle = {
  minHeight: 72,
  alignItems: "center",
  justifyContent: "center",
}
