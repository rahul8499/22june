// // File: app/(sellerTabs)/_layout.tsx
// import Header from '@/components/Header';
// import {
//   Roboto_400Regular,
//   Roboto_500Medium,
//   Roboto_700Bold,
//   useFonts,
// } from '@expo-google-fonts/roboto';
// import { Ionicons } from '@expo/vector-icons';
// import { Tabs } from 'expo-router';
// import React from 'react';
// import {
//   ActivityIndicator,
//   SafeAreaView,
//   StyleSheet,
//   View
// } from 'react-native';

// export default function SellerTabLayout() {
//   const [fontsLoaded] = useFonts({
//     Roboto_400Regular,
//     Roboto_500Medium,
//     Roboto_700Bold,
//   });

//   if (!fontsLoaded) {
//     return (
//       <View style={styles.loadingContainer}>
//         <ActivityIndicator size="large" color="#4FC3F7" />
//       </View>
//     );
//   }

//   return (
//     <SafeAreaView style={{ flex: 1 }}>
//       <Header />
//       <Tabs
//         initialRouteName="index"
//         screenOptions={({ route }) => ({
//           headerShown: false,
//           tabBarActiveTintColor: '#047857',
//           tabBarInactiveTintColor: '#607D8B',
//           tabBarStyle: styles.tabBarStyle,
//           tabBarLabelStyle: styles.tabBarLabelStyle,
//           tabBarIconStyle: styles.tabBarIconStyle,
//           animationEnabled: false,
//           tabBarIcon: ({ color, size }) => {
//             let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';

//             if (route.name === 'index') iconName = 'arrow-down-circle-outline';
//             else if (route.name === 'quotes') iconName = 'chatbox-outline';
//             else if (route.name === 'history') iconName = 'time-outline';
//             else if (route.name === 'settings') iconName = 'settings-outline';

//             return <Ionicons name={iconName} size={size} color={color} />;
//           },
//         })}
//       >
//         <Tabs.Screen name="index" options={{ title: 'Enquiry' }} />
//         <Tabs.Screen name="quotes" options={{ title: 'Quotes' }} />
//         <Tabs.Screen name="history" options={{ title: 'History' }} />
//         <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
//       </Tabs>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   loadingContainer: {
//     flex: 1,
//     justifyContent: 'center',
//     alignItems: 'center',
//   },
//   tabBarStyle: {
//     backgroundColor: '#fff',
//     borderTopWidth: 0,
//     height: 100,
//     shadowColor: '#000',
//     shadowOffset: { width: 0, height: -2 },
//     shadowOpacity: 0.04,
//     shadowRadius: 10,
//     elevation: 10,
//     paddingBottom: 10,
//     justifyContent: 'center',
//   },
//   tabBarLabelStyle: {
//     fontSize: 14,
//     fontFamily: 'Roboto_500Medium',
//     paddingBottom: 6,
//     textAlign: 'center',
//     marginTop: -2,
//   },
//   tabBarIconStyle: {
//     marginBottom: 0,
//     justifyContent: 'center',
//   },
// });
import Header from '@/components/Header';
import {
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
  useFonts,
} from '@expo-google-fonts/roboto';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import Constants from 'expo-constants';
import { Tabs, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  SafeAreaView,
  StyleSheet,
  View
} from 'react-native';
import { registerForPushNotificationsAsync } from '../../components/NotificationSetup';

import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../../redux/store';
import { fetchUserProfile } from '../../redux/userSlice';

type ChatInboxThread = {
  unread_count?: number;
};

export default function TabLayout() {
  const [fontsLoaded] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  });

  const { token, user } = useSelector((state: RootState) => state.user);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const dispatch = useDispatch<AppDispatch>();
  const BASE_URL = Constants.expoConfig?.extra?.BASE_URL;
  const router = useRouter();

  // 0️⃣ Redirect if wrong role
  useEffect(() => {
    if (user?.user_type === 'user') {
      router.replace('/(tabs)');
    }
  }, [router, user]);

  // 1️⃣ Ensure profile is fetched (which sets the token)
  useEffect(() => {
    if (!token || !user) {
      dispatch(fetchUserProfile());
    }
  }, [dispatch, token, user]);

  // 2️⃣ Setup push notification after token is available
  useEffect(() => {
    if (!token) return; // wait until token is ready

    const setupPush = async () => {
      const pushToken = await registerForPushNotificationsAsync();
      if (pushToken) {
        try {
          await axios.post(`${BASE_URL}/api/save-expo-token/`, {
            expo_push_token: pushToken,
          }, {
            headers: {
              Authorization: `Bearer ${token}`,
            }
          });
          console.log('✅ Push token saved successfully');
        } catch (error) {
          console.log('❌ Error saving push token:', error);
        }
      }
    };

    setupPush();
  }, [BASE_URL, token]);

  const fetchChatUnreadCount = useCallback(async () => {
    if (!token || !BASE_URL || user?.user_type === 'user' || !user?.is_verified) {
      setChatUnreadCount(0);
      return;
    }

    try {
      const res = await axios.get<ChatInboxThread[]>(`${BASE_URL}/api/chat/inbox/`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      const totalUnread = res.data.reduce((sum, thread) => sum + (thread.unread_count || 0), 0);
      setChatUnreadCount(totalUnread);
    } catch (error) {
      console.log('❌ Error fetching seller chat unread count:', error);
    }
  }, [BASE_URL, token, user?.is_verified, user?.user_type]);

  useEffect(() => {
    if (!token || user?.user_type === 'user' || !user?.is_verified) return;

    fetchChatUnreadCount();
    const unreadSync = setInterval(fetchChatUnreadCount, 15000);

    return () => clearInterval(unreadSync);
  }, [fetchChatUnreadCount, token, user?.is_verified, user?.user_type]);

  useEffect(() => {
    if (!token || !BASE_URL || user?.user_type === 'user' || !user?.is_verified) return;

    let socket: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    const connectUnreadSocket = () => {
      const socketUrl = `${BASE_URL.replace(/^http/, 'ws')}/ws/store-orders/?token=${token}`;
      socket = new WebSocket(socketUrl);

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'fulfillment_update' && message.action === 'new_chat_message') {
            fetchChatUnreadCount();
          }
        } catch (error) {
          console.log('❌ Seller chat unread WS parse error:', error);
        }
      };

      socket.onclose = () => {
        if (!isMounted) return;
        reconnectTimeout = setTimeout(connectUnreadSocket, 3000);
      };
    };

    connectUnreadSocket();

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      socket?.close();
    };
  }, [BASE_URL, fetchChatUnreadCount, token, user?.is_verified, user?.user_type]);

  // 3️⃣ Show loading spinner while fonts load
  if (!fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4FC3F7" />
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Header />

      <Tabs
        initialRouteName="index"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: '#047857',
          tabBarInactiveTintColor: '#607D8B',
          tabBarStyle: styles.tabBarStyle,
          tabBarLabelStyle: styles.tabBarLabelStyle,
          tabBarIconStyle: styles.tabBarIconStyle,
          animationEnabled: false,
          tabBarIcon: ({ color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';

            if (route.name === 'index') iconName = 'arrow-down-circle-outline';
            else if (route.name === 'history') iconName = 'time-outline';
            else if (route.name === 'inbox') iconName = 'chatbubble-ellipses-outline';
            else if (route.name === 'settings') iconName = 'settings-outline';

            return <Ionicons name={iconName} size={size} color={color} />;
          },
        })}
      >
        <Tabs.Screen name="index" options={{ title: 'Enquiry' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen
          name="inbox"
          options={{
            title: 'Chat',
            tabBarBadge: chatUnreadCount > 0 ? (chatUnreadCount > 99 ? '99+' : chatUnreadCount) : undefined,
            tabBarBadgeStyle: styles.tabBarBadgeStyle,
          }}
        />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerContainer: {
    height: Platform.OS === 'ios' ? 100 : 100,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 40 : 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 4,
  },
  tabBarStyle: {
    backgroundColor: '#fff',
    borderTopWidth: 0,
    height: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 10,
    paddingBottom: 10,
    justifyContent: 'center',
  },
  tabBarLabelStyle: {
    fontSize: 14,
    fontFamily: 'Roboto_500Medium',
    paddingBottom: 6,
    textAlign: 'center',
    marginTop: -2,
  },
  tabBarIconStyle: { marginBottom: 0, justifyContent: 'center' },
  tabBarBadgeStyle: {
    backgroundColor: '#22c55e',
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
});
