import { flow, getRoot, Instance, SnapshotOut, types } from "mobx-state-tree"
import moment from "moment"
import { ApiError, authApi, chatApi, Gender } from "../../api/api"
import { clear, load, remove, save } from "../../utils"
import { pushSignOut } from "../../services/push"
import { getDefaultCountryCode, getPhoneError } from "../../utils/countries"

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Minimum password length. The server also rejects common and numeric-only passwords. */
const MIN_PASSWORD_LENGTH = 8

export type AuthActionResult = { ok: true } | ({ ok: false } & ApiError)

export const AuthModel = types
  .model("Auth")
  .props({
    authToken: types.maybe(types.string),
    /**
     * "Remember me" on the Login screen. When it is off, the login lasts only until the app is
     * closed. Registering always keeps you signed in.
     */
    rememberMe: types.optional(types.boolean, true),
  })
  // What the user types on the Login and Register screens. Not saved on the phone,
  // so a password is never written to storage.
  .volatile(() => ({
    authFirstName: "",
    authLastName: "",
    authEmail: "",
    authPassword: "",
    /** ISO code of the country picked for the phone number, e.g. "IN" */
    authCountry: getDefaultCountryCode() as string,
    /** Phone number typed without the country calling code */
    authPhone: "",
    /** DD-MM-YYYY, as shown in the date field */
    authDateofBirth: "",
    authGender: "" as Gender | "",
    /** True once someone has signed in or registered since the app was opened. */
    signedInThisSession: false,
  }))
  .views((store) => ({
    get isAuthenticated() {
      return !!store.authToken
    },
    get loginValidationErrors() {
      return {
        authEmail: (() => {
          if (store.authEmail.length === 0) return "can't be blank"
          if (!EMAIL_FORMAT.test(store.authEmail)) return "must be a valid email address"
          return ""
        })(),
        authPassword: (() => {
          if (store.authPassword.length === 0) return "can't be blank"
          return ""
        })(),
      }
    },
    get registerValidationErrors() {
      return {
        authFirstName: store.authFirstName.trim().length === 0 ? "can't be blank" : "",
        authLastName: store.authLastName.trim().length === 0 ? "can't be blank" : "",
        authPhone: getPhoneError(store.authPhone, store.authCountry as any),
        authEmail: (() => {
          if (store.authEmail.length === 0) return "can't be blank"
          if (!EMAIL_FORMAT.test(store.authEmail)) return "must be a valid email address"
          return ""
        })(),
        authPassword: (() => {
          if (store.authPassword.length === 0) return "can't be blank"
          if (store.authPassword.length < MIN_PASSWORD_LENGTH)
            return `must be at least ${MIN_PASSWORD_LENGTH} characters`
          return ""
        })(),
        authDateofBirth: store.authDateofBirth.length === 0 ? "select your date of birth" : "",
        authGender: store.authGender === "" ? "select your gender" : "",
      }
    },
  }))
  .actions((store) => {
    const clearForm = () => {
      store.authFirstName = ""
      store.authLastName = ""
      store.authEmail = ""
      store.authPassword = ""
      store.authPhone = ""
      store.authDateofBirth = ""
      store.authGender = ""
    }

    return {
      /** Takes the token saved on the phone, if it is still valid on the server. */
      loadAuthToken: flow(function* loadAuthToken() {
        const authToken = yield load("@token")
        if (!authToken) return
        const result = yield authApi.me()
        if (result.ok || result.error.status !== 401) {
          // Also keep the user signed in when the server simply cannot be reached
          store.authToken = authToken
        } else {
          pushSignOut()
          yield remove("@token")
        }
      }),
      /** Signs the user out when the server no longer accepts the saved token. */
      verifySession: flow(function* verifySession() {
        const result = yield authApi.me()
        if (!result.ok && result.error.status === 401) {
          pushSignOut()
          store.authToken = undefined
          yield remove("@token")
        }
      }),
      /**
       * Called once when the app opens. With "Remember me" off, the saved login from the last
       * time is dropped. Returns true when that signed the user out.
       */
      signOutIfNotRemembered: flow(function* signOutIfNotRemembered() {
        if (!store.authToken || store.rememberMe || store.signedInThisSession) return false
        // Remove the saved token first, or loadAuthToken would take it straight back
        pushSignOut()
        yield remove("@token")
        store.authToken = undefined
        return true
      }),
      setRememberMe: (value: boolean) => {
        store.rememberMe = value
      },
      setAuthToken: flow(function* setAuthToken(value?: string) {
        store.authToken = value
        yield save("@token", value)
      }),
      setAuthFirstName: (value: string) => {
        store.authFirstName = value
      },
      setAuthLastName: (value: string) => {
        store.authLastName = value
      },
      setAuthEmail: (value: string) => {
        store.authEmail = value.replace(/ /g, "")
      },
      setAuthPassword: (value: string) => {
        store.authPassword = value.replace(/ /g, "")
      },
      setAuthCountry: (value: string) => {
        store.authCountry = value
      },
      setAuthPhone: (value: string) => {
        // Digits only; the country calling code is chosen separately
        store.authPhone = value.replace(/\D/g, "")
      },
      setAuthDateofBirth: (value: string) => {
        store.authDateofBirth = value
      },
      setAuthGender: (value: Gender) => {
        store.authGender = value
      },
      clearAuthForm: clearForm,
      registerUser: flow(function* registerUser() {
        const result = yield authApi.register({
          first_name: store.authFirstName.trim(),
          last_name: store.authLastName.trim(),
          email: store.authEmail,
          password: store.authPassword,
          country_code: store.authCountry,
          phone_number: store.authPhone,
          date_of_birth: moment(store.authDateofBirth, "DD-MM-YYYY").format("YYYY-MM-DD"),
          gender: store.authGender as Gender,
        })
        if (!result.ok) return { ok: false, ...result.error } as AuthActionResult
        yield save("@token", result.data.token)
        store.rememberMe = true
        store.signedInThisSession = true
        store.authToken = result.data.token
        clearForm()
        return { ok: true } as AuthActionResult
      }),
      loginUser: flow(function* loginUser() {
        const result = yield authApi.login({ email: store.authEmail, password: store.authPassword })
        if (!result.ok) return { ok: false, ...result.error } as AuthActionResult
        yield save("@token", result.data.token)
        store.signedInThisSession = true
        store.authToken = result.data.token
        clearForm()
        return { ok: true } as AuthActionResult
      }),
      logout: flow(function* logout() {
        // Ask the server to forget this login first; it needs the token that is still saved. Others stop
        // seeing you online at once too.
        yield chatApi.presence(false)
        yield authApi.logout()
        // This phone stops getting the account's pushes
        pushSignOut()
        store.authToken = undefined
        clearForm()
        // The next person to sign in must not see this person's posts
        getRoot<any>(store).post?.clear()
        yield clear()
      }),
    }
  })

export interface AuthenticationStore extends Instance<typeof AuthModel> { }
export interface AuthenticationStoreSnapshot extends SnapshotOut<typeof AuthModel> { }
