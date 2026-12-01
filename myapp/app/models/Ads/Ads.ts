import { cast, flow, Instance, SnapshotOut, types } from "mobx-state-tree"
import { ApiAd, adsApi, mediaUrl } from "../../api/api"
import { ApprovedAdsType, LiveAdsType, PendingAdsType } from "./Types"

// The screens read the video's full address from ad_link
const forList = (ads: ApiAd[]) =>
  ads.map((ad) => ({
    id: ad.id,
    ad_link: mediaUrl(ad.media) ?? null,
    title: ad.title,
    status: ad.status,
    width: ad.width,
    height: ad.height,
    created_at: ad.created_at,
  }))

export const AdModel = types
  .model("Ad")
  .props({
    liveAds: types.optional(types.array(LiveAdsType), []),
    liveAdsCount: types.optional(types.number, 0),
    pendingAds: types.optional(types.array(PendingAdsType), []),
    pendingAdsCount: types.optional(types.number, 0),
    approvedAds: types.optional(types.array(ApprovedAdsType), []),
    approvedAdsCount: types.optional(types.number, 0),
    rejectedAds: types.optional(types.array(PendingAdsType), []),
    rejectedAdsCount: types.optional(types.number, 0),
    completedAds: types.optional(types.array(PendingAdsType), []),
    completedAdsCount: types.optional(types.number, 0),
  })
  .actions((store) => ({
    /** Asks the server for your ads. Returns the API result so the screen can show errors. */
    getAd: flow(function* getAd() {
      const result = yield adsApi.mine()
      if (result.ok) {
        store.liveAds = cast(forList(result.data.live))
        store.liveAdsCount = result.data.live.length
        store.pendingAds = cast(forList(result.data.pending))
        store.pendingAdsCount = result.data.pending.length
        store.approvedAds = cast(forList(result.data.approved))
        store.approvedAdsCount = result.data.approved.length
        store.rejectedAds = cast(forList(result.data.rejected))
        store.rejectedAdsCount = result.data.rejected.length
        store.completedAds = cast(forList(result.data.completed))
        store.completedAdsCount = result.data.completed.length
      }
      return result
    }),
  }))

export interface AdModelStore extends Instance<typeof AdModel> { }
export interface AdModelSnapshot extends SnapshotOut<typeof AdModel> { }
