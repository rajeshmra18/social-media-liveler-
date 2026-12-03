const en = {
  common: {
    ok: "OK!",
    cancel: "Cancel",
    back: "Back",
    logOut: "Log Out",
  },
  tabsTitle: {
    post: "Post",
    following: "Following",
    follower: "Follower",
    live: "Live",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    completed: "Completed",
  },
  welcomeScreen: {
    title: "Liveler",
    subTitle: "VIEW & EARN",
    text: "Now it is easy to earn money, just view the ads and collect the points.",
    getStarted: "GET STARTED",
    signInText1: "Already have an account",
    signInText2: "Sign In",
  },
  errorScreen: {
    title: "Something went wrong!",
    friendlySubtitle:
      "This is the screen that your users will see in production when an error is thrown. You'll want to customize this message (located in `app/i18n/en.ts`) and probably the layout as well (`app/screens/ErrorScreen`). If you want to remove this entirely, check `app/app.tsx` for the <ErrorBoundary> component.",
    reset: "RESET APP",
    traceTitle: "Error from %{name} stack", // @demo remove-current-line
  },
  emptyStateComponent: {
    generic: {
      heading: "So empty... so sad",
      content: "No data found yet. Try clicking the button to refresh or reload the app.",
      button: "Let's try this again",
    },
    post: "No posts found. Add a new post",
  },
  // @demo remove-block-start
  errors: {
    invalidEmail: "Invalid email address.",
  },
  loginScreen: {
    signIn: "SIGN IN",
    signInIntro: "Sign in to your account",
    emailFieldLabel: "Email Address",
    passwordFieldLabel: "Password",
    emailFieldPlaceholder: "Enter your email address",
    passwordFieldPlaceholder: "Enter your password",
    unAuthorized: "unAuthorized",
    rememberMe: "Remember Me",
    forgotPassword: "Forgot Password?",
    signUpText1: "Don't have an account yet",
    signUpText2: "SIGN UP",
  },
  registerScreen: {
    signUp: "GET STARTED",
    signUpIntro: "Create an account",
    fullNameFieldLabel: "Full Name",
    fullNameFieldPlaceholder: "Enter your Full Name",
    emailFieldLabel: "Email Address",
    emailFieldPlaceholder: "Enter your email address",
    passwordFieldLabel: "Password",
    passwordFieldPlaceholder: "Enter your password",
    confirmPasswordFieldLabel: "Confirm Password",
    confirmPasswordFieldPlaceholder: "Enter your password",
    termsOfServiceText1: "I have read and agreed to the",
    termsOfServiceText2: "Terms of Service",
    forgotPassword: "Forgot Password?",
    signUpText1: "Already have an account",
    signUpText2: "SIGN IN",
    dob: "Date of Birth",
    dobPlaceholder: "Select your date of birth",
  },
  home: {
    newPostTitle: "Post something here ...",
    newPostPlaceholde: "Post title",
  },
  comments: {
    title: "Comments",
  },
  BusinessDevelopment: {
    title: "Business Development",
    uploadVisibleButton: "Upload Ad",
    uploadTitle: "Upload a new Ad",
    uploadPlaceholder: "Type the Ad title here",
    uploadButton: "Upload Ad",
  },
  comformations: {
    postDeleteTitle: "Are you sure want to delete this post?",
    postConfirmLabel: "Yes, Delete the post",
    postCancelLabel: "No, Don't delete the post",
    removeUserTitle: "Are you sure want to remove this user?",
    removeUserConfirmLabel: "Yes, Remove this user",
    removeUserCancelLabel: "No, Don't remove this user",
  },
  profilePage: {
    title: "Account",
    editProfile: "Edit Profile",
    privacyPolicy: "Privacy Policy",
    helpCenter: {
      title: "Help Center",
    },
  },
}

export default en
export type Translations = typeof en

/** For other languages: the keys of English where they exist, and no complaints about leftovers from the template */
export type OtherTranslations = Record<string, Record<string, unknown>>
