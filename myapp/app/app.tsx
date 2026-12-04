/**
 * Welcome to the main entry point of the app. In this file, we'll
 * be kicking off our app.
 *
 * Most of this file is boilerplate and you shouldn't need to modify
 * it very often. But take some time to look through and understand
 * what is going on here.
 *
 * The app navigation resides in ./app/navigators, so head over there
 * if you're interested in adding screens and navigators.
 */
import "./i18n"
import "./utils/ignoreWarnings"
import "./utils/interactionManagerShim"
import { useFonts } from "expo-font"
import React from "react"
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context"
import { useInitialRootStore } from "./models"
import { AppNavigator, useNavigationPersistence } from "./navigators"
import { ErrorBoundary } from "./screens/ErrorScreen/ErrorBoundary"
import * as storage from "./utils/storage"
import { customFontsToLoad } from "./theme"
import { setupReactotron } from "./services/reactotron"
import Config from "./config"
import { isWeb } from "./utils/webLayout"
import { AnimatedSplash } from "./components/AnimatedSplash"
import { startPush } from "./services/push"

// Set up Reactotron, which is a free desktop app for inspecting and debugging
// React Native apps. Learn more here: https://github.com/infinitered/reactotron
setupReactotron({
  // clear the Reactotron window when the app loads/reloads
  clearOnLoad: true,
  // generally going to be localhost
  host: "localhost",
  // Reactotron can monitor AsyncStorage for you
  useAsyncStorage: true,
  // log the initial restored state from AsyncStorage
  logInitialState: true,
  // log out any snapshots as they happen (this is useful for debugging but slow)
  logSnapshots: false,
})

// Push notifications start as early as possible, so a tapped push that opened the app is not missed
startPush()

export const NAVIGATION_PERSISTENCE_KEY = "NAVIGATION_STATE"

interface AppProps {
  hideSplashScreen: () => Promise<void>
}

/**
 * This is the root component of our app.
 */
function App(props: AppProps) {
  const { hideSplashScreen } = props
  const {
    initialNavigationState,
    onNavigationStateChange,
    isRestored: isNavigationStateRestored,
  } = useNavigationPersistence(storage, NAVIGATION_PERSISTENCE_KEY)

  const [areFontsLoaded] = useFonts(customFontsToLoad)

  // On the phone the opening animation plays over the app while it gets ready; a browser has none
  const [showSplash, setShowSplash] = React.useState(!isWeb)
  const finishSplash = React.useCallback(() => setShowSplash(false), [])

  const { rehydrated } = useInitialRootStore(() => {
    // This runs after the root store has been initialized and rehydrated.
    // On the phone the opening animation hides the phone's own splash screen instead.
    if (isWeb) hideSplashScreen()
  })

  // Before we show the app, we have to wait for our state to be ready. Meanwhile the opening animation plays.
  // In a browser the page shows at once and takes the fonts when they arrive, however slow the connection
  const ready = rehydrated && isNavigationStateRestored && (areFontsLoaded || isWeb)

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {ready && (
        <ErrorBoundary catchErrors={Config.catchErrors}>
          <AppNavigator
            // In a browser the address says which page to open
            initialState={isWeb ? undefined : initialNavigationState}
            onStateChange={onNavigationStateChange}
          />
        </ErrorBoundary>
      )}
      {showSplash && (
        <AnimatedSplash ready={ready} hideNativeSplash={hideSplashScreen} onFinish={finishSplash} />
      )}
    </SafeAreaProvider>
  )
}

export default App
