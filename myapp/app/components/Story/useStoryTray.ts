import { useCallback, useState } from "react"
import { ApiStoryGroup, storiesApi } from "../../api/api"

/**
 * The stories shown at the top of Clips: yours first, then those of the accounts you follow.
 * `reload` asks the server again; when it fails, the stories already shown stay.
 */
export function useStoryTray() {
  const [groups, setGroups] = useState<ApiStoryGroup[]>([])

  const reload = useCallback(async () => {
    const result = await storiesApi.tray()
    if (result.ok) setGroups(result.data)
  }, [])

  return { groups, reload }
}
