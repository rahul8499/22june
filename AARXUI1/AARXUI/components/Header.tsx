import React from 'react';
import { Image, View } from 'react-native';

export default function Header() {
  return (
    <View className="flex-row items-center justify-center bg-white shadow-md h-32 px-4 pt-8">
      <Image
        source={require('../assets/images/aarxcolorthemelogo.png')}
        className="w-72 h-72"
        resizeMode="contain"
      />
    </View>
  );
}
