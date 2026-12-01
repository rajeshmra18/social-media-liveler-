import { Instance, types } from "mobx-state-tree"

export const ApprovedAdsType = types
  .model("ApprovedAdsType")
  .props({
    id: types.optional(types.number, 0),
    ad_link: types.maybeNull(types.string),
    title: types.maybeNull(types.string),
    status: types.maybeNull(types.string),
    width: types.maybeNull(types.number),
    height: types.maybeNull(types.number),
    user_id: types.optional(types.number, 0),
    created_at: types.maybeNull(types.string),
    updated_at: types.maybeNull(types.string),
  })

export interface ApprovedAdsType extends Instance<typeof ApprovedAdsType> { }
