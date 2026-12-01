import React, { useEffect, useState } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useVideoPlayer, VideoPlayerStatus, VideoView } from 'expo-video';
import { PLAYER_STATES } from './PlayerStates';
import { VideoController } from './VideoController';

interface VideoPlayerProps {
  source: { uri: string };
}

type videoSizeType = {
  height: number;
  width: number;
  orientation: "portrait" | "landscape";
}

export const VideoPlayer: React.FC<VideoPlayerProps> = (_props) => {

  const {
    source,
  } = _props;

  const { width } = useWindowDimensions();
  const sliderWidth = PixelRatio.roundToNearestPixel((width * 60) / 100)

  const [showSlider, setShowSlider] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [dimensions, setDimensions] = useState<videoSizeType>({ width: 0, height: 0, orientation: "portrait" });
  const [isPaused, setIsPaused] = useState<boolean>(true)
  const [isMuted, setIsMuted] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [playerState, setPlayerState] = useState<number>(PLAYER_STATES.PAUSED);

  useEffect(() => {
    if (
      !isLoading
      && !isPaused
      && showSlider
      && playerState !== PLAYER_STATES.ENDED
    ) {
      let timeoutId = setTimeout(() => {
        setShowSlider(false);
      }, 5000);

      return () => clearTimeout(timeoutId);
    }
    return () => { }
  }, [isPaused, showSlider]);

  useEffect(() => {
    currentPosition.value = ((currentTime / duration) * sliderWidth);
  }, [currentTime]);

  const currentPosition = useSharedValue(0);
  const videoPlayer = useVideoPlayer(source.uri, (player) => {
    player.timeUpdateEventInterval = 0.25;
  });

  // expo-video is driven by the player object instead of <Video paused muted /> props
  useEffect(() => {
    if (isPaused) videoPlayer.pause();
    else videoPlayer.play();
  }, [isPaused]);

  useEffect(() => {
    videoPlayer.muted = isMuted;
  }, [isMuted]);

  const onSeek = (seek: number) => {
    setCurrentTime(seek)
    setCurrentPosition(seek)
    videoPlayer.currentTime = seek;
  };

  const setCurrentPosition = (currentTime: number) => {
    if (duration && duration !== 0 && !isNaN(currentTime)) {
      currentPosition.value = (currentTime / duration) * sliderWidth;
    }
  };

  const setCurrentTimeFromPosition = (currentPosition: number) => {
    setCurrentTime((currentPosition * duration) / sliderWidth);
  };

  const onSliderValueChange = ({ currentPosition }: { currentPosition: number; }) => {
    if (duration && duration !== 0 && currentPosition) {
      onSeek(currentPosition)
      setCurrentTimeFromPosition(currentPosition);
    }
  }

  const onProgress = ({ currentTime }: { currentTime: number }) => {
    if (!isLoading && currentTime > 0) {
      setCurrentTime(currentTime)
      setCurrentPosition(currentTime)
    }
  }

  const onLoad = ({ duration, naturalSize }: {
    duration: number,
    naturalSize: videoSizeType,
  }) => {
    setDimensions(naturalSize);
    console.log("Duration:", duration);
    setDuration(duration)
  };

  const onEnd = () => {
    setCurrentTime(duration);
    setCurrentPosition(duration);
    setPlayerState(PLAYER_STATES.ENDED)
    setShowSlider(true);
  };

  const onPlayPauseReplayAction = () => {
    setIsPaused(prev => !prev);
    switch (playerState) {
      case PLAYER_STATES.PLAYING:
        setPlayerState(PLAYER_STATES.PAUSED);
        break;
      case PLAYER_STATES.PAUSED:
        setPlayerState(PLAYER_STATES.PLAYING);
        break;
      case PLAYER_STATES.ENDED:
        setPlayerState(PLAYER_STATES.PAUSED);
        onSeek(0);
        break;
      default:
        break;
    }
  };

  const onMuteUnMuteAction = () => setIsMuted(prev => !prev);

  useEffect(() => {
    // The spinner follows the status: the player goes back to 'loading' each time it buffers
    const followStatus = (status: VideoPlayerStatus) => {
      setIsLoading(status === 'loading');
      // 'sourceLoad' may have fired before these listeners were attached
      if (status === 'readyToPlay' && videoPlayer.duration > 0) setDuration(videoPlayer.duration);
    };
    // 'idle' is the moment before it starts loading, so the spinner stays on
    if (videoPlayer.status !== 'idle') followStatus(videoPlayer.status);
    const subscriptions = [
      videoPlayer.addListener('statusChange', ({ status }) => followStatus(status)),
      videoPlayer.addListener('sourceLoad', ({ duration, availableVideoTracks }) => {
        const size = availableVideoTracks[0]?.size ?? { width: 0, height: 0 };
        onLoad({
          duration,
          naturalSize: {
            ...size,
            orientation: size.width > size.height ? "landscape" : "portrait",
          },
        });
      }),
      videoPlayer.addListener('timeUpdate', ({ currentTime }) => onProgress({ currentTime })),
      videoPlayer.addListener('playToEnd', onEnd),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [videoPlayer, isLoading, duration]);

  const currentTimeText = new Date(currentTime * 1000).toISOString().slice(14, 19);
  const currentduration = new Date(duration * 1000).toISOString().slice(14, 19);

  return (
    <GestureHandlerRootView>
      <VideoController
        currentPosition={currentPosition}
        isLoading={isLoading}
        isPaused={isPaused}
        setIsPaused={setIsPaused}
        isMuted={isMuted}
        duration={currentduration}
        currentTimeText={currentTimeText}
        onMuteUnMuteAction={onMuteUnMuteAction}
        playerState={playerState}
        setPlayerState={setPlayerState}
        onPlayPauseReplayAction={onPlayPauseReplayAction}
        onSliderValueChange={onSliderValueChange}
      >
        <VideoView
          player={videoPlayer}
          nativeControls={false}
          style={Styles.video}
          contentFit={"contain"}
        />
      </VideoController>
    </GestureHandlerRootView>
  );
};

const Styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: "black",
    width: "100%",
  },
  video: {
    width: '100%',
    height: '100%',
  },
  activityIndicatorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  controllerContainer: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    margin: 1,
    bottom: 0,
    left: 0,
    right: 0,
  },
  currentTimeText: {
    position: 'absolute',
    right: 0,
    top: 0,
    color: 'white',
    fontSize: 20,
    padding: 5,
  },
});
