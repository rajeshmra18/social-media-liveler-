import React, { useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Image,
  Dimensions,
  ImageBackground,
} from 'react-native';
import {
  TapGestureHandler,
  GestureHandlerRootView,
  TouchableWithoutFeedback,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme';

const AnimatedImage = Animated.createAnimatedComponent(Image);

interface AnimatedProps {
  size?: number;
  isLiked: boolean;
  onPress: () => Promise<boolean>;
}

const likeIcon = require(`./isLiked.png`);
const notLikeIcon = require(`./notLiked.png`);

export const AnimatedLikeButton = ({ size, isLiked, onPress }: AnimatedProps) => {
  const scale = useSharedValue(0);

  const onSingleTap = useCallback(() => {
    scale.value = withSpring(1.5, undefined, (isFinished) => {
      if (isFinished) {
        scale.value = withSpring(0);
      }
    });
  }, [isLiked]);

  const onPressWrapper = async () => {
    const response = await onPress()
    if (response) onSingleTap()
  }

  const rStyle = useAnimatedStyle(() => ({
    transform: [{ scale: Math.max(scale.value, 0) }],
  }));

  return (
    <GestureHandlerRootView
      style={styles.container}
    >
        <TapGestureHandler
          maxDelayMs={0}
          numberOfTaps={1}
          onActivated={onPressWrapper}
        >
          <Animated.View>
            <ImageBackground
              source={isLiked ? likeIcon : notLikeIcon}
              style={[
                styles.image,
                !!size && { width: size, height: size },
              ]}
            >
              <AnimatedImage
                source={isLiked ? likeIcon : notLikeIcon}
                style={[
                  styles.image,
                  !!size && { width: size, height: size },
                  {
                    shadowOffset: { width: 0, height: 20 },
                    shadowOpacity: 0.35,
                    shadowRadius: 35,
                  },
                  rStyle,
                ]}
                resizeMode={'center'}
              />
            </ImageBackground>
          </Animated.View>
        </TapGestureHandler>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.transparent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 30,
    height: 30,
  },
});
