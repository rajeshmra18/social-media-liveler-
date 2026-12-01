import { Platform, Share } from "react-native"
import { ApiPost, mediaUrl } from "../../api/api"

/**
 * Opens the phone's share sheet for a post: who posted it, its caption and a link to the photo or video.
 * On a computer browser without a share sheet the text is copied instead.
 * Returns "copied" when it was copied, so the caller can say so.
 */
export async function sharePost(post: ApiPost): Promise<"shared" | "copied" | "failed"> {
  const link = mediaUrl(post.media) ?? ""
  const words = post.caption ? `${post.author.name} on Liveler: ${post.caption}` : `${post.author.name} on Liveler`
  const message = `${words}\n${link}`

  try {
    await Share.share(Platform.OS === "ios" ? { message: words, url: link } : { message, title: "Share post" })
    return "shared"
  } catch {
    // The web has no share sheet in many browsers; copying the text is the next best thing
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(message)
        return "copied"
      }
    } catch {}
    return "failed"
  }
}
