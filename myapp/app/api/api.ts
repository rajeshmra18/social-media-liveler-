/**
 * The whole conversation between the app and the Django backend lives in this one file:
 * the server address, the login token header, and every endpoint.
 *
 * Functions here never throw. They always return an ApiResult:
 *
 *   const result = await authApi.login({ email, password })
 *   if (result.ok) result.data.token
 *   else result.error.message, result.error.fieldErrors
 */
import axios from "axios"
import Constants from "expo-constants"
import { Platform } from "react-native"
import { load } from "../utils/storage"

// ---------------------------------------------------------------------------
// Server address
// ---------------------------------------------------------------------------

/**
 * While developing, the backend runs on the same PC as Expo, so the app reuses the PC's address
 * that Expo already knows. A phone must be on the same Wi-Fi as the PC for this to work.
 *
 * For a phone that cannot reach the PC (Expo --tunnel) or for a release build, set the address
 * in myapp/.env:  EXPO_PUBLIC_API_URL=https://api.example.com
 */
const developmentHost = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost"

export const BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ ? `http://${developmentHost}:8000` : "")
).replace(/\/+$/, "")

/** Turns a server-relative file address (like a profile photo) into one the app can load. */
export const mediaUrl = (path: string | null | undefined): string | undefined =>
  path ? `${BASE_URL}${path}` : undefined

/** Where the login token is kept on the phone. */
export const TOKEN_KEY = "@token"

const Slug = {
  Register: "/api/auth/register/",
  Login: "/api/auth/login/",
  Logout: "/api/auth/logout/",
  Me: "/api/auth/me/",
  ForgotPassword: "/api/auth/forgot-password/",
  ResetPassword: "/api/auth/reset-password/",
  ProfileMe: "/api/profile/me/",
  Posts: "/api/posts/",
  Stories: "/api/stories/",
  Admin: "/api/admin/",
  Chat: "/api/chat/",
  Notifications: "/api/notifications/",
  Earnings: "/api/earnings/",
  Ads: "/api/ads/",
  Search: "/api/search/",
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Gender = "male" | "female"

export interface ApiUser {
  id: number
  first_name: string
  last_name: string
  email: string
  /** ISO country of the phone number, e.g. "IN" */
  country_code: string
  /** Calling code, e.g. "+91" */
  dialing_code: string
  /** Full number with calling code, e.g. "+919876543210" */
  phone_number: string
  /** YYYY-MM-DD */
  date_of_birth: string
  gender: Gender
}

export interface RegisterPayload {
  first_name: string
  last_name: string
  email: string
  password: string
  /** ISO country picked for the phone number, e.g. "IN" */
  country_code: string
  /** Number as typed, without the calling code */
  phone_number: string
  /** YYYY-MM-DD */
  date_of_birth: string
  gender: Gender
}

export interface LoginPayload {
  email: string
  password: string
}

export interface AuthResult {
  token: string
  user: ApiUser
}

export interface ResetPasswordPayload {
  email: string
  /** The 6-digit code from the email */
  code: string
  new_password: string
}

export interface MessageResult {
  detail: string
}

export interface ApiProfile {
  id: number
  first_name: string
  last_name: string
  email: string
  bio: string
  /** Server-relative address like "/media/profile_photos/1/ab12.jpg" (use mediaUrl), or null */
  profile_photo: string | null
  /** Where earnings are paid out. Only the owner ever receives this. */
  payout_details: string
  /** A private account's posts are only for its followers, and following it needs its approval */
  is_private: boolean
  /** ISO code of the phone number's country, e.g. "IN" */
  country_code: string
  /** International format, e.g. "+919876543210" */
  phone_number: string | null
  /** The number without its country calling code, e.g. "9876543210" */
  phone_national: string
  /** "YYYY-MM-DD", or null */
  date_of_birth: string | null
  /** requests: follow requests waiting for your answer */
  counts: { posts: number; following: number; followers: number; requests: number }
  /** Staff and admin accounts get the admin section; the server still checks every request */
  is_staff: boolean
  is_superuser: boolean
}

export interface ApiPostAuthor {
  id: number
  name: string
  /** Server-relative address of the photo (use mediaUrl), or null */
  profile_photo: string | null
}

export interface ApiPost {
  id: number
  author: ApiPostAuthor
  caption: string
  /** Where it was taken, as the author typed it; empty when not given */
  location: string
  /** Accounts the author tagged */
  tagged: ApiPostAuthor[]
  /** Server-relative address of the photo or video (use mediaUrl) */
  media: string
  media_type: "image" | "video"
  /** Size of the photo or video in pixels (null for videos saved without processing) */
  width: number | null
  height: number | null
  /** Small picture of the post, for grids and while the real one loads (server-relative), or null */
  thumbnail: string | null
  /** Cover picture of a video (server-relative), or null */
  poster: string | null
  /** Length of a video in seconds, or null */
  duration: number | null
  created_at: string
  like_count: number
  comment_count: number
  /** People who have seen the post (each account once) */
  view_count: number
  liked_by_me: boolean
  is_mine: boolean
}

/** A story: a photo or video that disappears after a day */
export interface ApiStory {
  id: number
  /** Server-relative address of the photo or video (use mediaUrl) */
  media: string
  media_type: "image" | "video"
  width: number | null
  height: number | null
  thumbnail: string | null
  /** Cover picture of a video (server-relative), or null */
  poster: string | null
  /** Length of a video in seconds, or null */
  duration: number | null
  created_at: string
  /** When it disappears */
  expires_at: string
  seen_by_me: boolean
  is_mine: boolean
  /** How many accounts watched it; only given to its author */
  view_count: number | null
}

/** One account's stories in the tray, oldest first */
export interface ApiStoryGroup {
  author: ApiPostAuthor
  /** True when there is a story in the group you have not watched */
  has_unseen: boolean
  stories: ApiStory[]
}

/** One line in the chat list */
export interface ApiConversation {
  id: number
  other: ApiPostAuthor
  last_text: string
  last_from_me: boolean
  /** Your last message has been read by the other person */
  last_seen?: boolean
  last_message_at: string
  unread: number
  pinned: boolean
  muted: boolean
  blocked_by_me: boolean
  /** They have the app open now: the green dot on their photo */
  online?: boolean
}

export interface ApiChatMessage {
  id: number
  text: string
  created_at: string
  from_me: boolean
  read: boolean
  /** The sender changed the text after sending it */
  edited?: boolean
}

export interface ApiChatSummary {
  id: number
  other: ApiPostAuthor
  /** False when this account cannot be messaged now, and why */
  can_send: boolean
  blocked_reason: string | null
  blocked_by_me: boolean
  other_typing: boolean
  /** Your newest message the other person has read, and when */
  seen?: { message_id: number; at: string } | null
  /** They have the app open now */
  other_online?: boolean
  /** When they last had the app open; null when never, or hidden by a block */
  other_last_seen?: string | null
  /** Changes when a message here is edited or unsent, so the open chat loads its messages again */
  changed_at?: string | null
}

export type AdStatus = "pending" | "approved" | "live" | "rejected" | "completed"

/** An ad you submitted */
export interface ApiAd {
  id: number
  title: string
  /** Server-relative address of the video (use mediaUrl) */
  media: string
  thumbnail: string | null
  poster: string | null
  /** Its size in pixels, which gives the shape it was edited to. Unknown without FFmpeg on the server. */
  width: number | null
  height: number | null
  duration: number | null
  status: AdStatus
  created_at: string
}

/** An ad as the admin team sees it, with the steps it can take next */
export interface AdminAd {
  id: number
  title: string
  media: string
  width: number | null
  height: number | null
  thumbnail: string | null
  duration: number | null
  status: AdStatus
  created_at: string
  /** The campaign's limits; null is no limit */
  target_views: number | null
  run_days: number | null
  started_at: string | null
  ends_at: string | null
  /** How it has done: views counted and paid, people reached, and rewards paid in dollars */
  results: { plays: number; views: number; people: number; paid: string }
  owner: AdminPerson
  actions: { status: AdStatus; label: string }[]
}

/** An account as the admin section shows it. Payout details are never sent. */
export interface AdminPerson {
  id: number
  name: string
  email: string
  phone_number: string | null
  profile_photo: string | null
  is_active: boolean
  role: "admin" | "staff" | "member"
  date_joined: string
}

export interface AdminUserRow extends AdminPerson {
  post_total: number
  follower_total: number
}

export type AdminUserStatus = "all" | "active" | "suspended" | "staff"

export interface AdminUserPage {
  results: AdminUserRow[]
  count: number
  page: number
  pages: number
}

export interface AdminUserDetail extends AdminPerson {
  bio: string
  is_private: boolean
  counts: { label: string; value: number }[]
  posts: { id: number; media_type: "image" | "video"; media: string; thumbnail: string | null; caption: string }[]
  /** Whether you may suspend or restore this account, and why not when you may not */
  can_change: boolean
  blocked_reason: string | null
}

/** One measure for each day. height is the bar's share of the chart, from 0 to 100. */
export interface AdminChart {
  title: string
  total: number
  top: number
  first: string
  last: string
  bars: { label: string; value: number; height: number }[]
}

export interface AdminDashboard {
  tiles: { label: string; value: number; note: string }[]
  charts: AdminChart[]
  newest: AdminPerson[]
}

export interface AdminReport {
  days: number
  ranges: number[]
  totals: { accounts: number; posts: number; likes: number; comments: number; views: number; follows: number }
  active_accounts: number
  /** Likes and comments for every 100 views; null until there are views */
  per_hundred_views: number | null
  charts: AdminChart[]
  rows: {
    day: string
    label: string
    accounts: number
    posts: number
    likes: number
    comments: number
    views: number
    follows: number
  }[]
  top_posts: {
    id: number
    author: AdminPerson
    caption: string
    media_type: "image" | "video"
    like_count: number
    comment_count: number
    view_count: number
    created_at: string
  }[]
  top_accounts: (AdminPerson & { post_total: number; like_total: number; comment_total: number })[]
}

/** A comment under a post */
export interface ApiComment {
  id: number
  author: ApiPostAuthor
  text: string
  created_at: string
  /** True when you may delete it: your own comment, or any comment on your own post */
  can_delete: boolean
}

export interface CommentPage {
  results: ApiComment[]
  /** Pass this to ask for the next twenty comments; null at the end */
  next_cursor: string | null
}

/** The server's answer to a like or unlike */
export interface LikeAnswer {
  liked: boolean
  like_count: number
  /** How many of today's ten likes (UTC day) are still free */
  likes_left_today: number
}

/** Today's likes: ten per UTC day */
export interface LikesLeft {
  likes_left_today: number
  daily_limit: number
  /** When the likes come back (midnight UTC), as an ISO date */
  resets_at: string
}

/** One post you liked, and when */
export interface LikedPost {
  liked_at: string
  post: ApiPost
}

export interface LikedPage {
  results: LikedPost[]
  /** Pass this to ask for the next thirty; null at the end */
  next_cursor: string | null
}

/** Someone's profile as other people see it (no email, no payout details) */
export interface ApiPublicProfile {
  id: number
  name: string
  first_name: string
  last_name: string
  bio: string
  /** Server-relative address of the photo (use mediaUrl), or null */
  profile_photo: string | null
  is_private: boolean
  counts: { posts: number; following: number; followers: number }
  /** True when this is the signed-in user's own profile */
  is_me: boolean
  /** How you stand with this account */
  follow_status: FollowStatus
  /** True when this account follows you */
  follows_you: boolean
  /** False for a private account you do not follow, or one you blocked: its posts and lists are hidden */
  can_see_posts: boolean
  /** True when you blocked this account: its profile then only offers Unblock */
  blocked_by_me: boolean
}

/** "following": you follow them; "requested": you asked a private account and wait for its answer */
export type FollowStatus = "following" | "requested" | "none"

/** An account in a followers, following or requests list */
export interface ApiPerson {
  id: number
  name: string
  profile_photo: string | null
  bio: string
  is_me: boolean
  follow_status: FollowStatus
}

export interface PersonPage {
  results: ApiPerson[]
  /** Pass this to ask for the next thirty; null at the end */
  next_cursor: string | null
}

/** Someone asking to follow your private account */
export interface ApiFollowRequest {
  /** Use this id to accept or decline */
  id: number
  user: ApiPerson
  created_at: string
}

export interface FollowRequestPage {
  results: ApiFollowRequest[]
  next_cursor: string | null
}

/** An account found by the search */
export interface ApiAccount extends ApiPostAuthor {
  bio: string
  post_count: number
}

export interface SearchResult {
  accounts: ApiAccount[]
  posts: ApiPost[]
}

export interface PostPage {
  results: ApiPost[]
  /** Pass this to ask for the next ten posts; null at the end */
  next_cursor: string | null
}

export interface DiscoverPage {
  results: ApiPost[]
  /** Pass this as the offset for the next ten posts; null at the end */
  next_offset: number | null
}

/** The shapes a video can be cropped to in the editor; "original" keeps its own shape */
export type VideoAspect = "original" | "square" | "portrait" | "tall" | "landscape"

/** Choices made in the video editor, all in seconds of the original video */
export interface VideoEdits {
  trimStart: number
  trimEnd: number
  coverTime: number
  aspect: VideoAspect
  /** True to publish the video without its sound */
  muted: boolean
}

export interface NewPost {
  /** Local file address from the picker */
  uri: string
  mimeType?: string
  caption: string
  /** Where it was taken (optional) */
  location?: string
  /** Ids of the accounts to tag (optional) */
  taggedIds?: number[]
  /** Only for videos */
  video?: VideoEdits
}

export interface ProfileChanges {
  first_name?: string
  last_name?: string
  /** A new email also needs current_password */
  email?: string
  current_password?: string
  /** A new phone number is sent with its country */
  country_code?: string
  phone_number?: string
  /** "YYYY-MM-DD" */
  date_of_birth?: string
  bio?: string
  payout_details?: string
  is_private?: boolean
}

export interface ApiError {
  /** Text safe to show to the user. */
  message: string
  /** HTTP status, or undefined when the server could not be reached. */
  status?: number
  /** First problem for each field the server complained about, keyed by the server's field name. */
  fieldErrors: Record<string, string>
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError }

// ---------------------------------------------------------------------------
// Request helper
// ---------------------------------------------------------------------------

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
})

// Send the saved login token with every request
client.interceptors.request.use(async (config) => {
  const token = await load(TOKEN_KEY)
  if (token) config.headers = { ...config.headers, Authorization: `Token ${token}` }
  return config
})

const firstMessage = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === "string" ? first : ""
}

const toApiError = (error: any): ApiError => {
  const response = error?.response

  // No answer from the server at all (on a phone this shows as status 0)
  if (!response || !response.status) {
    return {
      message: `Cannot reach the server at ${BASE_URL || "(no address set)"}. Check the connection and try again.`,
      fieldErrors: {},
    }
  }

  const status: number = response.status
  const data = response.data

  if (status >= 500) {
    return { status, message: "Something went wrong on the server. Please try again later.", fieldErrors: {} }
  }

  // nginx in front of the server refuses very big uploads with its own page, before Django sees them
  if (status === 413) {
    return { status, message: "That file is too big to upload. Videos can be up to 50 MB.", fieldErrors: {} }
  }

  const fieldErrors: Record<string, string> = {}
  let message = ""
  if (data && typeof data === "object") {
    for (const [field, problem] of Object.entries(data)) {
      const text = firstMessage(problem)
      if (!text) continue
      if (field === "non_field_errors" || field === "detail") message = message || text
      else fieldErrors[field] = text
    }
  }
  if (!message) {
    message = Object.keys(fieldErrors).length ? "Please fix the highlighted fields." : "Request failed."
  }
  return { status, message, fieldErrors }
}

async function request<T>(call: () => Promise<{ data: T }>): Promise<ApiResult<T>> {
  try {
    const response = await call()
    return { ok: true, data: response.data }
  } catch (error: any) {
    if (__DEV__) {
      // Shows in the Expo terminal, e.g. "API POST http://192.168.1.34:8000/api/auth/login/ failed: no response"
      const { method, baseURL, url } = error?.config ?? {}
      console.log(
        `API ${String(method).toUpperCase()} ${baseURL}${url} failed: ${error?.response?.status ?? "no response"} (${error?.message})`,
      )
    }
    return { ok: false, error: toApiError(error) }
  }
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

export const authApi = {
  /** Creates an account and signs it in. */
  register: (payload: RegisterPayload) =>
    request<AuthResult>(() => client.post(Slug.Register, payload)),

  /** Checks email and password. */
  login: (payload: LoginPayload) => request<AuthResult>(() => client.post(Slug.Login, payload)),

  /** Ends the login on the server by deleting the token. */
  logout: () => request<void>(() => client.post(Slug.Logout)),

  /** The signed-in user. A 401 error means the saved token is no longer valid. */
  me: () => request<ApiUser>(() => client.get(Slug.Me)),

  /** Emails a 6-digit code. The answer is the same whether or not the email has an account. */
  forgotPassword: (email: string) =>
    request<MessageResult>(() => client.post(Slug.ForgotPassword, { email })),

  /** Sets a new password using the emailed code. The server signs the account out everywhere. */
  resetPassword: (payload: ResetPasswordPayload) =>
    request<MessageResult>(() => client.post(Slug.ResetPassword, payload)),
}

export const profileApi = {
  /** The signed-in user's profile. */
  get: () => request<ApiProfile>(() => client.get(Slug.ProfileMe)),

  /** Someone else's profile: name, photo, bio and the counts of posts, followers and following. */
  getPublic: (id: number) => request<ApiPublicProfile>(() => client.get(`/api/profile/${id}/`)),

  /** Follows a public account at once, or asks to follow a private one. Answers with their profile. */
  follow: (id: number) => request<ApiPublicProfile>(() => client.post(`/api/profile/${id}/follow/`)),

  /** Unfollows, or takes back a follow request. Answers with their profile. */
  unfollow: (id: number) => request<ApiPublicProfile>(() => client.delete(`/api/profile/${id}/follow/`)),

  /** Someone's followers or the accounts they follow, newest first, thirty at a time. */
  people: (id: number, which: "followers" | "following", cursor?: string) =>
    request<PersonPage>(() => client.get(`/api/profile/${id}/${which}/`, { params: { cursor } })),

  /** People asking to follow you, newest first. */
  followRequests: (cursor?: string) =>
    request<FollowRequestPage>(() => client.get("/api/profile/requests/", { params: { cursor } })),

  /** Lets that person follow you. Answers how many requests are left. */
  acceptRequest: (requestId: number) =>
    request<{ requests: number }>(() => client.post(`/api/profile/requests/${requestId}/accept/`)),

  /** Turns that person's request down. Answers how many requests are left. */
  declineRequest: (requestId: number) =>
    request<{ requests: number }>(() => client.delete(`/api/profile/requests/${requestId}/`)),

  /** Changes the fields given and returns the whole updated profile. */
  update: (changes: ProfileChanges) =>
    request<ApiProfile>(() => client.patch(Slug.ProfileMe, changes)),

  /** Closes the signed-in account for good; the password is checked again first. */
  deleteAccount: (password: string) =>
    request<void>(() => client.post(`${Slug.ProfileMe}delete/`, { password })),

  /** Uploads a new profile photo picked from the phone (a local file address). */
  uploadPhoto: async (uri: string, mimeType?: string) => {
    const type = mimeType || "image/jpeg"
    const form = new FormData()
    if (Platform.OS === "web") {
      // A browser needs the real file, not a {uri} stand-in
      form.append("profile_photo", await (await fetch(uri)).blob(), "photo")
    } else {
      const extension = type.split("/")[1] || "jpg"
      form.append("profile_photo", { uri, name: `photo.${extension}`, type } as any)
    }
    return request<ApiProfile>(() =>
      client.patch(Slug.ProfileMe, form, { headers: { "Content-Type": "multipart/form-data" } }),
    )
  },
}

/** File name with an extension the server accepts, from the picker's mime type. */
const fileNameFor = (mimeType: string) => {
  const subtype = mimeType.split("/")[1] || "jpeg"
  return `post.${subtype === "quicktime" ? "mov" : subtype}`
}

export const postsApi = {
  /**
   * The feed, ten at a time, newest first. Pass author "me" for only your own posts, and type "video"
   * for only videos (a profile's Clips tab).
   */
  feed: (cursor?: string, author?: "me" | number, type?: "video" | "image") =>
    request<PostPage>(() => client.get(Slug.Posts, { params: { cursor, author, type } })),

  /** Publishes a photo or video with an optional caption. */
  create: async ({ uri, mimeType, caption, location, taggedIds, video }: NewPost) => {
    const type = mimeType || "image/jpeg"
    const form = new FormData()
    if (Platform.OS === "web") {
      form.append("media", await (await fetch(uri)).blob(), fileNameFor(type))
    } else {
      form.append("media", { uri, name: fileNameFor(type), type } as any)
    }
    form.append("caption", caption)
    if (location) form.append("location", location)
    taggedIds?.forEach((id) => form.append("tagged_ids", String(id)))
    if (video) {
      form.append("trim_start", String(video.trimStart))
      form.append("trim_end", String(video.trimEnd))
      form.append("cover_time", String(video.coverTime))
      form.append("aspect", video.aspect)
      form.append("muted", video.muted ? "true" : "false")
    }
    return request<ApiPost>(() =>
      client.post(Slug.Posts, form, {
        headers: { "Content-Type": "multipart/form-data" },
        // A video can take a while on a slow connection
        timeout: 180000,
      }),
    )
  },

  /**
   * Everyone's posts in a shuffled order, ten at a time. The same seed gives the same order, so
   * scrolling never repeats a post; pick a new seed to shuffle again.
   */
  discover: (seed: number, offset: number) =>
    request<DiscoverPage>(() => client.get(`${Slug.Posts}discover/`, { params: { seed, offset } })),

  /** Changes the caption of one of your own posts. */
  updateCaption: (id: number, caption: string) =>
    request<ApiPost>(() => client.patch(`${Slug.Posts}${id}/`, { caption })),

  /** Deletes one of your own posts. */
  remove: (id: number) => request<void>(() => client.delete(`${Slug.Posts}${id}/`)),

  /** Likes a post. Uses one of today's ten likes; answers 429 when they are all used. */
  like: (id: number) => request<LikeAnswer>(() => client.post(`${Slug.Posts}${id}/like/`)),

  /** Takes a like back (the like used today is not given back). */
  unlike: (id: number) => request<LikeAnswer>(() => client.delete(`${Slug.Posts}${id}/like/`)),

  /** Tells the server this post was seen. Each account counts once; your own posts do not count. */
  view: (id: number) => request<{ view_count: number }>(() => client.post(`${Slug.Posts}${id}/view/`)),

  /** How many of today's likes are left, and when they come back. */
  likesLeft: () => request<LikesLeft>(() => client.get(`${Slug.Posts}likes-left/`)),

  /** The posts you liked, the latest like first, thirty at a time. */
  liked: (cursor?: string) => request<LikedPage>(() => client.get(`${Slug.Posts}liked/`, { params: { cursor } })),

  /** A post's comments, oldest first, twenty at a time. */
  comments: (id: number, cursor?: string) =>
    request<CommentPage>(() => client.get(`${Slug.Posts}${id}/comments/`, { params: { cursor } })),

  /** Adds a comment (up to 500 characters). */
  addComment: (id: number, text: string) =>
    request<{ comment: ApiComment; comment_count: number }>(() =>
      client.post(`${Slug.Posts}${id}/comments/`, { text }),
    ),

  /** Deletes your comment, or any comment on your own post. */
  deleteComment: (postId: number, commentId: number) =>
    request<{ comment_count: number }>(() => client.delete(`${Slug.Posts}${postId}/comments/${commentId}/`)),
}

/** The admin section. The server only answers staff accounts. */
export const adminApi = {
  dashboard: () => request<AdminDashboard>(() => client.get(`${Slug.Admin}dashboard/`)),

  /** Accounts, newest first, twenty-five at a time. */
  users: (q: string, status: AdminUserStatus, page: number) =>
    request<AdminUserPage>(() => client.get(`${Slug.Admin}users/`, { params: { q, status, page } })),

  user: (id: number) => request<AdminUserDetail>(() => client.get(`${Slug.Admin}users/${id}/`)),

  /** Suspends an account (it is signed out at once) or lets it back in. Answers with the account. */
  setSuspended: (id: number, action: "suspend" | "restore") =>
    request<AdminUserDetail>(() => client.post(`${Slug.Admin}users/${id}/suspend/`, { action })),

  reports: (days: number) => request<AdminReport>(() => client.get(`${Slug.Admin}reports/`, { params: { days } })),

  /** Submitted ads with this status, and how many there are of each. */
  ads: (status: AdStatus, page: number) =>
    request<{ results: AdminAd[]; counts: Record<AdStatus, number>; page: number; pages: number }>(() =>
      client.get(`${Slug.Admin}ads/`, { params: { status, page } }),
    ),

  /** Withdrawals with this status, and how many there are of each. */
  withdrawals: (status: WithdrawalStatus, page: number) =>
    request<{ results: AdminWithdrawal[]; counts: Record<WithdrawalStatus, number>; page: number; pages: number }>(() =>
      client.get(`${Slug.Admin}withdrawals/`, { params: { status, page } }),
    ),

  /** Marks a withdrawal paid, or rejects it and returns the money. */
  setWithdrawalStatus: (id: number, status: "paid" | "rejected") =>
    request<AdminWithdrawal>(() => client.post(`${Slug.Admin}withdrawals/${id}/status/`, { status })),

  /** Moves an ad on one step. Answers with the ad. */
  setAdStatus: (id: number, status: AdStatus) =>
    request<AdminAd>(() => client.post(`${Slug.Admin}ads/${id}/status/`, { status })),

  /** Sets an ad's target views and days to run; null is no limit. Answers with the ad. */
  setAdCampaign: (id: number, campaign: { target_views: number | null; run_days: number | null }) =>
    request<AdminAd>(() => client.post(`${Slug.Admin}ads/${id}/campaign/`, campaign)),
}

export const chatApi = {
  /** Your conversations, the latest first. */
  conversations: () => request<{ results: ApiConversation[]; page: number; pages: number }>(() => client.get(Slug.Chat)),

  /** Opens the chat with someone. Answers 403 with the reason when they cannot be messaged. */
  start: (userId: number) => request<ApiChatSummary>(() => client.post(`${Slug.Chat}start/`, { user_id: userId })),

  /** The latest messages, oldest first. Pass before for older ones, or after for newer ones. */
  messages: (id: number, params: { before?: number; after?: number }) =>
    request<{ conversation: ApiChatSummary; results: ApiChatMessage[]; has_more: boolean }>(() =>
      client.get(`${Slug.Chat}${id}/messages/`, { params }),
    ),

  send: (id: number, text: string) => request<ApiChatMessage>(() => client.post(`${Slug.Chat}${id}/messages/`, { text })),

  /** Changes the text of your message; only in the first 5 minutes after sending it. */
  editMessage: (id: number, messageId: number, text: string) =>
    request<ApiChatMessage>(() => client.patch(`${Slug.Chat}${id}/messages/${messageId}/`, { text })),

  /** Takes your message back for both of you; only in the first 5 minutes after sending it. */
  unsend: (id: number, messageId: number) =>
    request<void>(() => client.delete(`${Slug.Chat}${id}/messages/${messageId}/`)),

  /** How many people wrote something you have not read yet (muted chats left out), for the Chat tab. */
  unreadPeople: () => request<{ people: number }>(() => client.get(`${Slug.Chat}unread/`)),

  /** Marks what the other person sent as read. */
  markRead: (id: number) => request<void>(() => client.post(`${Slug.Chat}${id}/read/`)),

  /** Pins or mutes a chat, for you alone. */
  setOptions: (id: number, changes: { pinned?: boolean; muted?: boolean }) =>
    request<{ pinned: boolean; muted: boolean }>(() => client.patch(`${Slug.Chat}${id}/`, changes)),

  /** Deletes a chat for you. The other person keeps their copy. */
  deleteChat: (id: number) => request<void>(() => client.delete(`${Slug.Chat}${id}/`)),

  /** Hides you and the other person from each other across the app, and ends follows between you. */
  block: (id: number) => request<ApiChatSummary>(() => client.post(`${Slug.Chat}${id}/block/`)),

  unblock: (id: number) => request<ApiChatSummary>(() => client.delete(`${Slug.Chat}${id}/block/`)),

  /** Tells the other person you are typing, or that you stopped. */
  typing: (id: number, typing: boolean) => request<void>(() => client.post(`${Slug.Chat}${id}/typing/`, { typing })),

  /** Says the app is open (online), or that it closed, for the online status others see in chats. */
  presence: (online: boolean) => request<void>(() => client.post(`${Slug.Chat}presence/`, { online })),
}

/** The shape to show an ad in: as it was edited, within sensible limits. 4:5 when its size is unknown. */
export const adRatio = (ad: { width?: number | null; height?: number | null }) =>
  ad.width && ad.height ? Math.min(1.91, Math.max(9 / 16, ad.width / ad.height)) : 4 / 5

export const adsApi = {
  /** Your ads, grouped by status. */
  mine: () => request<Record<AdStatus, ApiAd[]>>(() => client.get(Slug.Ads)),

  /** Submits a video as an ad. It waits for the admin team to review it. */
  create: async ({
    title,
    uri,
    mimeType,
    video,
  }: {
    title: string
    uri: string
    mimeType?: string
    /** Choices made in the video editor */
    video?: VideoEdits
  }) => {
    const type = mimeType || "video/mp4"
    const form = new FormData()
    form.append("title", title)
    if (Platform.OS === "web") {
      form.append("media", await (await fetch(uri)).blob(), fileNameFor(type))
    } else {
      form.append("media", { uri, name: fileNameFor(type), type } as any)
    }
    if (video) {
      form.append("trim_start", String(video.trimStart))
      form.append("trim_end", String(video.trimEnd))
      form.append("cover_time", String(video.coverTime))
      form.append("aspect", video.aspect)
      form.append("muted", video.muted ? "true" : "false")
    }
    return request<ApiAd>(() =>
      client.post(Slug.Ads, form, {
        headers: { "Content-Type": "multipart/form-data" },
        // A video can take a while on a slow connection
        timeout: 180000,
      }),
    )
  },

  remove: (id: number) => request<void>(() => client.delete(`${Slug.Ads}${id}/`)),

  /** Live ads to show between the clips. */
  feed: () => request<{ results: ApiAd[] }>(() => client.get(`${Slug.Ads}feed/`)),

  /** An ad started playing on screen. Answers how many seconds it must keep playing to count. */
  watch: (id: number) => request<{ seconds: number }>(() => client.post(`${Slug.Ads}${id}/watch/`)),

  /** It played that long. The server decides whether this view pays. */
  watched: (id: number) =>
    request<{ rewarded: boolean; earned: string; balance: string; today: string }>(() =>
      client.post(`${Slug.Ads}${id}/watched/`),
    ),
}

export const storiesApi = {
  /** Your stories, then those of the accounts you follow, one group for each account. */
  tray: () => request<ApiStoryGroup[]>(() => client.get(Slug.Stories)),

  /** Shares a photo or video as a story. It disappears after a day. */
  create: async ({ uri, mimeType }: { uri: string; mimeType?: string }) => {
    const type = mimeType || "image/jpeg"
    const form = new FormData()
    if (Platform.OS === "web") {
      form.append("media", await (await fetch(uri)).blob(), fileNameFor(type))
    } else {
      form.append("media", { uri, name: fileNameFor(type), type } as any)
    }
    return request<ApiStory>(() =>
      client.post(Slug.Stories, form, {
        headers: { "Content-Type": "multipart/form-data" },
        // A video can take a while on a slow connection
        timeout: 180000,
      }),
    )
  },

  /** Tells the server a story was watched. Each account counts once; your own stories do not count. */
  view: (id: number) => request<void>(() => client.post(`${Slug.Stories}${id}/view/`)),

  /** Removes one of your own stories. */
  remove: (id: number) => request<void>(() => client.delete(`${Slug.Stories}${id}/`)),
}

/** A like, comment, follow or follow request from someone */
export interface ApiNotification {
  id: number
  kind: "like" | "comment" | "follow" | "follow_request"
  actor: ApiPostAuthor
  /** How you stand with that person */
  follow_status: FollowStatus
  /** The post that was liked or commented on; null for a follow */
  post: ApiPost | null
  /** The text of the comment; null for anything else */
  comment: string | null
  read: boolean
  created_at: string
}

/** Your balance and what you can do with it. Amounts are dollars as text, like "0.004" (use formatUsd). */
export interface ApiEarnings {
  balance: string
  today: string
  /** What can be withdrawn now; "0.000" when nothing can */
  withdrawable: string
  pending_withdrawal: string | null
  has_payout_details: boolean
  rules: {
    per_view: string
    withdraw_at: string
    unlock_at: string
    watch_seconds: number
    max_paid_views_per_day: number
  }
}

/** One change of your balance */
export interface ApiEarningEntry {
  id: number
  kind: "view" | "withdrawal" | "refund"
  amount: string
  ad_title: string | null
  status: WithdrawalStatus | null
  created_at: string
}

export type WithdrawalStatus = "pending" | "paid" | "rejected"

/** A withdrawal as the admin team sees it, with where to pay it */
export interface AdminWithdrawal {
  id: number
  amount: string
  payout_details: string
  status: WithdrawalStatus
  created_at: string
  reviewed_at: string | null
  user: AdminPerson
}

/**
 * Dollars for the screen: three decimals below one dollar (one view earns less than a cent), otherwise
 * two, cut and not rounded up, so nobody is ever shown more than they have.
 */
export const formatUsd = (amount: string) => {
  const digits = amount.replace("-", "")
  const sign = amount.startsWith("-") ? "-" : ""
  if (Number(digits) === 0) return "$0.00"
  return `${sign}$${digits.startsWith("0.") ? digits : digits.slice(0, -1)}`
}

export const earningsApi = {
  summary: () => request<ApiEarnings>(() => client.get(Slug.Earnings)),

  /** What changed your balance, newest first, thirty at a time. */
  history: (cursor?: string) =>
    request<{ results: ApiEarningEntry[]; next_cursor: string | null }>(() =>
      client.get(`${Slug.Earnings}history/`, { params: { cursor } }),
    ),

  /** Asks to be paid what can be withdrawn. Answers with the new summary. */
  withdraw: () => request<ApiEarnings>(() => client.post(`${Slug.Earnings}withdraw/`)),
}

export const notificationsApi = {
  /** Yours, newest first, thirty at a time. */
  list: (cursor?: string) =>
    request<{ results: ApiNotification[]; next_cursor: string | null }>(() =>
      client.get(Slug.Notifications, { params: { cursor } }),
    ),

  /** How many you have not seen yet. */
  unread: () => request<{ unread: number }>(() => client.get(`${Slug.Notifications}unread/`)),

  /** Marks them all as seen. */
  read: () => request<{ unread: number }>(() => client.post(`${Slug.Notifications}read/`)),
}

export const searchApi = {
  /**
   * Accounts by name, and posts by caption, hashtag or location. Pass kind to ask for only one of them
   * (the tag-people list only needs accounts).
   */
  find: (text: string, kind: "all" | "accounts" | "posts" = "all") =>
    request<SearchResult>(() => client.get(Slug.Search, { params: { q: text, type: kind } })),
}
