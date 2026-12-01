import * as Application from "expo-application"

// Factory class to determine the environment key based on bundle ID
class EnvironmentFactory {
  static getEnvironmentKey(bundleId: string): string {
    if (bundleId.includes("development")) {
      return "development"
    } else if (bundleId.includes("production")) {
      return "production"
    } else if (bundleId.includes("staging")) {
      return "staging"
    } else {
      return "production"
    }
  }
}

export const getVersionDetails = (): string | undefined => {
  try {
    const bundleId = Application.applicationId ?? ""
    const envKey = EnvironmentFactory.getEnvironmentKey(bundleId)
    const version = Application.nativeApplicationVersion
    const buildNumber = Application.nativeBuildVersion
    // A browser has no installed version to show
    if (!version || !buildNumber) return undefined
    return `v${version} ${envKey === "production" ? "" : "( " + envKey + " )"}`
  } catch (error) {
    console.error(`Error while getting version details: ${error}`)
    return undefined
  }
}
