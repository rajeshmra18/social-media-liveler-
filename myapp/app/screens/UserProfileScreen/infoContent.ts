/**
 * The words on the Privacy Policy and Help Center pages.
 *
 * Every rule here matches what the app and server really do today (likes, earnings, stories, account
 * deletion and so on). When a rule changes in the code, change it here too.
 *
 * The privacy policy is a plain-language draft. The proposal leaves legal and privacy duties to the client,
 * so the client should have it checked by a qualified adviser before launch.
 */

/** Shown under the title. Change it whenever the policy text changes. */
export const PRIVACY_LAST_UPDATED = "2 December 2026"

/** The support address, set with EXPO_PUBLIC_SUPPORT_EMAIL. The contact card is hidden while it is empty. */
export const SUPPORT_EMAIL = (process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "").trim()

export interface InfoSection {
  title: string
  paragraphs?: string[]
  bullets?: string[]
}

export const PRIVACY_INTRO =
  "This policy explains what Liveler keeps about you, why, who can see it, and the choices you have. We do not sell your personal details."

export const PRIVACY_SECTIONS: InfoSection[] = [
  {
    title: "What you give us",
    bullets: [
      "Account details: first and last name, email address, phone number, date of birth, and your password.",
      "Profile details you choose to add: profile photo and a short bio.",
      "Payout details you enter so earned rewards can be paid to you.",
      "What you share: posts (photos and videos with their text and tags), stories, comments and messages.",
    ],
  },
  {
    title: "What we record while you use Liveler",
    bullets: [
      "Likes, comments, follows, follow requests and blocks.",
      "How many of your 10 daily likes you have used.",
      "Ad views: which ad, when it played and whether it counted toward earnings.",
      "Your earnings, balance and withdrawal requests.",
      "Notifications about likes, comments and follows.",
      "Your device's internet address, used for a short time to stop repeated sign-in attempts.",
    ],
  },
  {
    title: "How we use it",
    bullets: [
      "To run your account and show your posts, stories and messages to the right people.",
      "To keep the daily like limit and to work out and pay your earnings.",
      "To send password reset codes to your email.",
      "To keep Liveler safe: blocking repeated wrong passwords, and looking into misuse.",
    ],
    paragraphs: ["Ads are chosen by the Liveler team. They are not picked using your personal details."],
  },
  {
    title: "Who can see what",
    bullets: [
      "Your name, profile photo and bio can be seen by other Liveler users.",
      "Public account: anyone on Liveler can see your posts.",
      "Private account: only followers you approve can see your posts.",
      "Messages are seen by you and the person you are writing to. They are not end-to-end encrypted.",
      "Someone you block cannot find or see you, and you no longer follow each other.",
      "Liveler staff can see account and payout details when they help users, pay withdrawals or check reports.",
    ],
  },
  {
    title: "Who we share it with",
    paragraphs: [
      "We only share your details with companies that run parts of Liveler for us, such as server hosting, file storage and email delivery. They may use them only to provide that service. We share details with authorities only when the law requires it.",
    ],
  },
  {
    title: "How long we keep it",
    bullets: [
      "Stories disappear after 24 hours, and their files are then removed.",
      "A post you delete is removed with its photo or video.",
      "Password reset codes stop working after 15 minutes.",
      "When you delete your account, your details and content are removed (see below).",
    ],
  },
  {
    title: "Deleting your account",
    paragraphs: [
      "Go to Profile, then Delete account. This removes your personal details, payout details, posts, stories, comments, likes, follows, chats, blocks and notifications, and signs you out everywhere.",
      "Records of earnings, ad views and withdrawals are kept for accounting, but without your name or contact details. Earnings that were not yet paid are lost. You cannot delete your account while a withdrawal is waiting to be paid.",
    ],
  },
  {
    title: "Your choices",
    bullets: [
      "Change your details at any time in Edit Profile. Changing your email asks for your current password.",
      "Make your account private in Edit Profile.",
      "Delete any of your posts, or block an account from its chat.",
      "Delete your account whenever you like.",
    ],
  },
  {
    title: "Keeping your data safe",
    paragraphs: [
      "Liveler talks to its server over an encrypted connection. Passwords are stored in a scrambled form that no one, including our staff, can read. After 5 wrong passwords, sign-in is paused for 15 minutes.",
    ],
  },
  {
    title: "Changes to this policy",
    paragraphs: [
      "If this policy changes, we will update this page and the date at the top. Big changes will also be announced in the app.",
    ],
  },
]

export interface HelpTopic {
  title: string
  /** A FontAwesome icon name */
  icon: "user-circle" | "camera" | "heart" | "lock" | "comments" | "dollar" | "cog"
  questions: { q: string; a: string }[]
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    title: "Getting started",
    icon: "user-circle",
    questions: [
      {
        q: "How do I create an account?",
        a: "Tap Sign up on the login page and enter your name, email, phone number, date of birth and a password. You can add a photo and bio later in Edit Profile.",
      },
      {
        q: "I forgot my password",
        a: "On the login page tap Forgot password and enter your email. We send a 6-digit code that works for 15 minutes. Enter it with your new password. You can ask for a new code after a minute.",
      },
      {
        q: "Why can't I sign in?",
        a: "After 5 wrong passwords, sign-in for that email is paused for 15 minutes. Wait, then try again, or reset your password.",
      },
    ],
  },
  {
    title: "Posts and stories",
    icon: "camera",
    questions: [
      {
        q: "How do I post a photo or video?",
        a: "On the Clips page, tap the new post bar at the top, pick a photo or video, add text and tags, then share. Photos can be up to 10 MB. Videos can be up to 50 MB and 90 seconds; longer videos must be trimmed first.",
      },
      {
        q: "How do I delete a post?",
        a: "Open the menu on your post and choose Delete. The post and its photo or video are removed for everyone.",
      },
      {
        q: "How do stories work?",
        a: "Tap your circle in the stories row to add one. A story disappears after 24 hours. Photos show for 5 seconds; videos play for up to 30 seconds.",
      },
    ],
  },
  {
    title: "Likes",
    icon: "heart",
    questions: [
      {
        q: "Why can I only like 10 things a day?",
        a: "Every account gets 10 likes per day. They come back at midnight UTC. Comments and views do not use them.",
      },
      {
        q: "Where can I see what I liked?",
        a: "Tap the likes counter on the Clips page to see how many likes you have left and your like history.",
      },
    ],
  },
  {
    title: "Followers and privacy",
    icon: "lock",
    questions: [
      {
        q: "How do I make my account private?",
        a: "Go to Edit Profile and turn on Private account. Then only followers you approve can see your posts.",
      },
      {
        q: "How do follow requests work?",
        a: "When someone asks to follow your private account, you will see it under Follow requests on your profile. Accept or decline it there.",
      },
      {
        q: "How do I block someone?",
        a: "Open your chat with them, hold it, and choose Block. You stop following each other and they can no longer find or see you. You can unblock them the same way.",
      },
    ],
  },
  {
    title: "Messages",
    icon: "comments",
    questions: [
      {
        q: "Who can message me?",
        a: "Anyone can message a public account. A private account only gets messages from approved followers and from people it has already written to.",
      },
      {
        q: "Can I mute or pin a chat?",
        a: "Yes. Hold a chat in your message list to pin it, mute it, delete it or block the person.",
      },
    ],
  },
  {
    title: "Earnings and withdrawals",
    icon: "dollar",
    questions: [
      {
        q: "How do I earn?",
        a: "You earn USD 2 for every 500 ads you watch. An ad counts once it has played for 5 seconds (or to the end if it is shorter). Each ad counts once per day, and up to 100 ad views count each day.",
      },
      {
        q: "When can I withdraw?",
        a: "Once your balance reaches USD 50 you can withdraw all of it. Below USD 50, what you earned in earlier months becomes available on the 1st of each month, if it is at least USD 1.",
      },
      {
        q: "How do I get paid?",
        a: "Add your payout details under Account details in Edit Profile, then request a withdrawal on the Earnings page. Our team checks it and pays it to those details, and the request then shows as paid.",
      },
    ],
  },
  {
    title: "Your account",
    icon: "cog",
    questions: [
      {
        q: "How do I change my details?",
        a: "Go to Profile, then Edit Profile. You can change your name, photo, bio, phone, date of birth and payout details (Account details). Changing your email asks for your current password.",
      },
      {
        q: "How do I delete my account?",
        a: "Go to Profile, then Delete account. Your details and content are removed and cannot be brought back. Unpaid earnings are lost, and you cannot delete while a withdrawal is waiting to be paid.",
      },
    ],
  },
]
