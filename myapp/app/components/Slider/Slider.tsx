import { StyleSheet, View, TextInput, StyleProp, ViewStyle } from 'react-native';
import React from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  useSharedValue,
  useAnimatedStyle,
  runOnJS,
} from 'react-native-reanimated';

interface SliderProps {
  sliderWidth: number;
  onValueChange: (value: { currentPosition: number }) => void;
  currentPosition: SharedValue<number>;
  sliderFrontColor?: string;
  sliderBackColor?: string;
  thumbColor?: string;
  thumbBorderColor?: string;
  currentTime: string
}

export const Slider: React.FC<SliderProps> = (_Props) => {

  const defaultCurrentPosition = useSharedValue(0);

  const {
    sliderWidth,
    onValueChange,
    currentPosition = defaultCurrentPosition,
    sliderFrontColor = 'red',
    sliderBackColor = 'white',
    thumbColor = 'black',
    thumbBorderColor = 'red',
    currentTime = "0",
  } = _Props;

  const initialposition = useSharedValue(0);
  const opacity = useSharedValue(0);
  const zIndex = useSharedValue(0);

  const startX = useSharedValue(0);

  const gestureHandler = Gesture.Pan()
    .onStart(() => {
      startX.value = currentPosition.value;
    })
    .onUpdate((e) => {
      opacity.value = 1;
      let newPosition = startX.value + e.translationX;
      if (newPosition > sliderWidth) {
        newPosition = sliderWidth;
      } else if (newPosition < initialposition.value) {
        newPosition = initialposition.value;
        zIndex.value = 1;
      }
      currentPosition.value = newPosition;
    })
    .onEnd(() => {
      opacity.value = 0;
      runOnJS(onValueChange)({
        currentPosition: currentPosition.value
      });
    });

  const animatedStyle = useAnimatedStyle(() => {
    const translateX = currentPosition.value;
    return {
      transform: [{ translateX: Number.isFinite(translateX) ? translateX : 0 }],
      zIndex: zIndex.value,
    }
  });

  const opacityStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const sliderStyle = useAnimatedStyle(() => {
    const width = currentPosition.value - initialposition.value;
    return {
      transform: [{ translateX: initialposition.value }],
      width: Number.isFinite(width) ? width : 0,
    }
  });

  const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
  // const timeLabelText = useAnimatedProps(() => {
  //   return {
  //     text: currentTime,
  //   };
  // });
  
  return (
    <View
      style={[
        styles.sliderContainer,
        {
          width: sliderWidth,
        }
      ]}>
      <View
        style={[
          styles.sliderBack,
          {
            width: sliderWidth,
            backgroundColor: sliderBackColor,
          }
        ]}
      />
      <Animated.View
        style={[
          sliderStyle,
          styles.sliderFront,
          {
            backgroundColor: sliderFrontColor,
          }
        ]}
      />
      <GestureDetector gesture={gestureHandler}>
        <Animated.View
          style={[
            animatedStyle,
            styles.thumb,
            {
              backgroundColor: thumbColor,
              borderColor: thumbBorderColor,
            }
          ]}>
          <Animated.View
            style={[
              opacityStyle,
              styles.label,
            ]}>
            <AnimatedTextInput
              style={styles.labelText}
              // animatedProps={maxLabelText}
              value={currentTime}
              editable={false}
              defaultValue={'0'}
            />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  sliderContainer: {
    margin: 3,
    justifyContent: 'center',
    alignSelf: 'center',
  },
  sliderBack: {
    height: 8,
    borderRadius: 20,
  },
  sliderFront: {
    height: 8,
    borderRadius: 20,
    position: 'absolute',
  },
  thumb: {
    left: -3,
    width: 20,
    height: 20,
    position: 'absolute',
    borderColor: 'red',
    borderWidth: 5,
    borderRadius: 10,
  },
  label: {
    position: 'absolute',
    top: -40,
    bottom: 20,
    backgroundColor: 'black',
    borderRadius: 5,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  labelText: {
    color: 'white',
    padding: 5,
    fontWeight: 'bold',
    fontSize: 16,
    width: '100%',
  },
});
