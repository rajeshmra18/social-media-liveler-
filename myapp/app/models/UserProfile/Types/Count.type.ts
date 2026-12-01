import { Instance, SnapshotOut, types } from "mobx-state-tree"

export const CountType = types
  .model("CountType")
  .props({
    posts: types.optional(types.number, 0),
    following: types.optional(types.number, 0),
    followers: types.optional(types.number, 0),
    /** Follow requests waiting for your answer */
    requests: types.optional(types.number, 0),
    requestRecevied: types.optional(types.number, 0),
    notification: types.optional(types.number, 0),
  })

export interface CountType extends Instance<typeof CountType> { }
export interface CountTypeSnapshot extends SnapshotOut<typeof CountType> { }
