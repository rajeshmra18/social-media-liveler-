/** 1234 becomes "1.2K", 2500000 becomes "2.5M" */
export const compactCount = (count: number) => {
  if (count < 1000) return String(count)
  const [value, unit] = count < 1_000_000 ? [count / 1000, "K"] : [count / 1_000_000, "M"]
  return `${value >= 10 ? Math.floor(value) : Math.floor(value * 10) / 10}${unit}`
}

/** "1 view", "12 views", "1.2K views" */
export const viewsText = (count: number) => `${compactCount(count)} ${count === 1 ? "view" : "views"}`
