import { Instance, SnapshotIn, SnapshotOut, types } from "mobx-state-tree"

export const PostType = types
  .model("PostType")
  .props({
    name: types.maybeNull(types.string),
    profile_picture: types.maybeNull(types.string),
    id: types.maybeNull(types.number),
    user_id: types.maybeNull(types.number),
    post: types.maybeNull(types.string),
    media: types.maybeNull(types.string),
    feed_likes: types.maybeNull(types.number),
    comment_count: types.maybeNull(types.number),
    created_at: types.maybeNull(types.string),
    updated_at: types.maybeNull(types.string),
    is_like: types.maybeNull(types.number),
  })

export interface PostType extends Instance<typeof PostType> {}
export interface PostTypeSnapshot extends SnapshotOut<typeof PostType> {}
