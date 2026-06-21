import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import axios from 'axios';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    FlatList,
    Platform,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../../redux/store';
import { fetchUserProfile } from '../../redux/userSlice';
import Toast from 'react-native-toast-message';

// ✅ TYPES
type LatestMessage = {
    text: string;
};

type ChatThread = {
    id: number;
    user_name: string;
    latest_message?: LatestMessage | null;
    updated_at: string;
    prescription_image?: string | null;
    prescription_id?: number | null;
    unread_count?: number;
    order_status?: string;
    is_chat_locked?: boolean;
};

const getImageUri = (BASE_URL: string, image?: string | null) => {
    if (!image) return null;
    return image.startsWith('http') ? image : `${BASE_URL}${image}`;
};

const ChatThreadCard = React.memo(({ item, BASE_URL, onPress }: { item: ChatThread; BASE_URL: string; onPress: () => void }) => {
    const imageUri = getImageUri(BASE_URL, item.prescription_image);
    const unreadCount = item.unread_count || 0;
    const hasUnread = unreadCount > 0;
    const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);
    const updatedAt = new Date(item.updated_at);
    const formattedTime = updatedAt.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });

    const isLocked = item.is_chat_locked;

    return (
        <TouchableOpacity
            onPress={onPress}
            className={`bg-white rounded-[1.5rem] mb-4 border border-slate-200/70 shadow-xl shadow-slate-200/40 overflow-hidden active:bg-slate-50 ${isLocked ? 'opacity-80' : ''}`}
        >
            <View className="px-4 py-3 flex-row items-center">
                <View className="w-14 h-14 rounded-[1.15rem] bg-emerald-50 border border-emerald-100 items-center justify-center relative shadow-sm overflow-hidden">
                    {imageUri ? (
                        <ExpoImage
                            source={{ uri: imageUri }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                        />
                    ) : (
                        <MaterialCommunityIcons name="account-outline" size={23} color={isLocked ? "#94a3b8" : "#059669"} />
                    )}
                </View>

                <View className="ml-4 flex-1">
                    <View className="flex-row justify-between items-center mb-1">
                        <Text className="text-lg font-black text-slate-950 tracking-tight uppercase flex-1 pr-3" numberOfLines={1}>
                            {item.user_name || 'Patient'}
                        </Text>
                        {isLocked ? (
                            <View className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 flex-row items-center">
                                <MaterialCommunityIcons name="lock" size={10} color="#64748b" style={{ marginRight: 2 }} />
                                <Text className="text-slate-500 text-[9px] font-black uppercase tracking-wider">
                                    {item.order_status === 'completed' ? 'Done' : 'Closed'}
                                </Text>
                            </View>
                        ) : hasUnread ? (
                            <View className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-emerald-500 items-center justify-center">
                                <Text className="text-white text-[10px] font-black">
                                    {unreadLabel}
                                </Text>
                            </View>
                        ) : (
                            <MaterialCommunityIcons name="chevron-right" size={18} color="#cbd5e1" />
                        )}
                    </View>

                    <Text className={hasUnread ? "text-slate-950 font-black text-[11px] leading-4" : "text-slate-500 font-semibold text-[11px] leading-4"} numberOfLines={1}>
                        {item.latest_message?.text ?? 'Patient connection established.'}
                    </Text>

                    <View className="flex-row items-center mt-2">
                        <View className="bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full flex-row items-center">
                            <MaterialCommunityIcons name="message-text-outline" size={9} color="#059669" />
                            <Text className="text-emerald-700 text-[7.5px] font-black uppercase tracking-wider ml-1">Chat</Text>
                        </View>
                        <Text className="text-slate-400 text-[7.5px] font-black uppercase tracking-widest ml-2" numberOfLines={1}>
                            {formattedTime}
                        </Text>
                    </View>
                </View>
            </View>
        </TouchableOpacity>
    );
});
ChatThreadCard.displayName = 'ChatThreadCard';

export default function SellerInboxScreen() {
    const router = useRouter();
    const isFocused = useIsFocused();

    const { user, token } = useSelector((state: RootState) => state.user);
    const isVerified = user?.is_verified ?? false;
    const dispatch = useDispatch<AppDispatch>();
    const [threads, setThreads] = useState<ChatThread[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const BASE_URL = Constants.expoConfig?.extra?.BASE_URL || "http://localhost:8000";

    // ✅ FETCH FUNCTION (Typed)
    const fetchInbox = useCallback(async (showLoading = true): Promise<void> => {
        if (!token || !user) return;
        if (!isVerified) return;

        try {
            if (showLoading) setLoading(true);
            const res = await axios.get<ChatThread[]>(`${BASE_URL}/api/chat/inbox/`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                },
            });
            setThreads(res.data);
            setError(null);
        } catch (err: any) {
            console.error("Inbox error:", err?.response?.data || err.message);
            setError("Could not reconnect to the communication relay.");
        } finally {
            setLoading(false);
        }
    }, [BASE_URL, isVerified, token, user]);

    // ✅ GET TOKEN
    useEffect(() => {
        if (!token || !user) {
            dispatch(fetchUserProfile());
        }
    }, [dispatch, token, user]);

    useEffect(() => {
        if (token && user) fetchInbox();
    }, [token, user, fetchInbox]);

    useEffect(() => {
        if (!isFocused || !token || !user) return;

        fetchInbox(false);
        const liveSync = setInterval(() => {
            fetchInbox(false);
        }, 1500);

        return () => clearInterval(liveSync);
    }, [isFocused, token, user, fetchInbox]);

    useEffect(() => {
        if (!token || !user || !BASE_URL) return;

        let socket: WebSocket | null = null;
        let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
        let isMounted = true;

        const connectInboxSocket = () => {
            const socketUrl = `${BASE_URL.replace(/^http/, 'ws')}/ws/store-orders/?token=${token}`;
            socket = new WebSocket(socketUrl);

            socket.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data);
                    if (message.type !== 'fulfillment_update' || message.action !== 'new_chat_message') return;

                    const update = message.data;
                    fetchInbox(false);
                    Toast.show({
                        type: 'info',
                        text1: `New chat from ${update.sender_name || 'Customer'}`,
                        text2: update.text || 'New message received',
                        position: 'bottom',
                        visibilityTime: 3500,
                    });
                } catch (err) {
                    console.error('Store chat inbox WS parse error:', err);
                }
            };

            socket.onclose = () => {
                if (!isMounted) return;
                reconnectTimeout = setTimeout(connectInboxSocket, 3000);
            };
        };

        connectInboxSocket();

        return () => {
            isMounted = false;
            if (reconnectTimeout) clearTimeout(reconnectTimeout);
            socket?.close();
        };
    }, [BASE_URL, token, user, fetchInbox]);

    const renderItem = React.useCallback(({ item }: { item: ChatThread }) => {
        return <ChatThreadCard item={item} BASE_URL={BASE_URL} onPress={() => router.push(`/chat/${item.id}`)} />;
    }, [BASE_URL, router]);

    const renderChatSkeleton = () => (
        <View className="px-4 pt-8">
            {[1, 2, 3, 4].map((item) => (
                <View key={item} className="bg-white rounded-[1.5rem] mb-4 border border-slate-200/60 shadow-xl shadow-slate-200/40 p-4 flex-row items-center">
                    <View className="w-14 h-14 rounded-[1.15rem] bg-emerald-50 border border-emerald-100" />
                    <View className="ml-4 flex-1">
                        <View className="h-5 w-40 bg-slate-200 rounded-full mb-2.5" />
                        <View className="h-3 w-full bg-slate-100 rounded-full mb-3" />
                        <View className="h-3 w-24 bg-emerald-50 rounded-full" />
                    </View>
                    <View className="w-7 h-7 rounded-full bg-slate-50 border border-slate-100" />
                </View>
            ))}
        </View>
    );

    return (
        <View className="flex-1 bg-slate-100">
            <View className="relative overflow-hidden z-50">
                <LinearGradient
                    colors={['#0f172a', '#1e293b', '#064e3b']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    className="absolute inset-0 rounded-bl-[5rem] rounded-br-[8rem]"
                />
                <View className="pt-8 pb-4 px-8 relative z-10">
                    <View className="flex-row items-center justify-between mb-6">
                        <View>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={{ fontSize: 30, fontWeight: '900', color: '#ffffff', letterSpacing: 3, lineHeight: 34 }}>
                                    CHAT
                                </Text>
                                <View style={{ width: 1.5, height: 34, backgroundColor: '#34d399', marginHorizontal: 10, borderRadius: 2, opacity: 0.8 }} />
                                <View style={{ justifyContent: 'center' }}>
                                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#34d399', letterSpacing: 2, textTransform: 'uppercase', lineHeight: 13 }}>Patient</Text>
                                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#ffffff', letterSpacing: 1.5, textTransform: 'uppercase', lineHeight: 13 }}>Messages</Text>
                                </View>
                            </View>
                            <Text style={{ fontSize: 6.5, fontWeight: '500', color: 'rgba(255,255,255,0.45)', letterSpacing: 2, textTransform: 'uppercase', marginTop: 4 }}>
                                Active Communication Threads
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => fetchInbox()}
                            className="w-16 h-16 rounded-[1.75rem] bg-white/10 items-center justify-center border border-white/5 shadow-2xl"
                        >
                            <MaterialCommunityIcons name="refresh" size={28} color="white" />
                        </TouchableOpacity>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
                            <MaterialCommunityIcons name="chat-processing-outline" size={12} color="#a7f3d0" />
                            <Text style={{ color: '#d1fae5', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', marginLeft: 5 }}>
                                {threads.length} Chats
                            </Text>
                        </View>
                    </View>
                </View>
            </View>

            {!isVerified ? (
                <View className="flex-1 items-center justify-center px-10 pt-20">
                    <View style={{
                        width: 72, height: 72, borderRadius: 20,
                        backgroundColor: '#f1f5f9',
                        alignItems: 'center', justifyContent: 'center',
                        marginBottom: 16,
                        borderWidth: 1, borderColor: '#e2e8f0'
                    }}>
                        <MaterialCommunityIcons name="lock" size={36} color="#10b981" />
                    </View>
                    <Text style={{ color: '#0f172a', fontWeight: '900', fontSize: 16, letterSpacing: 1.5, textTransform: 'uppercase', textAlign: 'center' }}>
                        Verification Required
                    </Text>
                    <Text style={{ color: '#64748b', fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: 8, marginBottom: 20, lineHeight: 18 }}>
                        Verify your store to access patient conversations and chat history.
                    </Text>
                </View>
            ) : loading && threads.length === 0 ? (
                renderChatSkeleton()
            ) : (
                <FlatList
                    data={threads}
                    keyExtractor={(item) => item.id.toString()}
                    contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 32, paddingBottom: 150 }}
                    showsVerticalScrollIndicator={false}
                    // 📊 Production Tuning
                    initialNumToRender={10}
                    maxToRenderPerBatch={10}
                    windowSize={21}
                    removeClippedSubviews={Platform.OS === 'android'}
                    ListEmptyComponent={() => (
                        <View className="mt-40 items-center px-10">
                            {error ? (
                                <>
                                    <View className="w-24 h-24 bg-red-50 rounded-[3rem] items-center justify-center mb-6 border border-red-100">
                                        <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#ef4444" />
                                    </View>
                                    <Text className="text-slate-900 font-black text-xl tracking-tighter mb-2 uppercase">Sync Failed</Text>
                                    <Text className="text-red-500 font-bold text-xs text-center leading-5 px-6 mb-4">{error}</Text>
                                    <TouchableOpacity onPress={() => fetchInbox()} className="bg-slate-950 px-6 py-3 rounded-2xl shadow-lg active:bg-slate-800">
                                        <Text className="text-emerald-400 font-black text-xs uppercase tracking-widest">Retry Connection</Text>
                                    </TouchableOpacity>
                                </>
                            ) : (
                                <>
                                    <View className="w-24 h-24 bg-emerald-50 rounded-[3rem] items-center justify-center mb-6 border border-emerald-100">
                                        <MaterialCommunityIcons name="forum-outline" size={40} color="#a7f3d0" />
                                    </View>
                                    <Text className="text-slate-900 font-black text-xl tracking-tight mb-2 uppercase">No Chats</Text>
                                    <Text className="text-slate-400 font-bold text-xs text-center leading-5 px-6">Patient conversations will appear here after a chat starts.</Text>
                                </>
                            )}
                        </View>
                    )}
                    renderItem={renderItem}
                />
            )}
            <Toast />
        </View>
    );
}
