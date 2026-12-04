/**
 * The app navigator (formerly "AppNavigator" and "MainNavigator") is used for the primary
 * navigation flows of your app.
 * Generally speaking, it will contain an auth flow (registration, login, forgot password)
 * and a "main" flow which the user will use once logged in.
 */
import {
  DarkTheme,
  DefaultTheme,
  getPathFromState,
  LinkingOptions,
  NavigationContainer,
  NavigatorScreenParams,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { StackScreenProps } from "@react-navigation/stack";
import { observer } from "mobx-react-lite";
import React, { useEffect, useRef } from "react";
import { ImageStyle, useColorScheme, View, ViewStyle } from "react-native";
import { Image } from "expo-image";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Config from "../config";
import { useStores } from "../models";
import {
  HomeScreen,
  LoginScreen,
  RegisterScreen,
  UserProfileScreen,
  BusinessDevelopmentScreen,
  WelcomeScreen,
  PrivacyPolicyScreen,
  HelpCenterScreen,
  EditProfileScreen,
  CreatePostScreen,
  CreateStoryScreen,
  LikeHistoryScreen,
  AccountProfileScreen,
  NotificationsScreen,
  FollowListScreen,
  FollowRequestsScreen,
  AdminDashboardScreen,
  AdminUsersScreen,
  AdminUserScreen,
  AdminReportsScreen,
  AdminAdsScreen,
  AdminWithdrawalsScreen,
  ForgotPasswordScreen,
  EarningsScreen,
  MessagesScreen,
  ChatScreen,
  NewChatScreen,
  ClipsScreen,
} from "../screens"
import type { FollowListParams } from "../screens/FollowListScreen/FollowListScreen";
import { navigationRef, useBackButtonHandler } from "./navigationUtilities";
import { PushData, pushSignIn, setPushHandlers } from "../services/push";
import { getVersionDetails } from "../utils";
import { Text, WebSideMenu } from "../components";
import { WebAuthCard, WebColumn, isWeb, useWebLayout } from "../utils/webLayout";
import { useUnreadChats } from "../utils/unreadChats";
import { usePresence } from "../utils/presence";
import { colors, typography } from "../theme";
import { designProfile } from "../../assets/design";

export type AppStackParamList = {
  Auth: AuthStackParamList;
  MainTab: undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type AppTabParamList = {
  HomeTab: HomeTabStackParamList;
  ClipsTab: ClipsTabStackParamList;
  Profile: undefined;
  BusinessDevelopmentTab: BusinessDevelopmentTabStackParamList;
  DummyStack4: undefined;
  Chat: ChatTabStackParamList;
};

export type HomeTabStackParamList = {
  Home: undefined;
  Notifications: undefined;
  Earnings: undefined;
  /** Someone's profile, opened from the search; the name shows while it loads */
  AccountProfile: { id: number; name?: string };
  /** The chat with someone, opened from their profile */
  ChatDetail: { id: number; name?: string; photo?: string | null };
  /** Someone's followers or the accounts they follow */
  FollowList: FollowListParams;
};

export type ChatTabStackParamList = {
  Messages: undefined;
  Notifications: undefined;
  AccountProfile: { id: number; name?: string };
  FollowList: FollowListParams;
  NewChat: undefined;
  ChatDetail: { id: number; name?: string; photo?: string | null };
};

export type BusinessDevelopmentTabStackParamList = {
  BusinessDevelopment: undefined;
  Notifications: undefined;
  AccountProfile: { id: number; name?: string };
  ChatDetail: { id: number; name?: string; photo?: string | null };
  FollowList: FollowListParams;
};

export type ProfileTabStackParamList = {
  UserProfile: undefined;
  Notifications: undefined;
  PrivacyPolicy: undefined;
  HelpCenter: undefined;
  EditProfile: undefined;
  //
  FollowList: FollowListParams;
  FollowRequests: undefined;
  AccountProfile: { id: number; name?: string };
  /** The chat with someone, opened from their profile */
  ChatDetail: { id: number; name?: string; photo?: string | null };
  // The admin section, for staff and admin accounts
  AdminDashboard: undefined;
  AdminUsers: undefined;
  AdminUser: { id: number; name?: string };
  AdminReports: undefined;
  AdminAds: undefined;
  AdminWithdrawals: undefined;
};

/**
 * This is a list of all the route names that will exit the app if the back button
 * is pressed while in that screen. Only affects Android.
 */
const exitRoutes = Config.exitRoutes;

export type AppStackScreenProps<T extends keyof AppStackParamList> =
  StackScreenProps<AppStackParamList, T>;

export type AuthStackScreenProps<T extends keyof AuthStackParamList> =
  StackScreenProps<AuthStackParamList, T>;

export type ClipsTabStackParamList = {
  Clips: undefined;
  Notifications: undefined;
  CreatePost: undefined;
  CreateStory: undefined;
  LikeHistory: undefined;
  Earnings: undefined;
  /** Someone's profile, opened from a post or a comment; the name shows while it loads */
  AccountProfile: { id: number; name?: string };
  /** The chat with someone, opened from their profile */
  ChatDetail: { id: number; name?: string; photo?: string | null };
  FollowList: FollowListParams;
};

export type ClipsTabStackScreenProps<T extends keyof ClipsTabStackParamList> =
  StackScreenProps<ClipsTabStackParamList, T>;

export type HomeTabStackScreenProps<T extends keyof HomeTabStackParamList> =
  StackScreenProps<HomeTabStackParamList, T>;

export type ChatTabStackScreenProps<T extends keyof ChatTabStackParamList> =
  StackScreenProps<ChatTabStackParamList, T>;

export type BusinessDevelopmentTabStackScreenProps<
  T extends keyof BusinessDevelopmentTabStackParamList,
> = StackScreenProps<BusinessDevelopmentTabStackParamList, T>;

export type ProfileTabStackScreenProps<
  T extends keyof ProfileTabStackParamList,
> = StackScreenProps<ProfileTabStackParamList, T>;

type TabItem = {
  icon: React.ComponentProps<typeof FontAwesome>["name"];
  label: string;
};

const TAB_ITEMS: Record<string, TabItem> = {
  HomeTab: { icon: "home", label: "Home" },
  ClipsTab: { icon: "play-circle", label: "Clips" },
  BusinessDevelopmentTab: { icon: "briefcase", label: "Business" },
  Chat: { icon: "comments", label: "Chat" },
  Profile: { icon: "user", label: "Profile" },
};

/** The Profile tab's icon: the user's own photo, with a ring that turns red while the tab is open */
const ProfileTabIcon = observer(function ProfileTabIcon({ focused }: { focused: boolean }) {
  const {
    userProfile: { profile },
  } = useStores();

  return (
    <View style={[$tabIcon, focused && $tabIconActive]}>
      <Image
        source={profile?.profile_picture ? { uri: profile.profile_picture } : designProfile}
        style={[$tabPhoto, focused && $tabPhotoActive]}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
    </View>
  );
});

const Tab = createBottomTabNavigator<AppTabParamList>();

const Stack = createNativeStackNavigator<AppStackParamList>();

/** Every page of the tabs, in a column of the width that suits it when the window is wide */
const columnLayout = ({ route, children }: { route: { name: string }; children: React.ReactElement }) => (
  <WebColumn routeName={route.name}>{children}</WebColumn>
);

const authLayout = ({ children }: { children: React.ReactElement }) => <WebAuthCard>{children}</WebAuthCard>;

const MainTab = () => {
  const insets = useSafeAreaInsets();
  const { isWide } = useWebLayout();
  // How many people wrote something not yet read, shown on the Chat tab
  const chatPeople = useUnreadChats();

  return (
    // White behind the tab bar, so its rounded top corners do not show the theme background
    <View style={$tabWrapper}>
      <Tab.Navigator
        tabBar={isWide ? (props) => <WebSideMenu {...props} chatPeople={chatPeople} /> : undefined}
        screenOptions={({ route }) => {
          const item = TAB_ITEMS[route.name];
          return {
            headerShown: false,
            tabBarPosition: isWide ? "left" : "bottom",
            tabBarLabel: item.label,
            tabBarActiveTintColor: colors.white,
            tabBarInactiveTintColor: "rgba(255, 255, 255, 0.7)",
            tabBarLabelStyle: $tabLabel,
            // The open tab gets a white pill behind its icon
            tabBarIcon: ({ focused, color }) =>
              route.name === "Profile" ? (
                <ProfileTabIcon focused={focused} />
              ) : (
                <View style={[$tabIcon, focused && $tabIconActive]}>
                  <FontAwesome
                    name={item.icon}
                    size={18}
                    color={focused ? colors.theme : color}
                  />
                </View>
              ),
            tabBarStyle: {
              ...$tabBar,
              height: 70 + insets.bottom,
              paddingBottom: insets.bottom + 8,
            },
            tabBarBadge:
              route.name === "Chat" && chatPeople > 0 ? (chatPeople > 9 ? "9+" : chatPeople) : undefined,
            tabBarBadgeStyle: $tabBadge,
            // Leaving a tab closes any page opened inside it, so tapping a tab always opens its main page.
            // Tapping the tab you are on does the same.
            popToTopOnBlur: true,
          };
        }}
        initialRouteName={"HomeTab"}
      >
        <Tab.Screen name="HomeTab" component={HomeTabStack} />
        <Tab.Screen name="ClipsTab" component={ClipsTabStack} />
        {/* <Tab.Screen name="TodaysSpecial" component={DummyStack} /> */}
        <Tab.Screen
          name="BusinessDevelopmentTab"
          component={BusinessDevelopmentTabStack}
        />
        <Tab.Screen name="Chat" component={ChatTabStack} />
        <Tab.Screen name="Profile" component={ProfileTabStack} />
      </Tab.Navigator>
    </View>
  );
};

const $tabWrapper: ViewStyle = {
  flex: 1,
  backgroundColor: colors.white,
};

const $tabBar: ViewStyle = {
  backgroundColor: colors.theme,
  borderTopWidth: 0,
  borderTopLeftRadius: 22,
  borderTopRightRadius: 22,
  paddingTop: 8,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: -4 },
  shadowOpacity: 0.2,
  shadowRadius: 8,
  elevation: 10,
};

const $tabBadge = {
  backgroundColor: colors.white,
  color: colors.theme,
  fontSize: 11,
  fontWeight: "700",
  minWidth: 18,
  height: 18,
  lineHeight: 17,
  borderRadius: 9,
  // Keeps it a clear circle on the open tab's white pill too
  borderWidth: 1.5,
  borderColor: colors.theme,
  top: 0,
} as const;

const $tabIcon: ViewStyle = {
  width: 54,
  height: 30,
  borderRadius: 15,
  alignItems: "center",
  justifyContent: "center",
};

const $tabIconActive: ViewStyle = {
  backgroundColor: colors.white,
};

const $tabPhoto: ImageStyle = {
  width: 26,
  height: 26,
  borderRadius: 13,
  borderWidth: 2,
  borderColor: "rgba(255, 255, 255, 0.7)",
};

const $tabPhotoActive: ImageStyle = {
  borderColor: colors.theme,
};

const $tabLabel = {
  fontFamily: typography.primary.medium,
  fontSize: 11,
  marginTop: 2,
};

const ClipsStack = createNativeStackNavigator<ClipsTabStackParamList>();

const ClipsTabStack = () => {
  return (
    <ClipsStack.Navigator screenLayout={columnLayout} screenOptions={{ headerShown: false }} initialRouteName={"Clips"}>
      <ClipsStack.Screen name="Clips" component={ClipsScreen} />
      <ClipsStack.Screen name="Notifications" component={NotificationsScreen} />
      <ClipsStack.Screen name="CreatePost" component={CreatePostScreen} />
      <ClipsStack.Screen name="CreateStory" component={CreateStoryScreen} />
      <ClipsStack.Screen name="LikeHistory" component={LikeHistoryScreen} />
      <ClipsStack.Screen name="Earnings" component={EarningsScreen as any} />
      <ClipsStack.Screen name="AccountProfile" component={AccountProfileScreen as any} />
      <ClipsStack.Screen name="ChatDetail" component={ChatScreen as any} />
      <ClipsStack.Screen name="FollowList" component={FollowListScreen as any} />
    </ClipsStack.Navigator>
  );
};

const HomeStack = createNativeStackNavigator<HomeTabStackParamList>();

const HomeTabStack = () => {
  return (
    <HomeStack.Navigator
      screenLayout={columnLayout}
      screenOptions={{ headerShown: false }}
      initialRouteName={"Home"}
    >
      <HomeStack.Screen name="Home" component={HomeScreen} />
      <HomeStack.Screen name="Notifications" component={NotificationsScreen} />
      <HomeStack.Screen name="Earnings" component={EarningsScreen} />
      <HomeStack.Screen name="AccountProfile" component={AccountProfileScreen} />
      <HomeStack.Screen name="ChatDetail" component={ChatScreen as any} />
      <HomeStack.Screen name="FollowList" component={FollowListScreen} />
    </HomeStack.Navigator>
  );
};

const ChatStack = createNativeStackNavigator<ChatTabStackParamList>();

const ChatTabStack = () => {
  return (
    <ChatStack.Navigator
      screenLayout={columnLayout}
      screenOptions={{ headerShown: false }}
      initialRouteName={"Messages"}
    >
      <ChatStack.Screen name="Messages" component={MessagesScreen} />
      <ChatStack.Screen name="Notifications" component={NotificationsScreen} />
      <ChatStack.Screen name="AccountProfile" component={AccountProfileScreen as any} />
      <ChatStack.Screen name="FollowList" component={FollowListScreen as any} />
      <ChatStack.Screen name="NewChat" component={NewChatScreen} />
      <ChatStack.Screen name="ChatDetail" component={ChatScreen} />
    </ChatStack.Navigator>
  );
};

function DummyStack() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text text={"In Development"} />
    </View>
  );
}

const BusinessDevelopmentStack =
  createNativeStackNavigator<BusinessDevelopmentTabStackParamList>();

function BusinessDevelopmentTabStack() {
  return (
    <BusinessDevelopmentStack.Navigator
      screenLayout={columnLayout}
      screenOptions={{ headerShown: false }}
      initialRouteName={"BusinessDevelopment"}
    >
      <BusinessDevelopmentStack.Screen
        name="BusinessDevelopment"
        component={BusinessDevelopmentScreen}
      />
      <BusinessDevelopmentStack.Screen name="Notifications" component={NotificationsScreen} />
      <BusinessDevelopmentStack.Screen name="AccountProfile" component={AccountProfileScreen as any} />
      <BusinessDevelopmentStack.Screen name="ChatDetail" component={ChatScreen as any} />
      <BusinessDevelopmentStack.Screen name="FollowList" component={FollowListScreen as any} />
    </BusinessDevelopmentStack.Navigator>
  );
}

const ProfileStack = createNativeStackNavigator<ProfileTabStackParamList>();

const ProfileTabStack = () => {
  return (
    <ProfileStack.Navigator
      screenLayout={columnLayout}
      screenOptions={{ headerShown: false }}
      initialRouteName={"UserProfile"}
    >
      <ProfileStack.Screen name="UserProfile" component={UserProfileScreen} />
      <ProfileStack.Screen name="Notifications" component={NotificationsScreen} />
      <ProfileStack.Screen name="EditProfile" component={EditProfileScreen} />
      <ProfileStack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
      />
      <ProfileStack.Screen name="HelpCenter" component={HelpCenterScreen} />
      <ProfileStack.Screen name="FollowList" component={FollowListScreen} />
      <ProfileStack.Screen name="FollowRequests" component={FollowRequestsScreen} />
      <ProfileStack.Screen name="AccountProfile" component={AccountProfileScreen as any} />
      <ProfileStack.Screen name="ChatDetail" component={ChatScreen as any} />
      <ProfileStack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <ProfileStack.Screen name="AdminUsers" component={AdminUsersScreen} />
      <ProfileStack.Screen name="AdminUser" component={AdminUserScreen} />
      <ProfileStack.Screen name="AdminReports" component={AdminReportsScreen} />
      <ProfileStack.Screen name="AdminAds" component={AdminAdsScreen} />
      <ProfileStack.Screen name="AdminWithdrawals" component={AdminWithdrawalsScreen} />
    </ProfileStack.Navigator>
  );
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();

const AuthenticationStack = () => {
  return (
    <AuthStack.Navigator
      screenLayout={authLayout}
      screenOptions={{ headerShown: false }}
      initialRouteName={"Login"}
    >
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
      <AuthStack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
      />
    </AuthStack.Navigator>
  );
};

const AppMainStack = createNativeStackNavigator<AppStackParamList>();

const AppStack = observer(function AppStack() {
  const {
    auth: {
      loadAuthToken,
      verifySession,
      signOutIfNotRemembered,
      isAuthenticated,
    },
    userProfile: { getUserProfile, user },
  } = useStores();

  const isAppJustOpened = useRef(true);
  const userId = user.id;

  // Others see you online in their chats while the app is open
  usePresence(isAuthenticated);

  // Pushes for this account come to this phone while it is signed in here (sign-outs are in the Auth store)
  useEffect(() => {
    if (isAuthenticated && userId) pushSignIn(userId);
  }, [isAuthenticated, userId]);

  // A tapped push opens what it is about; one tapped while signed out waits for the sign-in
  useEffect(() => {
    if (!isAuthenticated) return;
    setPushHandlers({ open: openFromPush, isOnScreen: isOpenFromPush });
    return () => setPushHandlers(null);
  }, [isAuthenticated]);

  useEffect(() => {
    const fetchData = async () => {
      if (isAppJustOpened.current) {
        isAppJustOpened.current = false;
        // "Remember me" off: the login from last time is dropped. The sign-out re-runs this effect.
        if (await signOutIfNotRemembered()) return;
      }
      if (!isAuthenticated) await loadAuthToken();
      else {
        // Sign out if the server no longer accepts the saved login
        await verifySession();
        await getUserProfile();
      }
    };
    fetchData();
    return () => {};
  }, [isAuthenticated]);

  console.log("Version Details: ", getVersionDetails());
  console.log("isAuthenticated: ", isAuthenticated);

  return (
    <AppMainStack.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName={isAuthenticated ? "MainTab" : "Auth"}
    >
      {!isAuthenticated ? (
        <AppMainStack.Screen name="Auth" component={AuthenticationStack} />
      ) : (
        <>
          <AppMainStack.Screen name="MainTab" component={MainTab} />
        </>
      )}
    </AppMainStack.Navigator>
  );
});

/** Opens the chat a message push is about, or the Notifications page for the rest */
function openFromPush(data: PushData) {
  if (!navigationRef.isReady()) return;
  const navigation = navigationRef as any;
  if (data.kind === "message" && data.conversation_id) {
    // "initial: false" keeps the chat list under the chat, so Back goes there
    navigation.navigate("MainTab", {
      screen: "Chat",
      params: { screen: "ChatDetail", initial: false, params: { id: Number(data.conversation_id), name: data.name } },
    });
  } else if (data.kind) {
    navigation.navigate("MainTab", {
      screen: "HomeTab",
      params: { screen: "Notifications", initial: false },
    });
  }
}

/** True when a message push is for the chat that is open now */
function isOpenFromPush(data: PushData) {
  if (data.kind !== "message" || !navigationRef.isReady()) return false;
  const route = navigationRef.getCurrentRoute() as { name: string; params?: any } | undefined;
  return route?.name === "ChatDetail" && Number(route.params?.id) === Number(data.conversation_id);
}

/** Pages reached from several tabs have the same address inside each */
const sharedPages = {
  Notifications: "notifications",
  AccountProfile: { path: "people/:id", parse: { id: Number } },
  ChatDetail: { path: "chats/:id", parse: { id: Number } },
  FollowList: { path: "people/:id/:which", parse: { id: Number } },
};

/** In a browser every page has its own address, so the back button, reloading and links all work */
const webLinking: LinkingOptions<any> = {
  prefixes: [],
  config: {
    screens: {
      Auth: {
        screens: { Welcome: "welcome", Login: "login", Register: "register", ForgotPassword: "forgot-password" },
      },
      MainTab: {
        path: "",
        screens: {
          HomeTab: {
            path: "",
            initialRouteName: "Home",
            screens: { Home: "", Earnings: "earnings", ...sharedPages },
          },
          ClipsTab: {
            path: "clips",
            initialRouteName: "Clips",
            screens: {
              Clips: "",
              CreatePost: "new",
              CreateStory: "new-story",
              LikeHistory: "likes",
              Earnings: "earnings",
              ...sharedPages,
            },
          },
          BusinessDevelopmentTab: {
            path: "business",
            initialRouteName: "BusinessDevelopment",
            screens: { BusinessDevelopment: "", ...sharedPages },
          },
          Chat: {
            path: "chat",
            initialRouteName: "Messages",
            screens: { Messages: "", NewChat: "new", ...sharedPages },
          },
          Profile: {
            path: "profile",
            initialRouteName: "UserProfile",
            screens: {
              UserProfile: "",
              EditProfile: "edit",
              PrivacyPolicy: "privacy",
              HelpCenter: "help",
              FollowRequests: "requests",
              AdminDashboard: "admin",
              AdminUsers: "admin/users",
              AdminUser: { path: "admin/users/:id", parse: { id: Number } },
              AdminReports: "admin/reports",
              AdminAds: "admin/ads",
              AdminWithdrawals: "admin/withdrawals",
              ...sharedPages,
            },
          },
        },
      },
    },
  },
  // Names and photos passed between pages stay out of the address; each page loads them itself
  getPathFromState: (state, options) => getPathFromState(state, options).split("?")[0],
};

const PAGE_TITLES: Record<string, string> = {
  HomeTab: "Home",
  ClipsTab: "Clips",
  BusinessDevelopmentTab: "Business",
  Chat: "Chat",
  Profile: "Profile",
  Home: "Home",
  Clips: "Clips",
  CreatePost: "New post",
  CreateStory: "New story",
  LikeHistory: "Likes",
  Earnings: "Earnings",
  Notifications: "Notifications",
  BusinessDevelopment: "Business",
  Messages: "Chat",
  NewChat: "New chat",
  ChatDetail: "Chat",
  AccountProfile: "Profile",
  FollowList: "People",
  UserProfile: "Profile",
  EditProfile: "Edit profile",
  PrivacyPolicy: "Privacy policy",
  HelpCenter: "Help center",
  FollowRequests: "Follow requests",
  AdminDashboard: "Admin",
  AdminUsers: "Admin users",
  AdminUser: "Admin user",
  AdminReports: "Admin reports",
  AdminAds: "Admin ads",
  AdminWithdrawals: "Admin withdrawals",
  Login: "Log in",
  Register: "Sign up",
  ForgotPassword: "Forgot password",
};

const webTitle = {
  formatter: (_options: unknown, route: { name: string } | undefined) => {
    const title = route ? PAGE_TITLES[route.name] : undefined;
    return title ? `${title} · Liveler` : "Liveler";
  },
};

interface NavigationProps extends Partial<
  React.ComponentProps<typeof NavigationContainer>
> {}

export const AppNavigator = observer(function AppNavigator(
  props: NavigationProps,
) {
  const colorScheme = useColorScheme();

  useBackButtonHandler((routeName) => exitRoutes.includes(routeName));

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={colorScheme === "dark" ? DarkTheme : DefaultTheme}
      linking={isWeb ? webLinking : undefined}
      documentTitle={webTitle}
      {...props}
    >
      <AppStack />
    </NavigationContainer>
  );
});
