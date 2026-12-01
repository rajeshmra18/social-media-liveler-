import React, { createContext, useContext, useEffect, useRef } from "react"
import { Platform, useWindowDimensions, View, ViewStyle } from "react-native"
import { colors } from "../theme"

/**
 * How the app fits a browser window. Under WIDE_AT it is the phone layout, as in the phone app. From there
 * the bottom tabs become a side menu and every page sits in a column of a width that suits it. Nothing
 * here changes the phone app itself.
 */
export const isWeb = Platform.OS === "web"
export const WIDE_AT = 768
export const FULL_MENU_AT = 1100
export const RAIL_WIDTH = 88
export const MENU_WIDTH = 244

/** The widest each page gets. Pages not named here get DEFAULT_COLUMN. */
const DEFAULT_COLUMN = 720
const COLUMNS: Record<string, number> = {
  Home: 1040,
  Clips: 640,
  BusinessDevelopment: 920,
  Earnings: 820,
  UserProfile: 860,
  AccountProfile: 940,
  LikeHistory: 940,
  Messages: 1180,
  AdminDashboard: 1040,
  AdminUsers: 1040,
  AdminUser: 1040,
  AdminReports: 1040,
  AdminAds: 1040,
  AdminWithdrawals: 1040,
}

export function useWebLayout() {
  const { width, height } = useWindowDimensions()
  const isWide = isWeb && width >= WIDE_AT
  const hasFullMenu = isWeb && width >= FULL_MENU_AT
  const menuWidth = !isWide ? 0 : hasFullMenu ? MENU_WIDTH : RAIL_WIDTH
  return { isWide, hasFullMenu, menuWidth, areaWidth: width - menuWidth, width, height }
}

/**
 * A sheet that rises from the bottom on a phone is a dialog in the middle of a wide window. floating is for a sheet
 * placed over a full-size backdrop, centered for one inside a popup that frame lays out.
 */
export function useWideDialog(dialogWidth = 480) {
  const { isWide, width } = useWebLayout()
  if (!isWide) return { floating: undefined, centered: undefined, frame: undefined }
  const size = Math.min(dialogWidth, width - 32)
  return {
    floating: {
      position: "absolute",
      top: "50%",
      left: "50%",
      width: size,
      maxHeight: "86%",
      marginTop: 0,
      borderRadius: 24,
      paddingBottom: 16,
      transform: [{ translateX: "-50%" }, { translateY: "-50%" }],
    } as unknown as ViewStyle,
    centered: { width: size, borderRadius: 24 } as ViewStyle,
    frame: { justifyContent: "center", alignItems: "center" } as ViewStyle,
  }
}

/** A popup that fills a phone is a centered page in a wide window */
export function useWideModalPage(): ViewStyle | undefined {
  const { isWide } = useWebLayout()
  return isWide ? { width: "100%", maxWidth: 680, alignSelf: "center" } : undefined
}

/** Stories and full-screen videos keep a tall shape in the middle of a wide window. Undefined on a phone. */
export function useStageWidth() {
  const { isWide, width, height } = useWebLayout()
  return isWide ? Math.min(width, Math.round(height * 0.6)) : undefined
}

/** In a browser, Enter sends a message and Shift+Enter starts a new line */
export function sendOnEnter(send: () => void) {
  if (!isWeb) return undefined
  return (event: any) => {
    if (event.nativeEvent.key === "Enter" && !event.nativeEvent.shiftKey) {
      event.preventDefault()
      send()
    }
  }
}

const ColumnContext = createContext<number | null>(null)

/** The width a page has to work with: its column on a wide window, the whole window on a phone. */
export function useContentWidth() {
  const column = useContext(ColumnContext)
  const { areaWidth } = useWebLayout()
  return column ? Math.min(column, areaWidth) : areaWidth
}

/** The first thing inside this element that can scroll */
function findScroller(root: HTMLElement) {
  const waiting: Element[] = [...Array.from(root.children)]
  while (waiting.length) {
    const element = waiting.shift() as HTMLElement
    const { overflowY } = window.getComputedStyle(element)
    if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) return element
    waiting.push(...Array.from(element.children))
  }
  return null
}

/** Centres a page in its column. The wheel still scrolls the page when the mouse is beside the column. */
export function WebColumn({ routeName, children }: { routeName: string; children: React.ReactNode }) {
  const { isWide } = useWebLayout()
  const outer = useRef<any>(null)

  useEffect(() => {
    if (!isWide) return
    const element = outer.current as unknown as HTMLElement
    const onWheel = (event: WheelEvent) => {
      if (event.target !== element) return
      const scroller = findScroller(element)
      if (scroller) scroller.scrollTop += event.deltaY
    }
    element.addEventListener("wheel", onWheel, { passive: true })
    return () => element.removeEventListener("wheel", onWheel)
  }, [isWide])

  if (!isWide) return <>{children}</>
  const maxWidth = COLUMNS[routeName] ?? DEFAULT_COLUMN
  return (
    <View ref={outer} style={$page}>
      <View style={[$column, { maxWidth }]}>
        <ColumnContext.Provider value={maxWidth}>{children}</ColumnContext.Provider>
      </View>
    </View>
  )
}

/** Log in and sign up: a card in the middle of the page, as the phone layout would stretch too far. */
export function WebAuthCard({ children }: { children: React.ReactNode }) {
  const { isWide, height } = useWebLayout()
  if (!isWide) return <>{children}</>
  return (
    <View style={$page}>
      <View style={[$authCard, { height: Math.max(Math.min(height - 48, 780), 320) }]}>
        <ColumnContext.Provider value={480}>{children}</ColumnContext.Provider>
      </View>
    </View>
  )
}

const $page: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: colors.design.page,
}

const $column: ViewStyle = {
  flex: 1,
  width: "100%",
  alignSelf: "center",
  backgroundColor: colors.background,
  borderLeftWidth: 1,
  borderRightWidth: 1,
  borderColor: "#ECECEF",
}

const $authCard: ViewStyle = {
  width: "100%",
  maxWidth: 480,
  borderRadius: 24,
  overflow: "hidden",
  backgroundColor: colors.background,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.12,
  shadowRadius: 32,
}
