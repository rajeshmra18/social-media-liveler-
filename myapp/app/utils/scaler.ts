import { Dimensions, PixelRatio, Platform } from "react-native"
import * as Device from "expo-device"

const window = Dimensions.get("window")
// In a browser the window can be huge, and these sizes are meant for a phone's
const width = Platform.OS === "web" ? Math.min(window.width, 430) : window.width
const height = Platform.OS === "web" ? Math.min(window.height, 932) : window.height
const isTablet = Device.deviceType === Device.DeviceType.TABLET

const baseHeight = isTablet ? 1024 : 667
const baseWidth = isTablet ? 768 : 375

const h = (size: number) => {
  const scale = height / baseHeight
  const newSize = size * scale
  return Math.round(PixelRatio.roundToNearestPixel(newSize))
}

const w = (size: number) => {
  const scale = width / baseWidth
  const newSize = size * scale
  return Math.round(PixelRatio.roundToNearestPixel(newSize))
}

const screenResolution = {
  width,
  height,
}

export const SCALER = {
  h,
  w,
  screenResolution,
}
