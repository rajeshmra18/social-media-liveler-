import { cast, flow, Instance, SnapshotOut, types } from "mobx-state-tree"
import { ApiProfile, ProfileChanges, earningsApi, mediaUrl, profileApi } from "../../api/api"
import { ProfileType, UserType, CountType } from "./Types"

export const UserProfileModel = types
  .model("UserProfile")
  .props({
    user: types.optional(UserType, {}),
    profile: types.optional(ProfileType, {}),
    /** Dollars as text, like "0.004" (use formatUsd) */
    balance: types.optional(types.string, "0.000"),
    earnedToday: types.optional(types.string, "0.000"),
    isLoading: types.optional(types.boolean, false),
    count: types.optional(CountType, {}),
    /** A private account's posts are only for its followers */
    isPrivate: types.optional(types.boolean, false),
    /** Staff and admin accounts see the admin section; the server still checks every request */
    isStaff: types.optional(types.boolean, false),
  })
  .actions((store) => ({
    /** Fills user, profile and counts from an answer of the Django profile endpoint. */
    setFromApiProfile(data: ApiProfile) {
      store.user = cast({ id: data.id, name: data.first_name, email: data.email })
      store.profile = cast({
        user_id: data.id,
        last_name: data.last_name,
        about: data.bio,
        profile_picture: mediaUrl(data.profile_photo) ?? null,
        payout_details: data.payout_details,
      })
      store.count = cast(data.counts)
      store.isPrivate = data.is_private
      store.isStaff = data.is_staff
    },

    setEarnings(balance: string, today: string) {
      store.balance = balance
      store.earnedToday = today
    },

    /** Keeps the follow request count right after answering one */
    setRequestCount(requests: number) {
      store.count.requests = requests
    },
  }))
  .actions((store) => ({
    loadEarnings: flow(function* loadEarnings() {
      const result = yield earningsApi.summary()
      if (result.ok) {
        store.balance = result.data.balance
        store.earnedToday = result.data.today
      }
    }),
    getUserProfile: flow(function* getUserProfile() {
      store.isLoading = true
      const result = yield profileApi.get()
      store.isLoading = false
      if (result.ok) store.setFromApiProfile(result.data)
      return result
    }),
    /** Saves text changes. Returns the API result so the screen can show errors. */
    updateProfile: flow(function* updateProfile(changes: ProfileChanges) {
      const result = yield profileApi.update(changes)
      if (result.ok) store.setFromApiProfile(result.data)
      return result
    }),
    /** Uploads a picked photo. Returns the API result so the screen can show errors. */
    uploadProfilePhoto: flow(function* uploadProfilePhoto(uri: string, mimeType?: string) {
      const result = yield profileApi.uploadPhoto(uri, mimeType)
      if (result.ok) store.setFromApiProfile(result.data)
      return result
    }),
  }))

export interface UserProfileModel extends Instance<typeof UserProfileModel> { }
export interface UserProfileModelSnapshot extends SnapshotOut<typeof UserProfileModel> { }
