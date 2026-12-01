import { Instance, SnapshotOut, types } from "mobx-state-tree"
import { AdModel } from "./Ads"
import { AuthModel } from "./Auth"
import { PostModel } from "./Home"
import { UserProfileModel } from "./UserProfile"


/**
 * A RootStore model.
 */

export const RootStoreModel = types.model("RootStore").props({
  auth: types.optional(AuthModel, {} as any),
  post: types.optional(PostModel, {} as any),
  userProfile: types.optional(UserProfileModel, {} as any),
  ads: types.optional(AdModel, {} as any),
})

/**
 * The RootStore instance.
 */
export interface RootStore extends Instance<typeof RootStoreModel> {}
/**
 * The data of a RootStore.
 */
export interface RootStoreSnapshot extends SnapshotOut<typeof RootStoreModel> {}
