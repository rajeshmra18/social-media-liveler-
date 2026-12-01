import React from "react"
import { ViewStyle } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { colors } from "../../theme"

const WATCHED = "#D9D9DE"

export interface StoryRingProps {
  /** One entry for each story, oldest first: true when it has been watched. Nothing is drawn when empty. */
  seen: boolean[]
  /** Width and height of the whole ring in points */
  size: number
  /** How thick the ring is */
  stroke: number
}

/**
 * The ring round a picture, split into one arc for each story (the oldest at the top, going round to the
 * right). A red arc is a story not watched yet, a grey one is watched. The more stories, the shorter the
 * arcs and the smaller the gaps between them. Put it over a box of the same size; it ignores touches.
 */
export function StoryRing({ seen, size, stroke }: StoryRingProps) {
  const count = seen.length
  if (!count) return null

  const centre = size / 2
  const radius = (size - stroke) / 2
  const colorOf = (watched: boolean) => (watched ? WATCHED : colors.theme)

  if (count === 1) {
    return (
      <Svg width={size} height={size} style={$drawing} pointerEvents="none">
        <Circle cx={centre} cy={centre} r={radius} stroke={colorOf(seen[0])} strokeWidth={stroke} fill="none" />
      </Svg>
    )
  }

  const step = 360 / count
  const gap = Math.min(12, step * 0.3)
  const point = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180
    return `${centre + radius * Math.cos(radians)} ${centre + radius * Math.sin(radians)}`
  }

  return (
    <Svg width={size} height={size} style={$drawing} pointerEvents="none">
      {seen.map((watched, index) => {
        const start = -90 + index * step + gap / 2
        const end = start + step - gap
        return (
          <Path
            key={index}
            d={`M ${point(start)} A ${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${point(end)}`}
            stroke={colorOf(watched)}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
          />
        )
      })}
    </Svg>
  )
}

const $drawing: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
}
