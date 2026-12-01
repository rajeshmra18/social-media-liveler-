import { Dimensions, Image, PixelRatio, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import React from 'react'
import {
  exitFullScreenIcon,
  fullScreenIcon,
  pauseIcon,
  playIcon,
  resetIcon,
  volumeOffIcon,
  volumeUpIcon
} from '../../../assets/icons_';
import { PLAYER_STATES } from './PlayerStates';

interface ActionButtonProps {
  onPress: () => void;
}

export const ActionButton = ({ onPress, children }: ActionButtonProps & { children: React.ReactNode }) => (
  <TouchableOpacity style={Styles.actionButton} onPress={onPress}>
    {children}
  </TouchableOpacity>
);

interface PlayPauseReplayActionButtonProps {
  playerState: number;
  onPress: () => void;
}

export const PlayPauseReplayActionButton = (props: PlayPauseReplayActionButtonProps) => {
  const { playerState } = props
  return (
    <ActionButton {...props}>
      <Image
        source={
          playerState === PLAYER_STATES.PLAYING ? pauseIcon
            : playerState === PLAYER_STATES.PAUSED ? playIcon
              : resetIcon
        }
        style={Styles.icon}
      />
    </ActionButton>
  )
}

interface AudioControlActionButtonProps {
  isMuted: boolean;
  onPress: () => void;
}

export const AudioControlActionButton = (props: AudioControlActionButtonProps) => {
  const { isMuted } = props
  return (
    <ActionButton {...props}>
      <Image
        source={isMuted ? volumeOffIcon : volumeUpIcon}
        style={Styles.icon}
      />
    </ActionButton>
  )
}

interface ScreenModeControlActionButtonProps {
  isFullScreen: boolean;
  onPress: () => void;
}

export const ScreenModeControlActionButton = (props: ScreenModeControlActionButtonProps) => {
  const { isFullScreen } = props
  return (
    <ActionButton {...props}>
      <Image
        source={!isFullScreen ? fullScreenIcon : exitFullScreenIcon}
        style={Styles.icon}
      />
    </ActionButton>
  )
}

// Sized for a phone, however wide the browser window is
const width = Math.min(Dimensions.get('window').width, 430);

const Styles = StyleSheet.create({
  actionButton: {
    margin: 1,
  },
  icon: {
    margin: 2,
    width: PixelRatio.roundToNearestPixel((width * 8) / 100),
    height: PixelRatio.roundToNearestPixel((width * 8) / 100),
    color: "white"
  },
});
