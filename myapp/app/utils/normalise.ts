import { Dimensions, PixelRatio, Platform } from "react-native"
export const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window")
import * as Device from "expo-device"
export const isTablet = Device.deviceType === Device.DeviceType.TABLET
export const isAndroid = Platform.OS === "android"
const isLandScape = SCREEN_WIDTH > SCREEN_HEIGHT
const defaultBase = isTablet ? "height" : "width"
const isWebWindow = Platform.OS === "web"
// In a browser the window can be huge, and these sizes are meant for a phone's
const wscale: number = isWebWindow ? Math.min(Math.min(SCREEN_WIDTH, SCREEN_HEIGHT), 430) / 375 : (isLandScape ? SCREEN_HEIGHT : SCREEN_WIDTH) / 375
const hscale: number = isWebWindow ? Math.min(Math.max(SCREEN_WIDTH, SCREEN_HEIGHT), 932) / 812 : (isLandScape ? SCREEN_WIDTH : SCREEN_HEIGHT) / 812

export function ChatNormalize(size: number, based: "width" | "height" = defaultBase) {
  const newSize = based === "height" ? size * hscale : size * wscale
  return Platform.OS === "ios"
    ? Math.round(PixelRatio.roundToNearestPixel(newSize)) + 2
    : Math.round(PixelRatio.roundToNearestPixel(newSize)) + 2
}

export function Normalize(size: number, based: "width" | "height" = defaultBase) {
  const newSize = based === "height" ? size * hscale : size * wscale
  return Platform.OS === "ios"
    ? Math.round(PixelRatio.roundToNearestPixel(newSize)) + 2
    : Math.round(PixelRatio.roundToNearestPixel(newSize)) + 2
}

export function normalizeDimensions(size: number, based: "width" | "height" = defaultBase) {
  const newSize = based === "height" ? size * hscale : size * wscale
  return Platform.OS === "ios"
    ? Math.round(PixelRatio.roundToNearestPixel(newSize))
    : Math.round(PixelRatio.roundToNearestPixel(newSize))
}

export const truncateString = (str: string, num: number) => {
  if (str.length > num) {
    return str.slice(0, num) + "..."
  } else {
    return str
  }
}
