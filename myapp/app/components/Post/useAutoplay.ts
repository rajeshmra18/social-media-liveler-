import { useEffect, useRef, useState } from "react"
import { ListViewToken } from "react-native"
import { useIsFocused } from "@react-navigation/native"
import { ApiPost, postsApi } from "../../api/api"
import { useStores } from "../../models"

/** How long a post must stay on screen before it counts as seen */
const VIEW_AFTER_MS = 1500

/**
 * Decides which video plays in a list of posts: the first video that is mostly on screen.
 * Nothing plays while the screen itself is not the one being looked at (another tab is open).
 * It also counts views: a post that stays mostly on screen for a moment is reported to the server
 * once (the server counts each account once, and never the author).
 *
 * Give the three values to the list as they are:
 *   <FlatList onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig} ... />
 * and give each post `isActive={item.id === activeId}`.
 */
export function useAutoplay() {
  const isFocused = useIsFocused()
  const {
    post: { setViewCount },
  } = useStores()
  // An ad in the list has text for its id, so it can never be taken for a post
  const [playingId, setPlayingId] = useState<number | string | null>(null)
  // Posts already reported, and the timers of posts that are on screen but not yet reported
  const reported = useRef(new Set<number>()).current
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>()).current

  useEffect(
    () => () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    },
    [],
  )

  // The list needs the same function and settings on every draw, so they are kept in refs
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const firstVideo = viewableItems.find((view) => (view.item as ApiPost | undefined)?.media_type === "video")
    setPlayingId(firstVideo ? (firstVideo.item as ApiPost).id : null)

    const onScreen = new Set<number>()
    viewableItems.forEach((view) => {
      const post = view.item as ApiPost | undefined
      if (!post || typeof post.id !== "number" || post.is_mine || reported.has(post.id)) return
      onScreen.add(post.id)
      if (timers.has(post.id)) return
      timers.set(
        post.id,
        setTimeout(async () => {
          timers.delete(post.id)
          reported.add(post.id)
          const result = await postsApi.view(post.id)
          if (result.ok) setViewCount(post.id, result.data.view_count)
          else reported.delete(post.id) // try again the next time it is seen
        }, VIEW_AFTER_MS),
      )
    })
    // A post that scrolled away before the time was up is not counted
    timers.forEach((timer, id) => {
      if (!onScreen.has(id)) {
        clearTimeout(timer)
        timers.delete(id)
      }
    })
  }).current

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 150 }).current

  return { activeId: isFocused ? playingId : null, onViewableItemsChanged, viewabilityConfig }
}
