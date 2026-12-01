import React, { useEffect, useState } from 'react';
import { ActivityIndicator, PixelRatio, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SharedValue } from 'react-native-reanimated';
import { Slider } from '../Slider/Slider';
import { PLAYER_STATES } from './PlayerStates';
import { AudioControlActionButton, PlayPauseReplayActionButton, ScreenModeControlActionButton } from './CustomButtons';
import Modal from "react-native-modal";

interface VideoControllerProps {
  currentPosition: SharedValue<number>
  isLoading: boolean;
  isPaused: boolean;
  setIsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  isMuted: boolean;
  children: React.JSX.Element | React.JSX.Element[];
  duration: string;
  currentTimeText: string;
  onMuteUnMuteAction: () => void;
  playerState: number;
  setPlayerState: React.Dispatch<React.SetStateAction<number>>;
  onPlayPauseReplayAction: () => void;
  onSliderValueChange: ({ currentPosition }: { currentPosition: number; }) => void;
}

interface ControllerProps {
  isFullScreen: boolean;
  screenModeChange: () => void;
}

interface FullScreenProps {
  isFullScreen: boolean;
  setIsFullScreen: React.Dispatch<React.SetStateAction<boolean>>;
  screenModeChange: () => void
}

const Controller = (_props: VideoControllerProps & ControllerProps) => {
  const {
    currentPosition,
    isLoading,
    isPaused,
    setIsPaused,
    isMuted,
    children,
    duration,
    currentTimeText,
    onMuteUnMuteAction,
    playerState,
    onPlayPauseReplayAction,
    onSliderValueChange,
    isFullScreen,
    screenModeChange
  } = _props;

  const { width } = useWindowDimensions();
  const sliderWidth = PixelRatio.roundToNearestPixel((width * 65) / 100)

  const [showSlider, setShowSlider] = useState<boolean>(false);

  useEffect(() => {
    if (!isPaused && showSlider && playerState !== PLAYER_STATES.ENDED) {
      let timeoutId = setTimeout(() => {
        setShowSlider(false);
      }, 5000);

      return () => clearTimeout(timeoutId);
    }
    return () => {}
  }, [isPaused, showSlider]);

  useEffect(() => {
    if (playerState === PLAYER_STATES.ENDED) setShowSlider(true);
    return () => { };
  }, [playerState]);

  const onVideoPress = () => {
    if (playerState === PLAYER_STATES.ENDED) setShowSlider(true);
    else setShowSlider(prev => !prev);
  };

  return (
    <Pressable
      style={Styles.container}
      onPress={onVideoPress}
    >
      {children}
      {isLoading ? (
        <View style={Styles.activityIndicatorContainer}>
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      ) : null}
      {showSlider || isLoading ? (
        <>
          <View style={Styles.controllerContainer}>
            <PlayPauseReplayActionButton
              playerState={playerState}
              onPress={onPlayPauseReplayAction}
            />
            <Slider
              sliderWidth={sliderWidth}
              onValueChange={onSliderValueChange}
              currentPosition={currentPosition}
              sliderFrontColor={'red'}
              sliderBackColor={"#ffffff"}
              thumbColor={'black'}
              thumbBorderColor={'red'}
              currentTime={currentTimeText}
            />
            <View style={{ flexDirection: "row" }}>
              <AudioControlActionButton
                isMuted={isMuted}
                onPress={onMuteUnMuteAction}
              />
              <ScreenModeControlActionButton
                isFullScreen={isFullScreen}
                onPress={screenModeChange}
              />
            </View>
          </View>
          <Text style={Styles.currentTimeText}>{`${currentTimeText}/${duration || "00:00"}`}</Text>
        </>
      ) : null}
    </Pressable>
  );
}

const FullScreen = (_props: FullScreenProps & VideoControllerProps) => {
  const {
    isFullScreen,
    setIsFullScreen,
    screenModeChange
  } = _props;

  return (
    <>
      <Modal
        isVisible={isFullScreen}
        backdropOpacity={1}
        animationIn={"zoomIn"}
        animationOut={"zoomOut"}
        animationInTiming={600}
        animationOutTiming={600}
        backdropTransitionInTiming={600}
        backdropTransitionOutTiming={600}
        style={{ margin: 0 }}
        onBackdropPress={() => setIsFullScreen(false)}
        onSwipeComplete={() => setIsFullScreen(false)}
      >
        <Controller {..._props} isFullScreen={true} screenModeChange={screenModeChange} />
      </Modal>
    </>
  );
}

export const VideoController = (_props: VideoControllerProps) => {
  const {
    playerState,
    setPlayerState,
  } = _props;

  const [isFullScreen, setIsFullScreen] = useState(false);

  const screenModeChange = () => {
    setIsFullScreen(prev => !prev)
    switch (playerState) {
      case PLAYER_STATES.PLAYING:
        setPlayerState(PLAYER_STATES.PLAYING);
        break;
      case PLAYER_STATES.PAUSED:
        setPlayerState(PLAYER_STATES.PAUSED);
        break;
      case PLAYER_STATES.ENDED:
        setPlayerState(PLAYER_STATES.PLAYING);
        break;
      default:
        break;
    }
  }

  return isFullScreen ? (
    <FullScreen
      {..._props}
      isFullScreen={isFullScreen}
      setIsFullScreen={setIsFullScreen}
      screenModeChange={screenModeChange}
    />
  ) : (
    <Controller
      {..._props}
      isFullScreen={isFullScreen}
      screenModeChange={screenModeChange}
    />
  )
}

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
    color: "#ffffff",
    fontSize: 20,
    padding: 5,
  },
});
