// This is the first file that Expo will run when it starts up.

import App from "./app/app.tsx"
import React from "react"
import { registerRootComponent } from "expo"
import * as SplashScreen from "expo-splash-screen"
import { Provider as PaperProvider } from 'react-native-paper';

SplashScreen.preventAutoHideAsync()

function IgniteApp() {
  return (
    <PaperProvider>
      <App hideSplashScreen={SplashScreen.hideAsync} />
    </PaperProvider>
  )
}

registerRootComponent(IgniteApp)
export default App
