import React, { memo, useEffect, useRef, useState } from "react";
import { Pressable, TextStyle, View, ViewStyle } from "react-native";
import { Image, ImageStyle } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ApiAd, adRatio, adsApi, formatUsd, mediaUrl } from "../../api/api";
import { colors, typography } from "../../theme";
import { Text } from "../Text";
import { PlayingVideo } from "./PostVideo";

export interface AdCardProps {
  ad: ApiAd;
  /** True for the one video that is on screen right now */
  isActive: boolean;
  /** The server paid for this view */
  onRewarded: (balance: string, today: string) => void;
}

/**
 * An ad between the clips. Only the time it really plays on screen counts: the clock starts on the server
 * when it starts playing and stops if it scrolls away, so a view is only claimed once it has lasted.
 */
export const AdCard = memo(function AdCard({
  ad,
  isActive,
  onRewarded,
}: AdCardProps) {
  const [muted, setMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [earned, setEarned] = useState("");
  const isFinished = useRef(false);
  const counting = isActive && isPlaying;

  useEffect(() => {
    if (!isActive) setIsPlaying(false);
  }, [isActive]);

  useEffect(() => {
    if (!counting || isFinished.current) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = async () => {
      const started = await adsApi.watch(ad.id);
      if (stopped || !started.ok) return;
      // A moment extra, so the answer never arrives just before the server's clock has run out
      timer = setTimeout(
        async () => {
          isFinished.current = true;
          const result = await adsApi.watched(ad.id);
          if (result.ok && result.data.rewarded) {
            setEarned(result.data.earned);
            onRewarded(result.data.balance, result.data.today);
          }
        },
        started.data.seconds * 1000 + 300,
      );
    };
    watch();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [counting, ad.id, onRewarded]);

  const cover = mediaUrl(ad.poster ?? ad.thumbnail) ?? undefined;

  return (
    <View style={$card} accessibilityLabel={`Sponsored: ${ad.title}`}>
      <View style={$header}>
        <View style={$sponsored}>
          <Text text="Sponsored" style={$sponsoredText} />
        </View>
        <Text text={ad.title} style={$title} numberOfLines={1} />
      </View>
      <View style={[$frame, { aspectRatio: adRatio(ad) }]}>
        {isActive ? (
          <PlayingVideo
            uri={mediaUrl(ad.media) ?? ""}
            poster={cover}
            muted={muted}
            onPlayingChange={setIsPlaying}
          />
        ) : cover ? (
          <Image
            source={{ uri: cover }}
            style={$cover}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : null}
        {isActive && (
          <Pressable
            onPress={() => setMuted((current) => !current)}
            hitSlop={10}
            accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"}
            style={({ pressed }) => [$sound, pressed && { opacity: 0.7 }]}
          >
            <Ionicons
              name={muted ? "volume-mute" : "volume-high"}
              size={15}
              color={colors.white}
            />
          </Pressable>
        )}
        {!!earned && (
          <View style={$earned}>
            <Ionicons name="wallet" size={13} color={colors.white} />
            <Text text={`+${formatUsd(earned)} earned`} style={$earnedText} />
          </View>
        )}
      </View>
    </View>
  );
});

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 20,
  padding: 12,
  marginBottom: 16,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  marginBottom: 10,
};

const $sponsored: ViewStyle = {
  backgroundColor: colors.design.cardPink,
  borderRadius: 8,
  paddingHorizontal: 8,
  paddingVertical: 3,
};

const $sponsoredText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: colors.theme,
};

const $title: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
};

const $frame: ViewStyle = {
  borderRadius: 16,
  overflow: "hidden",
  backgroundColor: "#16161A",
};

const $cover: ImageStyle = {
  width: "100%",
  height: "100%",
};

const $sound: ViewStyle = {
  position: "absolute",
  right: 10,
  bottom: 10,
  width: 30,
  height: 30,
  borderRadius: 15,
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  alignItems: "center",
  justifyContent: "center",
};

const $earned: ViewStyle = {
  position: "absolute",
  left: 10,
  top: 10,
  flexDirection: "row",
  alignItems: "center",
  gap: 5,
  backgroundColor: colors.theme,
  borderRadius: 12,
  paddingHorizontal: 10,
  paddingVertical: 5,
};

const $earnedText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 12,
  lineHeight: 16,
  color: colors.white,
};
