import { useEffect, useState } from "react"
import { ApiAccount, ApiPost, searchApi } from "../../api/api"

export interface SearchState {
  accounts: ApiAccount[]
  posts: ApiPost[]
  /** True from the first key typed until the answer arrives */
  isLoading: boolean
  error: string
}

const idle: SearchState = { accounts: [], posts: [], isLoading: false, error: "" }

/** How long to wait after the last key before asking the server, so each letter is not a request */
const PAUSE = 350

/**
 * Searches the server for what is typed. It waits for a short pause in typing, and throws away
 * an answer that arrives after the text has already changed, so the list never shows old results.
 */
export function useSearch(text: string, kind: "all" | "accounts" | "posts" = "all"): SearchState {
  const [state, setState] = useState<SearchState>(idle)

  useEffect(() => {
    const query = text.trim()
    if (!query) {
      setState(idle)
      return
    }

    let outdated = false
    setState((current) => ({ ...current, isLoading: true, error: "" }))
    const timer = setTimeout(async () => {
      const result = await searchApi.find(query, kind)
      if (outdated) return
      setState(
        result.ok
          ? { accounts: result.data.accounts, posts: result.data.posts, isLoading: false, error: "" }
          : { accounts: [], posts: [], isLoading: false, error: result.error.message },
      )
    }, PAUSE)

    return () => {
      outdated = true
      clearTimeout(timer)
    }
  }, [text, kind])

  return state
}
