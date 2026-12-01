// TODO: write documentation for colors and palette in own markdown file and add links from here

const palette = {
  neutral100: "#FFFFFF",
  neutral200: "#F4F2F1",
  neutral300: "#D7CEC9",
  neutral400: "#B6ACA6",
  neutral500: "#978F8A",
  neutral600: "#564E4A",
  neutral700: "#3C3836",
  neutral800: "#191015",
  neutral900: "#000000",

  primary100: "#F4E0D9",
  primary200: "#E8C1B4",
  primary300: "#DDA28E",
  primary400: "#D28468",
  primary500: "#C76542",
  primary600: "#A54F31",

  secondary100: "#DCDDE9",
  secondary200: "#BCC0D6",
  secondary300: "#9196B9",
  secondary400: "#626894",
  secondary500: "#41476E",

  accent100: "#FFEED4",
  accent200: "#FFE1B2",
  accent300: "#FDD495",
  accent400: "#FBC878",
  accent500: "#FFBB50",

  angry100: "#F2D6CD",
  angry500: "#C03403",

  overlay20: "rgba(25, 16, 21, 0.2)",
  overlay50: "rgba(25, 16, 21, 0.5)",
}

const Liveler = {
  background: "#FFFFFF",
  theme: "#9E0813",
  link: "#023FDD",
  lineSeperator: "#FFDBDB",
  cardSeperator: "#E3E3E3",
  termsOfService: "#6B5747",
  white: "#FFFFFF",
  black: "#000000",
  placeHolder: "#A19E9E",
}

/**
 * Colors from the Liveler web design (Downloads/liveler).
 */
const design = {
  heading: "#484848",
  inputBorder: "#E5E5E5",
  inputText: "#B9B9B9",
  forgotPassword: "#858585",
  searchBorder: "#DFE1E5",
  searchPlaceholder: "#BB525A",
  card: "#FAFAFA",
  cardPink: "#F3E1E3",
  page: "#F6F6F8",
  brandDark: "#7D0610",
  cardLabel: "#848484",
  navHover: "#F5E6E7",
  uploadBox: "#F7F7F7",
  uploadInner: "#ECEAEA",
  mediaIcon: "#C5797F",
  actionBar: "#EFEFEF",
  actionIcon: "#C67C81",
  actionText: "#BFBFCD",
  msgBackground: "#F1F1F1",
  msgMuted: "#7B7B7B",
  msgDivider: "#E0E0E5",
  bubbleGray: "#EEEEEE",
  bubbleGrayText: "#939393",
  bubbleRed: "#C56B71",
  typeBox: "#F9F0F1",
  closeIcon: "#CF8389",
  online: "#1FD13C",
}

export const colors = {
  ...Liveler,
  design,
  /**
   * The palette is available to use, but prefer using the name.
   * This is only included for rare, one-off cases. Try to use
   * semantic names as much as possible.
   */
  palette,
  /**
   * A helper for making something see-thru.
   */
  transparent: "rgba(0, 0, 0, 0)",
  /**
   * The default text color in many components.
   */
  text: palette.neutral900,
  /**
   * Secondary text information.
   */
  textDim: "#757575",
  textDim2: "#B3B3B3",
  textDim3: "#EAEAEA",
  /**
   * The default color of the screen background.
   */
  background: Liveler.background,
  /**
   * The default border color.
   */
  border: palette.neutral400,
  /**
   * The main tinting color.
   */
  tint: palette.primary500,
  /**
   * A subtle color used for lines.
   */
  separator: palette.neutral300,
  /**
   * Error messages.
   */
  error: palette.angry500,
  /**
   * Error Background.
   *
   */
  errorBackground: palette.angry100,

  splash: "#9E0813",

  theme: Liveler.theme,
}
