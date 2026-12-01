import { Instance, SnapshotOut, types, flow } from "mobx-state-tree"
import { Image } from "expo-image"
import { ApiPost, LikesLeft, NewPost, mediaUrl, postsApi } from "../../../api/api"

/** "clips" is everyone's posts in a shuffled order; "mine" is the signed-in user's own posts, newest first. */
export type PostScope = "clips" | "mine"

export interface PostList {
  posts: ApiPost[]
  /** What to ask the server for next (an offset for "clips", a cursor for "mine"); null at the end */
  nextCursor: string | null
  isLoading: boolean
  /** False until the first answer from the server has arrived */
  hasLoaded: boolean
  error: string
}

/** Starts loading the photos of these posts into the cache, so they are ready by the time they scroll into view. */
const prefetchPhotos = (posts: ApiPost[]) => {
  const urls: string[] = []
  posts.forEach((post) => {
    if (post.media_type === "image") urls.push(mediaUrl(post.media) ?? "")
    if (post.poster) urls.push(mediaUrl(post.poster) ?? "")
    if (post.author.profile_photo) urls.push(mediaUrl(post.author.profile_photo) ?? "")
  })
  if (urls.length) Image.prefetch(urls.filter(Boolean), "memory-disk").catch(() => {})
}

const emptyList = (): PostList => ({ posts: [], nextCursor: null, isLoading: false, hasLoaded: false, error: "" })

/** A number for the server to shuffle by. Never 0, which would not shuffle at all. */
const newSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000)

/**
 * Posts from the Django backend. The lists are volatile: they are loaded again on every start
 * and are never saved on the phone. Each list is replaced (never changed in place) so screens update.
 */
export const PostModel = types
  .model("Post")
  .volatile(() => ({
    clips: emptyList(),
    mine: emptyList(),
    /** The shuffle the Clips list is using; a refresh picks a new one */
    clipsSeed: newSeed(),
    /** Today's likes (ten per UTC day); null until first asked */
    likesLeft: null as LikesLeft | null,
    /** Feed videos start without sound; turning it on for one turns it on for all of them */
    feedMuted: true,
  }))
  .actions((store) => ({
    /**
     * Loads the first ten posts (refresh) or the next ten. Does nothing while a load is running
     * or when the end of the list was reached. Refreshing Clips shuffles it again.
     */
    loadPosts: flow(function* (scope: PostScope, refresh = false) {
      const before = store[scope]
      if (before.isLoading) return
      if (!refresh && before.hasLoaded && !before.nextCursor) return

      if (scope === "clips" && (refresh || !before.hasLoaded)) store.clipsSeed = newSeed()
      const isFirstPage = refresh || !before.hasLoaded
      const cursor = isFirstPage ? undefined : before.nextCursor ?? undefined

      store[scope] = { ...before, isLoading: true, error: "" }
      let result
      let nextCursor: string | null = null
      if (scope === "clips") {
        result = yield postsApi.discover(store.clipsSeed, cursor ? Number(cursor) : 0)
      } else {
        result = yield postsApi.feed(cursor, "me")
      }

      const now = store[scope]
      if (!result.ok) {
        store[scope] = { ...now, isLoading: false, error: result.error.message }
        return
      }

      if (scope === "clips") {
        nextCursor = result.data.next_offset === null ? null : String(result.data.next_offset)
      } else {
        nextCursor = result.data.next_cursor
      }

      prefetchPhotos(result.data.results)
      const keep = isFirstPage ? [] : now.posts
      const known = new Set(keep.map((post) => post.id))
      store[scope] = {
        posts: [...keep, ...result.data.results.filter((post: ApiPost) => !known.has(post.id))],
        nextCursor,
        isLoading: false,
        hasLoaded: true,
        error: "",
      }
    }),

    /** Publishes a post. On success it appears at the top of both lists. */
    createPost: flow(function* (post: NewPost) {
      const result = yield postsApi.create(post)
      if (result.ok) {
        store.clips = { ...store.clips, posts: [result.data, ...store.clips.posts] }
        store.mine = { ...store.mine, posts: [result.data, ...store.mine.posts] }
      }
      return result
    }),

    /** Changes the caption of one of your posts everywhere it shows. */
    editCaption: flow(function* (id: number, caption: string) {
      const result = yield postsApi.updateCaption(id, caption)
      if (result.ok) {
        const swap = (list: PostList): PostList => ({
          ...list,
          posts: list.posts.map((post) => (post.id === id ? result.data : post)),
        })
        store.clips = swap(store.clips)
        store.mine = swap(store.mine)
      }
      return result
    }),

    /**
     * Likes or unlikes a post and keeps both lists in step with the server's answer. The card changes
     * its heart at once by itself (posts in search results are not in these lists), and puts it back
     * when this answers with a message, for example when today's ten likes are used up.
     */
    toggleLike: flow(function* (post: ApiPost) {
      const result = yield post.liked_by_me ? postsApi.unlike(post.id) : postsApi.like(post.id)
      if (!result.ok) {
        // 429: all of today's likes are used
        if (result.error.status === 429 && store.likesLeft) store.likesLeft = { ...store.likesLeft, likes_left_today: 0 }
        return { ok: false as const, message: result.error.message as string }
      }
      const { liked, like_count, likes_left_today } = result.data
      if (store.likesLeft) store.likesLeft = { ...store.likesLeft, likes_left_today }
      const swap = (list: PostList): PostList => ({
        ...list,
        posts: list.posts.map((item) => (item.id === post.id ? { ...item, liked_by_me: liked, like_count } : item)),
      })
      store.clips = swap(store.clips)
      store.mine = swap(store.mine)
      return { ok: true as const, liked: liked as boolean, likeCount: like_count as number }
    }),

    /** Turns the sound of the feed videos on or off */
    toggleFeedMuted() {
      store.feedMuted = !store.feedMuted
    },

    /** Asks the server how many likes are left today (on opening Clips, and once the day has turned). */
    loadLikesLeft: flow(function* () {
      const result = yield postsApi.likesLeft()
      if (result.ok) store.likesLeft = result.data
    }),

    /** Sets a post's view count everywhere it shows, after the server counted a view. */
    setViewCount(id: number, count: number) {
      const swap = (list: PostList): PostList => ({
        ...list,
        posts: list.posts.map((item) => (item.id === id ? { ...item, view_count: count } : item)),
      })
      store.clips = swap(store.clips)
      store.mine = swap(store.mine)
    },

    /** Sets a post's comment count everywhere it shows, after a comment is added or deleted. */
    setCommentCount(id: number, count: number) {
      const swap = (list: PostList): PostList => ({
        ...list,
        posts: list.posts.map((item) => (item.id === id ? { ...item, comment_count: count } : item)),
      })
      store.clips = swap(store.clips)
      store.mine = swap(store.mine)
    },

    /** Deletes one of your posts. On success it disappears from both lists. */
    deletePost: flow(function* (id: number) {
      const result = yield postsApi.remove(id)
      if (result.ok) {
        store.clips = { ...store.clips, posts: store.clips.posts.filter((post) => post.id !== id) }
        store.mine = { ...store.mine, posts: store.mine.posts.filter((post) => post.id !== id) }
      }
      return result
    }),

    /** Forgets everything, for when someone signs out. */
    clear() {
      store.clips = emptyList()
      store.mine = emptyList()
      store.clipsSeed = newSeed()
      store.likesLeft = null
    },

    // The comments screens still use these; comments move to Django in a later step
    addComment: flow(function* ({ id, comment }) {
      return false
    }),
  }))

export interface PostStore extends Instance<typeof PostModel> {}
export interface PostStoreSnapshot extends SnapshotOut<typeof PostModel> {}
