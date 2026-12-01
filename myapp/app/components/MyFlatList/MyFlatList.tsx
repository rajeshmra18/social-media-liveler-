import { useCallback } from 'react';
import { VirtualizedList } from 'react-native';
import { normalizeDimensions } from '../../utils';

interface Props {
  data: any[];
  RenderItem: ({ item }: any) => React.JSX.Element
}

export const MyVirtualizedList: React.FC<Props> = ({ data, RenderItem }) => {
  const OptimizedRenderItem = useCallback(({ item }) => (
    <RenderItem item={item} />
  ), [data]);

  const getItemLayout = useCallback(
    (data, index) => ({
      length: normalizeDimensions(200),
      offset: normalizeDimensions(200) * index,
      index
    }), []);

  return (
    <VirtualizedList
      data={data}
      keyExtractor={(item: any) => item?.id}
      initialNumToRender={10}
      getItem={(items: any[], index: number) => items[index]}
      getItemCount={(items: any[]) => items.length}
      getItemLayout={getItemLayout}
      renderItem={OptimizedRenderItem}
    />
  );
}
