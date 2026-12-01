import { Platform } from "react-native"

/**
 * React Native 0.88 removed InteractionManager, but react-native-modal still calls it each time a modal
 * opens or closes, which crashes the app. It only needs these two calls and nothing here waits on them.
 * Web has its own, so it is left alone.
 */
if (Platform.OS !== "web") {
  Object.defineProperty(require("react-native"), "InteractionManager", {
    configurable: true,
    value: {
      createInteractionHandle: () => 1,
      clearInteractionHandle: () => {},
    },
  })
}
