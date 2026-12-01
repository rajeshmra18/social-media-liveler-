export interface Data {
  title: string
  value: string
  count: string | number,
}

export interface TabsProps {
  data: Array<Data>
  onPress: Function
  selectedTab: string
  containerStyle?: any
  fontStyle?: any
  flatlistStyle?: any
  wrapperStyle?: any
  testID?: string
}
