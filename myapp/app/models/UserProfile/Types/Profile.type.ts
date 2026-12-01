import { Instance, SnapshotOut, types } from "mobx-state-tree"

export const ProfileType = types
  .model("ProfileType")
  .props({
    id: types.maybeNull(types.number),
    user_id: types.maybeNull(types.number),
    last_name: types.maybeNull(types.string),
    wallet_amount: types.maybeNull(types.string),
    website: types.maybeNull(types.string),
    phone_number: types.maybeNull(types.string),
    about: types.maybeNull(types.string),
    birth_place: types.maybeNull(types.string),
    occupation: types.maybeNull(types.string),
    city: types.maybeNull(types.string),
    marital_status: types.maybeNull(types.string),
    gender: types.maybeNull(types.string),
    date_of_birth: types.maybeNull(types.string),
    bank_name: types.maybeNull(types.string),
    account_no: types.maybeNull(types.string),
    payout_details: types.maybeNull(types.string),
    profile_picture: types.maybeNull(types.string),
    cover_picture: types.maybeNull(types.string),
    created_at: types.maybeNull(types.string),
    updated_at: types.maybeNull(types.string),
  })

export interface ProfileType extends Instance<typeof ProfileType> { }
export interface ProfileTypeSnapshot extends SnapshotOut<typeof ProfileType> { }
