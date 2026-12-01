import { Instance, SnapshotOut, types } from "mobx-state-tree"

export const UserType = types
  .model("UserType")
  .props({
    id: types.maybeNull(types.number),
    role_id: types.maybeNull(types.string),
    name: types.maybeNull(types.string),
    email: types.maybeNull(types.string),
    avatar: types.maybeNull(types.string),
    email_verified_at: types.maybeNull(types.string),
    two_factor_secret: types.maybeNull(types.string),
    two_factor_recovery_codes: types.maybeNull(types.string),
    // settings: types.optional(types.array(SettingsType), []),
    created_at: types.maybeNull(types.string),
    updated_at: types.maybeNull(types.string),
  })

export interface UserType extends Instance<typeof UserType> { }
export interface UserTypeSnapshot extends SnapshotOut<typeof UserType> { }
