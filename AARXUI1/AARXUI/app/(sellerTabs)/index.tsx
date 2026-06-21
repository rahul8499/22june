import DateTimePicker from '@react-native-community/datetimepicker';

import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import axios from 'axios';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '../../redux/store';
import { fetchUserProfile } from '../../redux/userSlice';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  ImageSourcePropType,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import Toast from 'react-native-toast-message';
import RatingBottomSheet from '../../components/RatingBottomSheet';

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

const formatLocalDateParam = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

type ResponseItem = {
  id: number;
  prescription: number;
  user: number;
  response_text: string;
  image: string | null;
  store: number;
  store_name: string;
  store_address: string;
  store_contact: string;
  store_latitude: string;
  store_longitude: string;
  created_at: string;
  updated_at: string;
  total_amount: number;
  distance_km: number;
  uploaded_at: string;
  user_address?: string;
  user_name?: string;
  user_mobile?: string;
  has_responded?: boolean;
  status?: string;
  user_status?: string;
  user_contact_note?: string;
  user_report_note?: string;
  user_report_count?: number;
  store_contact_note?: string;
  store_report_count?: number;
  user_id: number;
  chat_thread_id?: number | null;
  delivery_option?: string;
  is_locked?: boolean;
  is_unresponsive?: boolean;
  response_version?: number;
  last_refresh_requested_at?: string;
  stock_verified_at?: string;
  is_processing_started?: boolean;
  is_packed?: boolean;
  accepted_at?: string;
  cancelled_by?: string;
  cancel_reason?: string;
  is_ratable?: boolean;
  user_rating?: any;
  store_rating?: any;
  completion_otp_requested?: boolean;
  completion_otp_expires_at?: string | null;
  response_id?: number;
  quotation_scenario?: string;
};

const getScenarioColor = (scenario: string | undefined) => {
  if (!scenario || scenario === 'NOT SPECIFIED') return { bg: 'bg-slate-800', text: 'text-slate-400', icon: 'tag-outline' as const };

  switch (scenario.toUpperCase()) {
    case 'PRESCRIBED BRANDS':
      return { bg: 'bg-blue-900/40', text: 'text-blue-400', icon: 'check-decagram' as const };
    case 'ALL GENERICS':
      return { bg: 'bg-emerald-900/40', text: 'text-emerald-400', icon: 'flask-outline' as const };
    case 'BRANDS + GENERICS':
      return { bg: 'bg-orange-900/40', text: 'text-orange-400', icon: 'layers-outline' as const };
    case 'BRAND SUBSTITUTES':
      return { bg: 'bg-purple-900/40', text: 'text-purple-400', icon: 'swap-horizontal' as const };
    case 'PARTIAL AVAILABILITY':
      return { bg: 'bg-amber-900/40', text: 'text-amber-400', icon: 'alert-circle-outline' as const };
    default:
      return { bg: 'bg-slate-800', text: 'text-slate-400', icon: 'tag-outline' as const };
  }
};

const buildMediaUrl = (baseUrl: string, mediaPath?: string | null) => {
  if (!mediaPath) return null;
  if (/^https?:\/\//i.test(mediaPath)) return mediaPath;
  const base = baseUrl.replace(/\/+$/, '');
  const path = mediaPath.startsWith('/') ? mediaPath : `/${mediaPath}`;
  return `${base}${path}`;
};

// 💎 Production Optimization: memoized Card Component to prevent laggy scrolling
const PrescriptionCard = React.memo(({
  item,
  BASE_URL,
  isVerified,
  onImagePress,
  onAddPrice,
  onStartChat,
  onOpenStatus,
  onVerifyStock,
  onStoreUpdateProgress,
  onStoreCancel
}: {
  item: ResponseItem;
  BASE_URL: string;
  isVerified: boolean;
  onImagePress: (url: string) => void;
  onAddPrice: (item: ResponseItem) => void;
  onStartChat: (item: ResponseItem) => void;
  onOpenStatus: (item: ResponseItem) => void;
  onVerifyStock: (id: number) => void;
  onStoreUpdateProgress: (id: number, action: string) => void;
  onStoreCancel: (item: ResponseItem) => void;
}) => {
  const uploadedAt = new Date(item.uploaded_at);
  const formattedDate = uploadedAt.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true,
  });

  const isAccepted = item.user_status === 'accepted';
  const isProcessing = item.user_status === 'processing';
  const isLocked = item.user_status === 'locked' || item.user_status === 'out_for_delivery';
  const isRejected = item.user_status === 'rejected';
  const isCancelled = item.user_status === 'cancelled';
  const statusLabel = isCancelled
    ? (item.cancelled_by === 'user' ? 'Cancelled by Patient' : 'Cancelled by Store')
    : item.user_status === 'out_for_delivery' ? 'Out for Delivery'
      : isLocked ? 'Deal Locked'
        : isAccepted ? 'Order Accepted'
          : isProcessing ? 'Preparing Order'
            : isRejected ? 'Declined'
              : item.status === 'emergency' ? 'Priority Emergency'
                : item.has_responded ? 'Quote Sent'
                  : 'New Enquiry';
  const statusColor = isCancelled || isRejected || item.status === 'emergency'
    ? '#ef4444'
    : isAccepted || isProcessing || isLocked || item.has_responded
      ? '#10b981'
      : '#34d399';
  const statusBg = isCancelled || isRejected || item.status === 'emergency'
    ? 'rgba(239,68,68,0.12)'
    : 'rgba(16,185,129,0.12)';
  const statusIcon = isCancelled || isRejected
    ? 'close-circle-outline'
    : item.status === 'emergency'
      ? 'alarm-light-outline'
      : isAccepted || isProcessing || isLocked || item.has_responded
        ? 'check-decagram-outline'
        : 'radar';
  const patientReportText = item.user_report_note || item.user_contact_note;
  const patientReportCount = item.user_report_count || (patientReportText ? 1 : 0);
  const hasPatientReport = patientReportCount > 0 || Boolean(patientReportText);
  const hasStoreSubmittedReport = (item.store_report_count || 0) > 0 || Boolean(item.store_contact_note);
  const imageUrl = buildMediaUrl(BASE_URL, item.image);
  const reportButtonLabel = hasPatientReport
    ? `Report ${patientReportCount}`
    : hasStoreSubmittedReport
      ? 'Reported'
      : 'Report';

  return (
    <View className="bg-white rounded-[1.5rem] mb-4 border border-slate-200/70 shadow-xl shadow-slate-300/30 overflow-hidden mx-1">
      <LinearGradient
        colors={['#0f172a', '#18243a', '#064e3b']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        className="px-4 pt-4 pb-3"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 pr-3">
            <View style={{ backgroundColor: statusBg }} className="w-9 h-9 rounded-xl items-center justify-center border border-white/10">
              <MaterialCommunityIcons name={statusIcon as any} size={16} color={statusColor} />
            </View>
            <View className="ml-2.5 flex-1">
              <Text className="text-white font-black uppercase tracking-[1.7px] text-[9px]" numberOfLines={1}>
                {statusLabel}
              </Text>
              <Text className="text-emerald-200/60 font-bold uppercase tracking-[1.5px] text-[6.5px] mt-0.5" numberOfLines={1}>
                {item.has_responded ? 'Response already submitted' : 'Open request from patient'}
              </Text>
            </View>
          </View>
          {(isAccepted || item.is_locked) && item.delivery_option && (
            <View className="px-2 py-0.5 bg-white/10 rounded-full flex-row items-center border border-white/10">
              <MaterialCommunityIcons name={item.delivery_option === 'walk_in' ? 'walk' : 'truck-delivery'} size={10} color="#bfdbfe" />
              <Text className="text-[7.5px] font-black text-blue-100 uppercase ml-1 tracking-tighter">{item.delivery_option === 'walk_in' ? 'Walk-in' : 'Online'}</Text>
            </View>
          )}
        </View>
        <View className="flex-row items-center mt-3 pt-3 border-t border-white/10">
          <MaterialCommunityIcons name="clock-outline" size={11} color="rgba(255,255,255,0.45)" />
          <Text className="text-white/45 font-bold text-[7.5px] uppercase tracking-widest ml-1.5">{formattedDate}</Text>
        </View>
      </LinearGradient>

      <View className="p-4" style={{ position: 'relative' }}>
        <View className="flex-row items-center mb-4">
          <TouchableOpacity
            onPress={() => isVerified && imageUrl ? onImagePress(imageUrl) : undefined}
            className="w-16 h-16 rounded-[1.15rem] bg-slate-50 border border-slate-200 items-center justify-center overflow-hidden shadow-sm"
          >
            {imageUrl ? (
              <>
                <Image
                  source={{ uri: imageUrl }}
                  className="w-full h-full"
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                  onError={(event) => console.log('Prescription image failed:', imageUrl, event.nativeEvent.error)}
                />
                <View className="absolute bottom-0 left-0 right-0 bg-slate-950/65 py-1 items-center">
                  <Text className="text-white text-[7px] font-black uppercase tracking-[1.5px]">Inspect</Text>
                </View>
              </>
            ) : (
              <MaterialCommunityIcons name="image-outline" size={21} color="#94a3b8" />
            )}
          </TouchableOpacity>
          <View className="ml-4 flex-1">
            <View className="flex-row items-center">
              <Text className="text-lg font-black text-slate-950 leading-tight flex-1 tracking-tight" numberOfLines={1}>{item.user_name || 'Patient'}</Text>
              {item.has_responded && (
                <View className="ml-1.5 px-2 py-0.5 bg-emerald-50 rounded-full flex-row items-center border border-emerald-100">
                  <MaterialCommunityIcons name="check-bold" size={9} color="#059669" />
                  <Text className="text-[7px] font-black text-emerald-700 uppercase tracking-wider ml-1">Quoted</Text>
                </View>
              )}
            </View>
            <View className="flex-row items-center mt-1.5 flex-wrap">
              <View className="flex-row items-center bg-slate-100 px-2.5 py-0.5 rounded-full">
                <MaterialCommunityIcons name="map-marker-radius-outline" size={10} color="#64748b" />
                <Text className="text-slate-600 text-[8px] font-black ml-1 uppercase tracking-wider">{item.distance_km || 'Nearby'}</Text>
              </View>
              {item.quotation_scenario && (
                <View className={`ml-1.5 px-2 py-0.5 rounded-full flex-row items-center border border-white/5 ${getScenarioColor(item.quotation_scenario).bg}`}>
                  <MaterialCommunityIcons
                    name={getScenarioColor(item.quotation_scenario).icon}
                    size={9}
                    color={getScenarioColor(item.quotation_scenario).text.replace('text-', '') === 'blue-400' ? '#60a5fa' :
                      getScenarioColor(item.quotation_scenario).text.replace('text-', '') === 'emerald-400' ? '#34d399' :
                        getScenarioColor(item.quotation_scenario).text.replace('text-', '') === 'orange-400' ? '#fb923c' :
                          getScenarioColor(item.quotation_scenario).text.replace('text-', '') === 'purple-400' ? '#c084fc' :
                            getScenarioColor(item.quotation_scenario).text.replace('text-', '') === 'amber-400' ? '#fbbf24' : '#94a3b8'}
                  />
                  <Text className={`text-[7px] font-black uppercase ml-1 tracking-tighter ${getScenarioColor(item.quotation_scenario).text}`}>
                    {item.quotation_scenario}
                  </Text>
                </View>
              )}
              {item.is_unresponsive && (
                <View className="ml-1.5 flex-row items-center bg-red-600 px-2 py-0.5 rounded-full">
                  <MaterialCommunityIcons name="alert-decagram" size={9} color="white" />
                  <Text className="text-white text-[7px] font-black uppercase ml-1">Unresponsive</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* 🔒 SENSITIVE SECTION: Blurred for unverified stores */}
        <View style={{ position: 'relative', overflow: 'hidden', borderRadius: 20 }}>

          {item.user_status === 'completed' ? (
            <View className="bg-emerald-50 border border-emerald-100 rounded-[1.15rem] p-3 mb-4 flex-row items-center">
              <MaterialCommunityIcons name="lock-check" size={16} color="#059669" />
              <View className="ml-2 flex-1">
                <Text className="text-emerald-700 text-[9px] font-black uppercase tracking-[1.5px]">Delivered Successfully</Text>
                <Text className="text-emerald-600/80 text-[8px] font-bold mt-0.5">Details hidden for privacy</Text>
              </View>
            </View>
          ) : (
            <View className="bg-slate-50 border border-slate-100 rounded-[1.15rem] p-3 mb-4">
              <View className="flex-row items-center mb-1.5">
                <MaterialCommunityIcons name="map-marker-outline" size={12} color="#059669" />
                <Text className="text-emerald-700 text-[7.5px] font-black uppercase tracking-[1.7px] ml-1.5">Patient Address</Text>
              </View>
              <Text className="text-slate-600 text-[11px] font-semibold leading-4" numberOfLines={2}>{item.user_address || 'Address not available'}</Text>
            </View>
          )}

          {item.user_status === 'cancelled' && item.cancel_reason && (
            <View className="mb-4 bg-red-50 rounded-[1.25rem] p-3.5 border border-red-100/50 shadow-sm shadow-red-100/20">
              <View className="flex-row items-center mb-1.5">
                <MaterialCommunityIcons name="close-octagon-outline" size={13} color="#ef4444" />
                <Text className="text-red-700 text-[7.5px] font-black uppercase ml-1.5 tracking-[2px]">Cancellation Reason</Text>
              </View>
              <Text className="text-red-900 font-bold text-[11px] italic leading-4">{item.cancel_reason}</Text>
            </View>
          )}

          {item.last_refresh_requested_at && (
            <View className={`mb-4 p-3.5 rounded-[1.25rem] border ${item.is_unresponsive ? 'bg-red-50 border-red-100' : 'bg-blue-50 border-blue-100'}`}>
              <View className="flex-row items-center mb-1.5">
                <MaterialCommunityIcons name="cached" size={13} color={item.is_unresponsive ? "#ef4444" : "#2563eb"} />
                <Text className={`${item.is_unresponsive ? 'text-red-700' : 'text-blue-700'} text-[7.5px] font-black uppercase ml-1.5 tracking-[2px]`}>
                  {item.is_unresponsive ? 'Urgent Accountability Warning' : 'Patient requested Verification'}
                </Text>
              </View>
              <Text className={`${item.is_unresponsive ? 'text-red-900' : 'text-blue-900'} text-[11px] font-bold leading-4`}>
                {item.is_unresponsive
                  ? "User has marked you as UNRESPONSIVE. Update stock immediately to restore trust."
                  : "User is ready to buy but needs fresh stock verification. Please update now."}
              </Text>
            </View>
          )}

        </View>

        {/* ⭐ Customer Feedback — always visible, even after completion */}
        {/* {item.user_rating && (
          <View className="mx-0 mb-4 mt-2 bg-emerald-50 rounded-[1.25rem] p-3.5 border border-emerald-100/50 shadow-sm shadow-emerald-100/20">
            <View className="flex-row items-center justify-between mb-1.5">
              <View className="flex-row items-center">
                <MaterialCommunityIcons name="star-circle" size={13} color="#059669" />
                <Text className="text-emerald-700 text-[7.5px] font-black uppercase ml-1.5 tracking-[2px]">Customer Feedback</Text>
              </View>
              <View className="flex-row items-center">
                <Text className="text-emerald-700 font-black text-[11px] mr-1">{item.user_rating.rating}</Text>
                <MaterialCommunityIcons name="star" size={11} color="#059669" />
              </View>
            </View>
            <Text className="text-emerald-900 font-bold text-[11px] italic leading-4">{item.user_rating.review || 'No written review'}</Text>
          </View>
        )} */}

        {/* 🚩 Report — always accessible, outside overlay for completed orders */}
        {item.user_status === 'completed' && (
          <View className="flex-row justify-between items-center bg-gray-50 p-1.5 rounded-2xl border border-gray-100 mb-3">
            <TouchableOpacity
              className="flex-row items-center px-4 py-2 rounded-xl bg-white shadow-sm border border-gray-100"
              onPress={() => onOpenStatus(item)}
            >
              <MaterialCommunityIcons name="flag-outline" size={12} color="#ef4444" />
              <Text className="ml-2 text-red-500 font-bold text-[8.5px] uppercase tracking-widest">Report Problem</Text>
              {patientReportCount > 0 && (
                <View className="ml-2 min-w-[18px] h-[18px] px-1.5 rounded-full bg-red-50 border border-red-100 items-center justify-center">
                  <Text className="text-red-600 font-black text-[8px]">{patientReportCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* re-open sensitive section for action buttons */}
        <View style={{ position: 'relative', overflow: 'hidden', borderRadius: 20 }}>

          {/* 🔒 COMPLETED OVERLAY — dims upper card body, rating/report block below stays active */}
          {item.user_status === 'completed' && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: 'rgba(248, 250, 252, 0.82)',
                borderRadius: 16,
                zIndex: 10,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ alignItems: 'center', opacity: 0.7 }}>
                <MaterialCommunityIcons name="lock-check" size={32} color="#059669" />
                <Text style={{ color: '#059669', fontWeight: '900', fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', marginTop: 6 }}>Order Locked</Text>
              </View>
            </View>
          )}

          {item.user_status !== 'completed' && (
            <View className="flex-row gap-2 mb-4">

              {/* ✅ STORE: Add Price (only before quote, and only if not already responded) */}
              {!isAccepted && !isRejected && !item.is_locked && !item.has_responded && !item.last_refresh_requested_at && (
                <TouchableOpacity
                  onPress={() => onAddPrice(item)}
                  className="flex-[2] bg-slate-950 py-3 rounded-[1.1rem] flex-row justify-center items-center shadow-lg shadow-slate-300 active:bg-slate-800"
                >
                  <MaterialCommunityIcons name="plus-circle-outline" size={15} color="#10b981" />
                  <Text className="text-white font-black text-[10px] ml-1.5 uppercase tracking-[1.2px]">
                    Add Price Quote
                  </Text>
                </TouchableOpacity>
              )}

              {/* ✅ STORE: Verify Stock (ONLY when user requested refresh) */}
              {!isAccepted && !isRejected && !item.is_locked && item.last_refresh_requested_at && (
                <TouchableOpacity
                  onPress={() => onVerifyStock(item.id)}
                  className="flex-[2] bg-blue-600 py-3 rounded-[1.1rem] flex-row justify-center items-center shadow-lg shadow-blue-200 active:bg-blue-700"
                >
                  <MaterialCommunityIcons name="refresh" size={15} color="white" />
                  <Text className="text-white font-black text-[10px] ml-1.5 uppercase tracking-[1.2px]">
                    Verify Stock Available
                  </Text>
                </TouchableOpacity>
              )}

              {/* ✅ AFTER ACCEPT → OFFER-STYLE TOOLBAR */}
              {(isAccepted || item.is_locked) && (
                <View className="flex-1 flex-row items-center justify-between pt-3 border-t border-slate-100/80">
                  <TouchableOpacity
                    onPress={() => onOpenStatus(item)}
                    className="px-4 py-2 bg-emerald-50 border border-emerald-100 rounded-full flex-row items-center active:bg-emerald-100"
                  >
                    <MaterialCommunityIcons name={hasStoreSubmittedReport ? "check-circle-outline" : "flag-outline"} size={15} color="#059669" />
                    <Text className="text-emerald-700 font-black text-[9px] ml-1.5 tracking-widest uppercase" numberOfLines={1}>{reportButtonLabel}</Text>
                    {hasStoreSubmittedReport && patientReportCount > 0 && (
                      <View className="w-1.5 h-1.5 rounded-full bg-emerald-500 ml-1.5" />
                    )}
                  </TouchableOpacity>

                  <View className="flex-row items-center gap-1.5">
                    <TouchableOpacity
                      onPress={() => onStartChat(item)}
                      className="w-[34px] h-[34px] justify-center items-center bg-slate-50 border border-slate-100 rounded-full shadow-sm active:bg-slate-100"
                    >
                      <MaterialCommunityIcons name="chat-outline" size={16} color="#64748b" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => Linking.openURL(`tel:${item.user_mobile}`)}
                      className="w-[34px] h-[34px] justify-center items-center bg-slate-50 border border-slate-100 rounded-full shadow-sm active:bg-slate-100"
                    >
                      <MaterialCommunityIcons name="phone-outline" size={16} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

            </View>
          )}

          {/* 🚦 Store Progress & Cancel — shown after accepted/processing */}
          {(isAccepted || isProcessing || isLocked) && !isRejected && item.user_status !== 'completed' && item.user_status !== 'cancelled' && (
            <View className="bg-slate-50 border border-slate-100 rounded-[1.25rem] p-3.5 shadow-sm shadow-slate-100">
              <View className="flex-row items-center justify-between mb-2.5">
                <View className="flex-row items-center">
                  <View className="w-7 h-7 rounded-lg bg-white items-center justify-center border border-slate-200">
                    <MaterialCommunityIcons name="clipboard-check-outline" size={14} color="#0f172a" />
                  </View>
                  <View className="ml-2.5">
                    <Text className="text-slate-950 text-[9px] font-black uppercase tracking-[1.6px]">Fulfilment Actions</Text>
                    <Text className="text-slate-400 text-[7.5px] font-bold uppercase tracking-[1.2px] mt-0.5">Next operational step</Text>
                  </View>
                </View>
              </View>

              <View className="flex-row gap-2">
                {!item.is_processing_started && (
                  <TouchableOpacity
                    onPress={() => onStoreUpdateProgress(item.response_id || item.id, 'start_processing')}
                    className="flex-[2.1] py-3 bg-slate-950 rounded-[1.05rem] flex-row justify-center items-center shadow-lg shadow-slate-200 active:bg-slate-800"
                  >
                    <MaterialCommunityIcons name="script-text-outline" size={14} color="#34d399" />
                    <Text className="text-white font-black text-[8.5px] uppercase tracking-[1.4px] ml-1.5">Start Billing</Text>
                  </TouchableOpacity>
                )}

                {item.is_processing_started && !item.is_packed && (
                  <TouchableOpacity
                    onPress={() => onStoreUpdateProgress(item.response_id || item.id, 'mark_packed')}
                    className="flex-[2.1] py-3 bg-amber-500 rounded-[1.05rem] flex-row justify-center items-center shadow-lg shadow-amber-100 active:bg-amber-600"
                  >
                    <MaterialCommunityIcons name="package-variant-closed" size={14} color="white" />
                    <Text className="text-white font-black text-[8.5px] uppercase tracking-[1.4px] ml-1.5">Packed / Ready</Text>
                  </TouchableOpacity>
                )}

                {item.is_packed && !isLocked && (
                  <TouchableOpacity
                    onPress={() => onStoreUpdateProgress(item.response_id || item.id, 'mark_locked')}
                    className="flex-[2.1] py-3 bg-slate-950 rounded-[1.05rem] flex-row justify-center items-center shadow-lg shadow-slate-200 active:bg-slate-800"
                  >
                    <MaterialCommunityIcons name={item.delivery_option === 'online' ? 'truck-delivery' : 'lock-check-outline'} size={14} color="#34d399" />
                    <Text className="text-emerald-300 font-black text-[8.5px] uppercase tracking-[1.4px] ml-1.5">
                      {item.delivery_option === 'online' ? 'Out for Delivery' : 'Ready Pickup'}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Store Cancel */}
                {item.user_status !== 'locked' && (
                  <TouchableOpacity
                    onPress={() => onStoreCancel(item)}
                    className="flex-1 py-3 bg-white rounded-[1.05rem] flex-row justify-center items-center border border-red-100 shadow-sm shadow-red-50 active:bg-red-50"
                  >
                    <MaterialCommunityIcons name="close-circle-outline" size={13} color="#ef4444" />
                    <Text className="text-red-500 font-black text-[7.5px] uppercase tracking-[1px] ml-1">Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>

              {item.user_status === 'locked' && (
                <TouchableOpacity
                  onPress={() => onStoreUpdateProgress(item.response_id || item.id, 'mark_completed')}
                  className="mt-2.5 py-3 bg-emerald-600 rounded-[1.05rem] flex-row justify-center items-center shadow-lg shadow-emerald-100 active:bg-emerald-700"
                >
                  <MaterialCommunityIcons name="check-decagram" size={14} color="white" />
                  <Text className="text-white font-black text-[8.5px] uppercase tracking-[1.4px] ml-1.5">Complete / Dispensed</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {item.user_status === 'completed' && (
            <View className="mb-4 mt-2">
              <View className="bg-slate-900 rounded-[1.5rem] p-5 border border-emerald-900 shadow-2xl shadow-emerald-900/30 overflow-hidden">
                <View className="absolute -right-4 -top-4 w-24 h-24 bg-emerald-500/10 rounded-full" />
                <View className="flex-row items-center justify-between mb-4">
                  <View>
                    <Text className="text-emerald-400 font-black text-[10px] uppercase tracking-[3px]">Delivered Successfully</Text>
                    <View className="flex-row items-center mt-1">
                      <MaterialCommunityIcons name="lock" size={14} color="#10b981" />
                      <Text className="text-white font-bold text-lg tracking-tight ml-1.5">COMPLETED</Text>
                    </View>
                  </View>
                  <MaterialCommunityIcons name="check-decagram" size={32} color="#10b981" />
                </View>

                {item.user_rating ? (
                  <View className="bg-emerald-500/20 rounded-xl p-4 border border-emerald-500/30">
                    {/* Stars Row */}
                    <View className="flex-row items-center mb-2">
                      {[1, 2, 3, 4, 5].map(star => (
                        <MaterialCommunityIcons
                          key={star}
                          name={star <= item.user_rating.rating ? 'star' : 'star-outline'}
                          size={18}
                          color={star <= item.user_rating.rating ? '#fbbf24' : '#475569'}
                          style={{ marginRight: 2 }}
                        />
                      ))}
                      <Text className="text-emerald-300 font-black text-sm ml-2">{item.user_rating.rating}/5</Text>
                    </View>
                    {/* Review text */}
                    {item.user_rating.review ? (
                      <Text className="text-emerald-100 font-bold text-xs italic leading-4">
                        "{item.user_rating.review}"
                      </Text>
                    ) : (
                      <Text className="text-emerald-400/60 font-bold text-[10px] italic">No written review</Text>
                    )}
                  </View>
                ) : (
                  <View className="bg-white/5 border border-white/10 rounded-xl py-3.5 flex-row justify-center items-center">
                    <MaterialCommunityIcons name="star-outline" size={16} color="#475569" />
                    <Text className="text-slate-500 font-black text-[10px] uppercase tracking-[2px] ml-2">
                      Awaiting Patient Review
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* 🔒 Unverified Store Overlay — solid overlay for Android */}
          {!isVerified && (
            <View
              style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                borderRadius: 20,
                backgroundColor: 'rgba(10, 18, 32, 0.94)',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <View style={{ alignItems: 'center', paddingHorizontal: 24 }}>
                <View style={{
                  width: 52, height: 52, borderRadius: 16,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  alignItems: 'center', justifyContent: 'center',
                  marginBottom: 10,
                  borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)'
                }}>
                  <MaterialCommunityIcons name="lock" size={26} color="#10b981" />
                </View>
                <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13, letterSpacing: 1.5, textTransform: 'uppercase', textAlign: 'center' }}>
                  Verification Required
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 10, fontWeight: '600', textAlign: 'center', marginTop: 4, marginBottom: 4 }}>
                  Verify your store to view patient details & send quotes
                </Text>
                <TouchableOpacity
                  onPress={() => router.push('/(sellerTabs)/settings')}
                  style={{
                    backgroundColor: '#10b981', paddingVertical: 10, paddingHorizontal: 24,
                    borderRadius: 50, flexDirection: 'row', alignItems: 'center'
                  }}
                >
                  <MaterialCommunityIcons name="check-decagram" size={14} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '900', fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase', marginLeft: 6 }}>
                    Verify Now
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

        </View>{/* end sensitive section */}

        {/* <View className="flex-row gap-3 mb-6">
          {!isAccepted && !isRejected && !item.is_locked && (
            <TouchableOpacity
              onPress={() => item.last_refresh_requested_at ? onVerifyStock(item.id) : onAddPrice(item)}
              className="flex-[2] bg-slate-900 py-4.5 rounded-[1.25rem] flex-row justify-center items-center shadow-lg shadow-gray-100 active:bg-slate-800"
            >
              <MaterialCommunityIcons name={item.last_refresh_requested_at ? "refresh" : "plus-circle-outline"} size={16} color="#10b981" />
              <Text className="text-white font-bold text-xs ml-2.5 tracking-widest uppercase">
                {item.last_refresh_requested_at ? 'Verify Stock Available' : 'Add Price Quote'}
              </Text>
            </TouchableOpacity>
          )}

          {(isAccepted || item.is_locked) && (
            <>
              <TouchableOpacity
                onPress={() => onStartChat(item)}
                className="w-12 bg-blue-600 py-4.5 rounded-[1.25rem] justify-center items-center shadow-xl shadow-blue-100 active:bg-blue-700"
              >
                <MaterialCommunityIcons name="chat" size={18} color="white" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => Linking.openURL(`tel:${item.user_mobile}`)}
                className="w-12 bg-emerald-600 py-4.5 rounded-[1.25rem] justify-center items-center shadow-xl shadow-emerald-100 active:bg-emerald-700"
              >
                <MaterialCommunityIcons name="phone" size={18} color="white" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onOpenStatus(item)}
                className="w-12 bg-white border border-gray-200 rounded-[1.25rem] justify-center items-center shadow-lg shadow-gray-100 active:bg-gray-50"
              >
                <MaterialCommunityIcons name="bullseye-arrow" size={18} color="#0f172a" />
              </TouchableOpacity>
            </>
          )}
        </View> */}
      </View>
    </View>
  );
});
PrescriptionCard.displayName = 'PrescriptionCard';

export default function Prescription() {
  const reportOptions = [
    "Patient did not answer call",
    "Patient gave wrong information",
    "Patient number is invalid",
    "Patient cancelled after confirmation",
    "Address or location issue",
    "Suspected fake enquiry",
  ];

  const BASE_URL = Constants.expoConfig?.extra?.BASE_URL || '';
  const { user, token } = useSelector((state: RootState) => state.user);
  const dispatch = useDispatch<AppDispatch>();
  const [data, setData] = useState<ResponseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterCrossIcon, setFilterCrossIcon] = useState(false);

  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [nextPageUrl, setNextPageUrl] = useState<string | null>(null);
  const [isLastPage, setIsLastPage] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [currentItem, setCurrentItem] = useState<ResponseItem | null>(null);
  const [prescriptionDetail, setPrescriptionDetail] = useState<any>(null);
  const [medicines, setMedicines] = useState<{ medicine_name: string; price: string; is_available: boolean; medicine_brand: string; medicine_type: string }[]>([
    { medicine_name: '', price: '', is_available: true, medicine_brand: '', medicine_type: 'brand' },
  ]);
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [sortFilterSheetOpen, setSortFilterSheetOpen] = useState(false);
  const isFocused = useIsFocused();
  const startDateRef = useRef<Date | null>(null);
  const endDateRef = useRef<Date | null>(null);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);

  // Store cancel modal states
  const [storeCancelModalVisible, setStoreCancelModalVisible] = useState(false);
  const [storeCancelTargetId, setStoreCancelTargetId] = useState<number | null>(null);
  const [storeCancelReason, setStoreCancelReason] = useState('');
  const [storeCancelLoading, setStoreCancelLoading] = useState(false);
  const [completionOtpModalVisible, setCompletionOtpModalVisible] = useState(false);
  const [completionOtpTargetId, setCompletionOtpTargetId] = useState<number | null>(null);
  const [completionOtpInput, setCompletionOtpInput] = useState('');
  const [completionOtpLoading, setCompletionOtpLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState<{ mode: 'start' | 'end'; visible: boolean }>({
    mode: 'start',
    visible: false,
  });
  const [totalPrice, setTotalPrice] = useState('');
  const [note, setNote] = useState('');
  const [quotationScenario, setQuotationScenario] = useState('exact_brand');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [expandedMedIdx, setExpandedMedIdx] = useState<number | null>(null);

  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [pendingRatingOrder, setPendingRatingOrder] = useState<any>(null);

  useEffect(() => {
    startDateRef.current = startDate;
  }, [startDate]);

  useEffect(() => {
    endDateRef.current = endDate;
  }, [endDate]);
  const handleDateChange = (_event: any, selectedDate?: Date) => {
    setShowDatePicker({ ...showDatePicker, visible: false });
    if (selectedDate) {
      if (showDatePicker.mode === 'start') {
        setStartDate(selectedDate);
      } else {
        setEndDate(selectedDate);
      }
    }
  };
  useEffect(() => {
    if (!token || !user) {
      dispatch(fetchUserProfile());
    }
  }, [dispatch, token, user]);


  // const fetchResponses = useCallback(async (pageNum: number, append = false) => {
  //   if (!token || !userId) return;
  //   try {
  //     append ? setLoadingMore(true) : setLoading(true);
  //     setError(null);

  //     let url = `${BASE_URL}/api/nearby-prescriptions/?page=${pageNum}&page_size=10`;

  //     if (startDateRef.current) {
  //       const formattedStart = startDateRef.current.toISOString().split('T')[0];
  //       console.log("formattedStart--", formattedStart)

  //       url += `&start_date=${formattedStart}`;
  //     }

  //     if (endDateRef.current) {
  //       const formattedEnd = endDateRef.current.toISOString().split('T')[0];
  //       console.log("formattedEnd--", formattedEnd)

  //       url += `&end_date=${formattedEnd}`;
  //     }

  //     const response = await axios.get(url, {
  //       headers: { Authorization: `Bearer ${token}` },
  //     });

  //     const newResults = response.data.results;
  //     setData(prev => (append ? [...prev, ...newResults] : newResults));
  //     setPage(pageNum);
  //     setNextPageUrl(response.data.next);
  //     setIsLastPage(response.data.page >= response.data.total_pages);
  //   } catch (err) {
  //     console.error('Error fetching responses:', err);
  //     setError('Failed to load data');
  //   } finally {
  //     append ? setLoadingMore(false) : setLoading(false);
  //   }
  // }, [BASE_URL, token, userId]);
  const fetchResponses = useCallback(async (pageNum: number, append = false, overrideStart?: Date | null, overrideEnd?: Date | null) => {
    if (!token || !user) return;

    append ? setLoadingMore(true) : setLoading(true);
    setError(null);

    try {
      let url = `${BASE_URL}/api/nearby-prescriptions/?page=${pageNum}&page_size=10`;

      // Use overrides if provided, otherwise fallback to refs
      const finalStart = overrideStart !== undefined ? overrideStart : startDateRef.current;
      const finalEnd = overrideEnd !== undefined ? overrideEnd : endDateRef.current;

      if (finalStart) {
        const formattedStart = formatLocalDateParam(finalStart);
        url += `&start_date=${formattedStart}`;
      }

      if (finalEnd) {
        const formattedEnd = formatLocalDateParam(finalEnd);
        url += `&end_date=${formattedEnd}`;
      }

      const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const newResults = response.data?.results ?? [];
      // ✅ Append or reset data
      setData(prev => (append ? [...prev, ...newResults] : newResults));
      setPage(pageNum);
      setNextPageUrl(response.data?.next || null);
      setIsLastPage(response.data?.page >= response.data?.total_pages);

    } catch (err: any) {
      if (append && err.response?.status === 404) {
        setIsLastPage(true);
        return;
      }

      const errorMessage = err.response?.data?.error || 'Failed to load data. Please check your connection.';
      setError(errorMessage);
      Toast.show({
        type: 'error',
        text1: 'Sync Failed',
        text2: errorMessage,
        position: 'bottom',
      });
    } finally {
      append ? setLoadingMore(false) : setLoading(false);
    }
  }, [BASE_URL, token, user]);

  const ws = useRef<WebSocket | null>(null);
  const seenEventIds = useRef<Set<string>>(new Set());
  const lastSeqMap = useRef<Map<number, number>>(new Map()); // id -> seq

  useEffect(() => {
    if (!token || !user) return;

    const connectWS = () => {
      const wsUrl = `${BASE_URL.replace(/^http/, 'ws')}/ws/store-orders/?token=${token}`;
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => console.log("🚀 Store WS Connected");
      ws.current.onclose = () => {
        console.log("⚠️ Store WS Disconnected, retrying...");
        setTimeout(connectWS, 3000);
      };

      ws.current.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type !== 'fulfillment_update') return;

          // 🛡️ Elite Reliability: Idempotency
          const eventId = msg.event_id;
          if (eventId) {
            if (seenEventIds.current.has(eventId)) return;
            seenEventIds.current.add(eventId);
            if (seenEventIds.current.size > 500) {
              const iter = seenEventIds.current.values();
              const oldestValue = iter.next().value;
              if (oldestValue !== undefined) {
                seenEventIds.current.delete(oldestValue);
              }
            }
          }

          const action = msg.action;
          const payload = msg.data;

          if (action === 'new_prescription') {
            // New order alert
            setData(prev => {
              if (prev.some(item => item.id === payload.id)) return prev;
              Toast.show({
                type: 'info',
                text1: '🔔 New Prescription Request',
                text2: 'A new patient order has arrived. Tap to verify.',
                position: 'top',
                visibilityTime: 5000,
              });
              return [payload as ResponseItem, ...prev];
            });
          } else if (action === 'status_change' || action === 'refresh_request') {
            // Live update for existing order
            const seq = msg.seq;
            const itemId = payload.response_id || payload.id;
            const prescriptionId = payload.prescription_id;

            if (seq) {
              const lastSeq = lastSeqMap.current.get(itemId) || 0;
              if (seq < lastSeq) return;
              lastSeqMap.current.set(itemId, seq);
            }

            setData(prev => prev.map(item => {
              if (
                (item.response_id && item.response_id === itemId) ||
                item.id === itemId ||
                (prescriptionId && item.id === prescriptionId)
              ) {
                // Ensure we don't overwrite the prescription 'id' with the response 'id'
                const { id: payloadId, ...safePayload } = payload;
                return {
                  ...item,
                  ...safePayload,
                  response_id: payloadId || item.response_id,
                  has_responded: true // If we got a status change, they definitely responded
                };
              }
              return item;
            }));
          } else if (action === 'new_chat_message') {
            console.log("[DEBUG] Store WS received new_chat_message:", payload);
            Toast.show({
              type: 'info',
              text1: `💬 ${payload.sender_name}`,
              text2: payload.text,
              position: 'bottom',
              visibilityTime: 4000
            });
          }
        } catch (err) {
          console.error("Store WS Parse Error:", err);
        }
      };
    };

    connectWS();
    return () => {
      if (ws.current) {
        ws.current.onclose = null;
        ws.current.close();
      }
    };
  }, [token, user, BASE_URL]);


  // useEffect(() => {
  //   if (isFocused && token && userId) {

  //     fetchResponses(1, false);
  //   }
  // }, [isFocused, token, userId]);
  useFocusEffect(
    useCallback(() => {
      if (token && user) {
        setStartDate(null);
        setEndDate(null);
        setPage(1);
        setFilterSheetVisible(false);

        setTimeout(() => {
          fetchResponses(1, false);
        }, 100);
      } else {
        console.log("⚠️ Token or user missing");
      }
    }, [token, user, fetchResponses])
  );

  const checkPendingRatings = async () => {
    if (!token) return;
    try {
      const response = await axios.get(`${BASE_URL}/api/ratings/pending/`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.data.results && response.data.results.length > 0) {
        setPendingRatingOrder(response.data.results[0]);
        setRatingModalVisible(true);
      }
    } catch (error) {
      console.log("Pending rating check for store failed:", error);
    }
  };

  useEffect(() => {
    if (isFocused && token) {
      const timer = setTimeout(checkPendingRatings, 2000);
      return () => clearTimeout(timer);
    }
  }, [isFocused, token]);

  const fetchPrescriptionDetails = async (id: number) => {

    try {
      const url = `${BASE_URL}/api/prescription/${id}/`;
      const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPrescriptionDetail(response.data);
    } catch (error) {
      console.error("Error fetching prescription detail:", error);
      Toast.show({
        type: 'error',
        text1: 'Load Failed',
        text2: 'Could not fetch prescription details.',
        position: 'bottom'
      });
    }
  };

  const handleAddPrice = (item: ResponseItem) => {
    setCurrentItem(item);
    setMedicines([{ medicine_name: '', price: '', is_available: true, medicine_brand: '', medicine_type: 'brand' }]); // or load default from item if available
    setShowPriceModal(true);
    fetchPrescriptionDetails(item.id); // Fetch details
  };
  const [showItemsModal, setShowItemsModal] = useState(false);



  const handleSubmit = async () => {
    if (!totalPrice) {
      Toast.show({
        type: 'error',
        text1: 'Input Required',
        text2: 'Please enter the total price.',
        position: 'bottom'
      });
      return;
    }

    const prescription = prescriptionDetail?.prescription;

    if (!prescription?.user_id || !prescription?.id) {
      Toast.show({
        type: 'error',
        text1: 'Logic Error',
        text2: 'Missing user or prescription information.',
        position: 'bottom'
      });
      return;
    }


    const formData = new FormData();
    formData.append('response_text', note || '');
    formData.append('total_amount', totalPrice.toString());
    formData.append('prescription_id', prescription.id.toString());
    formData.append('quotation_scenario', quotationScenario);

    // Safety Hub: Double check that at least one item is available before submission
    const availableCount = medicines.filter(m => m.is_available).length;
    if (availableCount === 0) {
      Toast.show({
        type: 'error',
        text1: 'Zero Availability',
        text2: 'At least one medicine must be available to send a quote.',
        position: 'bottom'
      });
      return;
    }

    formData.append('medicines', JSON.stringify(medicines));


    for (const [key, value] of formData.entries()) {
      console.log(`${key}:`, value);
    }

    try {



      const url = `${BASE_URL}/api/user/${prescription.user_id}/send-response/`;
      const response = await axios.post(url, formData, {
        headers: {
          'Content-Type': 'multipart/form-data', // ✅ This is needed for axios, not fetch
          Authorization: `Bearer ${token}`,
        },
      });

      Toast.show({
        type: 'success',
        text1: 'Quote Transmitted!',
        text2: 'Your pricing has been sent to the patient.',
        position: 'bottom',
        visibilityTime: 3000,
      });

      setShowPriceModal(false);
      setTotalPrice('');
      setNote('');
      setQuotationScenario('exact_brand');
      setMedicines([{ medicine_name: '', price: '', is_available: true, medicine_brand: '', medicine_type: 'brand' }]);

      // ✅ Added delay to ensure user sees the success toast before navigation
      setTimeout(() => {
        router.push('/history');
      }, 1500);
      // console.log("response--", response)
      // const data = await res.json();

      // if (res.ok) {
      //   alert("Response submitted successfully!");
      //   setShowPriceModal(false);
      //   setTotalPrice('');
      //   setNote('');
      //   setMedicines([{ name: '', price: '' }]);
      //   fetchResponses(1, false); // reload list
      // } else {
      //   console.error(data);
      //   alert(data?.detail || 'Failed to submit response.');
      // }

    } catch (error) {
      console.error(error);
      Toast.show({
        type: 'error',
        text1: 'Submission Failed',
        text2: 'Something went wrong. Please try again later.',
        position: 'bottom'
      });
    }
  };

  const handleStartChat = (item: ResponseItem) => {
    // Lazy Navigation: Navigate to id '0' and pass context
    router.push({
      pathname: '/chat/[id]',
      params: {
        id: item.chat_thread_id?.toString() || '0',
        user_id: item.user_id,
        prescription_id: item.id,
        prescription_image: item.image, // Pass image for immediate context
        storeName: item.user_name || 'Patient'
      }
    } as any);
  };

  const handleVerifyStock = async (id: number) => {
    try {
      setLoading(true);
      await axios.post(`${BASE_URL}/api/responses/${id}/verify-stock/`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      Toast.show({
        type: 'success',
        text1: 'Stock Verified!',
        text2: 'The patient has been notified that your offer is valid.',
        position: 'bottom'
      });
      await fetchResponses(1, false); // ← await so list refreshes instantly
    } catch (error) {
      console.error("verify stock error:", error);
      Toast.show({
        type: 'error',
        text1: 'Verification Failed',
        text2: 'Could not update stock status. Please try again.',
        position: 'bottom'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStoreUpdateProgress = async (id: number, action: string) => {
    try {
      setLoading(true);
      const response = await axios.post(`${BASE_URL}/api/responses/${id}/progress/`, { action }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (action === 'mark_completed' && response.data?.otp_required) {
        setCompletionOtpTargetId(response.data.response_id || id);
        setCompletionOtpInput('');
        setCompletionOtpModalVisible(true);
        Toast.show({
          type: 'success',
          text1: 'OTP Sent',
          text2: 'Ask the customer for the completion OTP.',
          position: 'bottom'
        });
        await fetchResponses(1, false);
        return;
      }
      Toast.show({
        type: 'success',
        text1: 'Progress Updated',
        text2: 'Order status has been updated successfully.',
        position: 'bottom'
      });
      await fetchResponses(1, false);
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Could not update progress.';
      Toast.show({
        type: 'error',
        text1: 'Update Failed',
        text2: msg,
        position: 'bottom'
      });
    } finally {
      setLoading(false);
    }
  };

  const verifyCompletionOtp = async () => {
    if (!completionOtpTargetId || completionOtpInput.trim().length < 4) {
      Toast.show({ type: 'error', text1: 'Enter OTP', text2: 'Ask the customer for the OTP shown in their app.', position: 'bottom' });
      return;
    }
    try {
      setCompletionOtpLoading(true);
      await axios.post(
        `${BASE_URL}/api/responses/${completionOtpTargetId}/completion-otp/verify/`,
        { otp: completionOtpInput.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Toast.show({
        type: 'success',
        text1: 'Order Completed',
        text2: 'Customer OTP verified successfully.',
        position: 'bottom'
      });
      setCompletionOtpModalVisible(false);
      setCompletionOtpTargetId(null);
      setCompletionOtpInput('');
      await fetchResponses(1, false);
    } catch (error: any) {
      const msg = error.response?.data?.error || 'OTP verification failed.';
      Toast.show({ type: 'error', text1: 'Invalid OTP', text2: msg, position: 'bottom' });
    } finally {
      setCompletionOtpLoading(false);
    }
  };

  const executeStoreCancel = async () => {
    if (!storeCancelTargetId) return;
    if (!storeCancelReason.trim()) {
      Toast.show({ type: 'error', text1: 'Reason Required', text2: 'Please provide a reason to cancel.', position: 'bottom' });
      return;
    }

    try {
      setStoreCancelLoading(true);
      await axios.post(`${BASE_URL}/api/responses/${storeCancelTargetId}/store-cancel/`,
        { reason: storeCancelReason.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setStoreCancelModalVisible(false);
      Toast.show({ type: 'success', text1: 'Order Cancelled', text2: 'You have cancelled the order.', position: 'bottom' });
      await fetchResponses(1, false);
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Could not cancel order.';
      Toast.show({ type: 'error', text1: 'Cannot Cancel', text2: msg, position: 'bottom' });
    } finally {
      setStoreCancelLoading(false);
    }
  };

  const handleStoreCancel = (item: ResponseItem) => {
    setStoreCancelTargetId(item.id);
    setStoreCancelReason('');
    setStoreCancelModalVisible(true);
  };

  useEffect(() => {
    console.log("startDate--", startDate);
  }, [startDate]);

  useEffect(() => {
    console.log("endDate--", endDate?.toISOString());
  }, [endDate]);




  const [modalReportVisible, setReportModalVisible] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [currentReportItem, setCurrentReportItem] = useState<ResponseItem | null>(null);
  const [SelectedReportId, setSelectedReportId] = useState<number | null>(null);

  const submitReport = async () => {
    const trimmedReason = selectedReportReason.trim();
    const trimmedDetails = reportDetails.trim();
    if (!SelectedReportId || (!trimmedReason && !trimmedDetails)) {
      Toast.show({
        type: 'error',
        text1: 'Report Required',
        text2: 'Please select or enter a report before submitting.',
        position: 'bottom'
      });
      return;
    }

    try {
      setReportSubmitting(true);
      const note = [
        trimmedReason ? `Reason: ${trimmedReason}` : '',
        trimmedDetails ? `Details: ${trimmedDetails}` : '',
      ].filter(Boolean).join('\n');
      const payload = { note };
      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        }
      };
      try {
        await axios.post(reportUrl(SelectedReportId), payload, config);
      } catch (err: any) {
        if (err.response?.status !== 404) throw err;
        await axios.post(reportUrl(SelectedReportId, true), payload, config);
      }


      Toast.show({
        type: 'success',
        text1: 'Report Submitted',
        text2: 'Your report has been recorded.',
        position: 'bottom',
      });
      // Optionally clear note or close modal
      setSelectedReportReason("");
      setReportDetails("");
      fetchResponses(1, false);

      setReportModalVisible(false);
    } catch (error) {
      console.error("Error submitting report:", error);
      Toast.show({
        type: 'error',
        text1: 'Report Failed',
        text2: 'Could not submit report.',
        position: 'bottom'
      });
    } finally {
      setReportSubmitting(false);
    }
  };
  const [storeReports, setStoreReports] = useState<{ note: string; created_at: string }[]>([]);
  const [storeReportCount, setStoreReportCount] = useState(0);

  const reportUrl = (id: number, legacy = false) =>
    `${BASE_URL}/api/responses/${id}/${legacy ? 'store-contact-note' : 'report'}/`;

  const fetchStoreReports = async (responseId: number) => {
    try {
      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      };
      let res;
      try {
        res = await axios.get(reportUrl(responseId), config);
      } catch (err: any) {
        if (err.response?.status !== 404) throw err;
        res = await axios.get(reportUrl(responseId, true), config);
      }
      setStoreReports(res.data.reports || []);
      setStoreReportCount(res.data.count || 0);
    } catch (err) {
      console.error("Failed to fetch store reports", err);
    }
  };
  const renderItem = useCallback(({ item }: { item: ResponseItem }) => (
    <PrescriptionCard
      item={item}
      BASE_URL={BASE_URL}
      isVerified={user?.is_verified ?? false}
      onImagePress={setSelectedImage}
      onAddPrice={handleAddPrice}
      onStartChat={handleStartChat}
      onVerifyStock={handleVerifyStock}
      onStoreUpdateProgress={handleStoreUpdateProgress}
      onStoreCancel={handleStoreCancel}
      onOpenStatus={(item) => {
        setReportModalVisible(true);
        setSelectedReportId(item.id);
        setCurrentReportItem(item);
        setSelectedReportReason("");
        setReportDetails("");
        fetchStoreReports(item.id);
      }}
    />
  ), [BASE_URL, user?.is_verified, handleAddPrice, handleStartChat]);

  const currentPatientReportText = currentReportItem?.user_report_note || currentReportItem?.user_contact_note;
  const currentPatientReportCount = currentReportItem?.user_report_count || (currentPatientReportText ? 1 : 0);

  return (
    <>


      <View className="flex-1 bg-slate-100">
        {/* ===== Premium Header (Synced with Offer Theme) ===== */}
        <View className="relative overflow-hidden z-50">
          <LinearGradient
            colors={['#0f172a', '#1e293b', '#064e3b']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="absolute inset-0 rounded-bl-[5rem] rounded-br-[8rem]"
          />
          <View className="pt-8 pb-4 px-8 relative z-10">
            <View className="flex-row items-center justify-between mb-8">
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: 30, fontWeight: '900', color: '#ffffff', letterSpacing: 3, lineHeight: 34 }}>
                    ENQUIRE
                  </Text>
                  <View style={{ width: 1.5, height: 34, backgroundColor: '#34d399', marginHorizontal: 10, borderRadius: 2, opacity: 0.8 }} />
                  <View style={{ justifyContent: 'center' }}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#34d399', letterSpacing: 2, textTransform: 'uppercase', lineHeight: 13 }}>Prescription</Text>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#ffffff', letterSpacing: 1.5, textTransform: 'uppercase', lineHeight: 13 }}>Requests</Text>
                  </View>
                </View>
                <Text style={{ fontSize: 6.5, fontWeight: '500', color: 'rgba(255,255,255,0.45)', letterSpacing: 2, textTransform: 'uppercase', marginTop: 4 }}>
                  Live Prescription Radar
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => fetchResponses(1, false)}
                className="w-16 h-16 rounded-[1.75rem] bg-white/10 items-center justify-center border border-white/5 shadow-2xl"
              >
                <MaterialCommunityIcons name="refresh" size={28} color="white" />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
              {/* Sort & Filter Button */}
              <TouchableOpacity
                onPress={() => setSortFilterSheetOpen(true)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: activeFilter !== 'all' ? '#059669' : 'rgba(255,255,255,0.12)',
                  borderRadius: 20,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderWidth: activeFilter !== 'all' ? 0 : 1,
                  borderColor: activeFilter !== 'all' ? 'transparent' : 'rgba(255,255,255,0.18)',
                  shadowColor: activeFilter !== 'all' ? '#059669' : 'transparent',
                  shadowOpacity: activeFilter !== 'all' ? 0.5 : 0,
                  shadowRadius: 8,
                  elevation: activeFilter !== 'all' ? 6 : 0,
                }}
              >
                <MaterialCommunityIcons name="tune-variant" size={14} color={activeFilter !== 'all' ? '#ffffff' : '#a7f3d0'} />
                <Text style={{ color: activeFilter !== 'all' ? '#fff' : '#d1fae5', fontSize: 10, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase', marginLeft: 7 }}>
                  {activeFilter !== 'all' ? activeFilter : 'Sort & Filter'}
                </Text>
                {activeFilter !== 'all' && (
                  <TouchableOpacity
                    onPress={() => setActiveFilter('all')}
                    style={{ marginLeft: 8, padding: 2, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10 }}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <MaterialCommunityIcons name="close" size={10} color="#fff" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>

              {(startDate && endDate) ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, elevation: 4 }}>
                  <TouchableOpacity
                    onPress={() => setFilterSheetVisible(true)}
                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 12, paddingRight: 8 }}
                  >
                    <MaterialIcons name="event-note" size={13} color="#059669" />
                    <Text style={{ color: '#059669', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', marginLeft: 5 }}>
                      {startDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – {endDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                    </Text>
                  </TouchableOpacity>
                  <View style={{ width: 1, height: 18, backgroundColor: '#e2e8f0' }} />
                  <TouchableOpacity
                    onPress={() => {
                      setStartDate(null);
                      setEndDate(null);
                      startDateRef.current = null;
                      endDateRef.current = null;
                      fetchResponses(1, false, null, null);
                    }}
                    style={{ paddingVertical: 10, paddingHorizontal: 10 }}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
                  >
                    <MaterialCommunityIcons name="close" size={13} color="#64748b" />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setFilterSheetVisible(true)}
                  style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}
                >
                  <MaterialIcons name="event-note" size={12} color="#a7f3d0" />
                  <Text style={{ color: '#d1fae5', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', marginLeft: 5 }}>Date</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
        {/* ===== Cancel Order Modal (Store) ===== */}
        <Modal animationType="fade" transparent visible={storeCancelModalVisible}>
          <View className="flex-1 bg-gray-950/70 justify-center px-6">
            <View className="bg-white rounded-[2.5rem] p-8 shadow-2xl">
              <View className="items-center mb-6">
                <View className="w-14 h-14 bg-red-50 rounded-[1.5rem] items-center justify-center mb-4">
                  <MaterialCommunityIcons name="close-circle-outline" size={28} color="#ef4444" />
                </View>
                <Text className="text-xl font-black text-gray-900 tracking-tighter">Cancel Order?</Text>
                <Text className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                  Reason is strictly mandatory
                </Text>
              </View>

              <View className="mb-6">
                <Text className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2 ml-1">
                  Cancellation Reason
                </Text>
                <TextInput
                  value={storeCancelReason}
                  onChangeText={setStoreCancelReason}
                  placeholder="e.g. Out of stock, Not serving this area..."
                  placeholderTextColor="#94a3b8"
                  className="bg-gray-50 border border-gray-100 rounded-2xl p-4 text-gray-900 text-sm font-medium"
                  multiline
                  numberOfLines={3}
                  style={{ textAlignVertical: 'top' }}
                />
              </View>

              <View className="flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setStoreCancelModalVisible(false)}
                  className="flex-1 py-4 bg-gray-100 rounded-[1.25rem] items-center"
                >
                  <Text className="text-gray-700 font-bold text-xs uppercase tracking-widest">Keep Order</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={executeStoreCancel}
                  disabled={storeCancelLoading}
                  className="flex-1 py-4 bg-red-500 rounded-[1.25rem] items-center"
                >
                  {storeCancelLoading
                    ? <ActivityIndicator size="small" color="white" />
                    : <Text className="text-white font-bold text-xs uppercase tracking-widest">Confirm Cancel</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={showPriceModal} transparent animationType="slide">
          <View className="flex-1 bg-gray-950/60 justify-end">
            <BlurView intensity={25} tint="dark" className="absolute inset-0" />
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              className="bg-white rounded-t-[3rem] shadow-2xl overflow-hidden"
              style={{ maxHeight: SCREEN_HEIGHT * 0.78 }}
            >
              <View className="items-center py-5"><View className="w-16 h-1 bg-gray-100 rounded-full" /></View>
              <View className="px-10 pb-4 flex-row justify-between items-center border-b border-gray-100">
                <View>
                  <Text className="text-2xl font-black text-gray-900 tracking-tighter uppercase">Send Price Quote</Text>
                  <Text className="text-[9px] font-bold text-emerald-600 uppercase tracking-[3px] mt-1">Direct Patient Response</Text>
                </View>
                <TouchableOpacity onPress={() => setShowPriceModal(false)} className="bg-gray-100 p-4 rounded-2xl"><MaterialCommunityIcons name="close" size={20} color="#1e293b" /></TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} className="p-8 pt-4" contentContainerStyle={{ paddingBottom: 100 }}>
                {/* 1. Patient Info (Premium Address Header) */}
                <View className="mb-6 flex-row items-center bg-slate-900 p-5 rounded-3xl shadow-xl shadow-slate-300 relative overflow-hidden">
                  <View className="absolute -top-4 -right-4 bg-emerald-500/10 w-24 h-24 rounded-full" />
                  <View className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/30 items-center justify-center z-10">
                    <MaterialCommunityIcons name="account-outline" size={24} color="#34d399" />
                  </View>
                  <View className="ml-4 flex-1 z-10">
                    <Text className="text-xs font-black text-white tracking-widest uppercase mb-1" numberOfLines={1}>{currentItem?.user_name || 'Patient'}</Text>
                    <View className="flex-row items-center">
                      <MaterialCommunityIcons name="map-marker-outline" size={10} color="#94a3b8" />
                      <Text className="text-[9px] text-slate-400 font-bold uppercase tracking-wider ml-1" numberOfLines={1}>{currentItem?.user_address || 'Address not available'}</Text>
                    </View>
                  </View>
                </View>

                {/* 2. Prescription Image */}
                <View className="mb-6 bg-slate-50 p-4 rounded-[2rem] border border-slate-100 shadow-sm">
                  <View className="flex-row items-center mb-4 justify-between">
                    <View className="flex-row items-center">
                      <MaterialCommunityIcons name="pill" size={16} color="#059669" />
                      <Text className="text-[9px] font-black text-emerald-600 uppercase tracking-[3px] ml-3">Prescription Reference</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        const imageUrl = buildMediaUrl(BASE_URL, currentItem?.image);
                        if (imageUrl) setSelectedImage(imageUrl);
                      }}
                      className="bg-emerald-100 px-3 py-1.5 rounded-full flex-row items-center"
                    >
                      <MaterialCommunityIcons name="magnify-plus-outline" size={12} color="#059669" />
                      <Text className="text-[8px] font-black text-emerald-700 uppercase tracking-widest ml-1">Zoom</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={() => {
                      const imageUrl = buildMediaUrl(BASE_URL, currentItem?.image);
                      if (imageUrl) setSelectedImage(imageUrl);
                    }}
                    className="w-full h-[180px] bg-slate-200 rounded-3xl border border-slate-200 shadow-sm overflow-hidden relative"
                  >
                    {currentItem?.image ? (
                      <>
                        <Image
                          source={{ uri: buildMediaUrl(BASE_URL, currentItem.image) || '' }}
                          className="w-full h-full"
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                        <BlurView intensity={30} tint="dark" className="absolute bottom-0 left-0 right-0 py-2 items-center">
                          <Text className="text-white text-[10px] font-bold uppercase tracking-widest">Tap to view full image 🔍</Text>
                        </BlurView>
                      </>
                    ) : (
                      <View className="flex-1 items-center justify-center bg-white">
                        <MaterialCommunityIcons name="image-off-outline" size={40} color="#cbd5e1" />
                        <Text className="text-slate-400 text-[10px] font-bold mt-2 uppercase">No prescription image</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>

                {/* 2. Total Price Input */}
                <LinearGradient
                  colors={['#0f172a', '#064e3b']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  className="p-5 rounded-3xl mb-4 relative overflow-hidden shadow-lg shadow-slate-300"
                >
                  <View className="absolute -top-10 -right-10 bg-emerald-500/10 w-32 h-32 rounded-full" />
                  <Text className="text-[10px] font-black text-emerald-400 uppercase tracking-[3px] mb-2 z-10">
                    Total Amount (INR)
                  </Text>
                  <View className="flex-row items-center z-10">
                    <Text className="text-emerald-500 text-2xl font-bold mr-2">₹</Text>
                    <TextInput
                      value={totalPrice}
                      onChangeText={setTotalPrice}
                      placeholder="0.00"
                      placeholderTextColor="#475569"
                      keyboardType="numeric"
                      className="text-white text-4xl font-black tracking-tighter flex-1 py-1"
                    />
                  </View>
                </LinearGradient>

                {/* 3. Advanced Toggle */}
                <TouchableOpacity
                  onPress={() => setShowAdvanced(!showAdvanced)}
                  className="mb-6 flex-row justify-center items-center py-4 bg-slate-50 rounded-2xl border border-slate-200"
                >
                  <MaterialCommunityIcons name={showAdvanced ? "chevron-up" : "chevron-down"} size={18} color="#475569" />
                  <Text className="text-slate-600 font-bold text-[10px] ml-2 tracking-[2px] uppercase">
                    {showAdvanced ? "Hide Advanced Details" : "Show Advanced Details (Optional)"}
                  </Text>
                </TouchableOpacity>

                {/* 4. Advanced Details Section */}
                {showAdvanced && (
                  <View className="bg-white rounded-[2rem] p-5 border border-slate-100 shadow-sm mb-6">
                    <View className="mb-6">
                      <View className="flex-row items-center mb-4">
                        <View className="w-1 h-4 bg-emerald-500 rounded-full mr-3" />
                        <Text className="text-[9px] font-black text-slate-700 uppercase tracking-[3px]">Availability Scenario</Text>
                      </View>
                      <View className="flex-row flex-wrap gap-2">
                        {[
                          { id: 'exact_brand', label: 'All Brands', sub: 'Exact prescribed', icon: 'check-decagram' },
                          { id: 'all_generic', label: 'All Generics', sub: 'Generic alternatives', icon: 'flask-outline' },
                          { id: 'mixed', label: 'Mixed', sub: 'Brand + Generic', icon: 'layers-outline' },
                          { id: 'substitutes', label: 'Substitutes', sub: 'Alt. brands', icon: 'swap-horizontal' },
                          { id: 'partial', label: 'Partial', sub: 'Some available', icon: 'alert-circle-outline' },
                        ].map((scenario) => {
                          const isSelected = quotationScenario === scenario.id;
                          return (
                            <TouchableOpacity
                              key={scenario.id}
                              onPress={() => setQuotationScenario(scenario.id)}
                              style={{ width: '48%' }}
                              className={`p-2.5 rounded-[1rem] border ${isSelected
                                ? 'bg-slate-900 border-slate-900'
                                : 'bg-slate-50 border-slate-200'
                                }`}
                            >
                              <View className="flex-row items-center mb-1">
                                <View
                                  className={`w-6 h-6 rounded-full items-center justify-center mr-2 ${isSelected ? 'bg-emerald-500/20' : 'bg-slate-200'
                                    }`}
                                >
                                  <MaterialCommunityIcons
                                    name={scenario.icon as any}
                                    size={12}
                                    color={isSelected ? '#34d399' : '#94a3b8'}
                                  />
                                </View>

                                <Text
                                  className={`font-black text-[10px] tracking-tight ${isSelected ? 'text-white' : 'text-slate-800'
                                    }`}
                                >
                                  {scenario.label}
                                </Text>
                              </View>

                              <Text
                                className={`text-[8px] font-semibold ${isSelected ? 'text-emerald-400' : 'text-slate-400'
                                  }`}
                              >
                                {scenario.sub}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={() => setShowItemsModal(true)}
                      className="mb-6 bg-slate-50 border border-slate-200 py-4 rounded-[1.25rem] flex-row justify-center items-center active:bg-slate-100"
                    >
                      <MaterialCommunityIcons name="format-list-bulleted" size={16} color="#059669" />
                      <Text className="text-slate-700 font-bold text-[10px] ml-3 tracking-widest uppercase">Itemized Inventory Details</Text>
                      {medicines.length > 1 && (
                        <View className="ml-3 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <Text className="text-emerald-700 text-[10px] font-black">{medicines.length}</Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    <View className="bg-gray-50 p-2 rounded-[1.5rem] border border-gray-100">
                      <View className="flex-row items-center mb-3">
                        <MaterialCommunityIcons name="chat-outline" size={14} color="#475569" />
                        <Text className="text-[9px] font-bold text-gray-500 uppercase tracking-[3px] ml-2">Internal Notes</Text>
                      </View>
                      <TextInput
                        value={note}
                        onChangeText={setNote}
                        placeholder="e.g. Price negotiable, 1hr delivery..."
                        placeholderTextColor="#94a3b8"
                        multiline
                        numberOfLines={3}
                        className="text-gray-900 font-bold text-xs leading-relaxed min-h-[60px]"
                        textAlignVertical="top"
                      />
                    </View>
                  </View>
                )}
              </ScrollView>

              <View className="absolute bottom-0 left-0 right-0 p-8 pt-4 bg-white/95 border-t border-gray-100 flex-row gap-4">
                <TouchableOpacity onPress={() => setShowPriceModal(false)} className="flex-1 py-4 bg-gray-50 border border-gray-200 rounded-[1.25rem] items-center justify-center">
                  <Text className="text-gray-500 font-bold text-[10px] uppercase tracking-widest">Abort</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    const availableCount = medicines.filter(m => m.is_available).length;
                    if (availableCount === 0) {
                      Toast.show({
                        type: 'error',
                        text1: 'Selection Required',
                        text2: 'Mark at least one medicine as available in Advanced Details.',
                        position: 'bottom'
                      });
                      return;
                    }
                    if (!totalPrice) {
                      Toast.show({
                        type: 'error',
                        text1: 'Price Required',
                        text2: 'Please enter the total amount.',
                        position: 'bottom'
                      });
                      return;
                    }
                    handleSubmit();
                  }}
                  className="flex-[2] py-4 bg-slate-900 rounded-[1.25rem] items-center justify-center shadow-xl shadow-slate-300 active:bg-slate-800"
                >
                  <Text className="text-emerald-400 font-black text-[11px] uppercase tracking-[2px]">Send Quote Now</Text>
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        <FlatList
          data={(() => {
            let list = [...data];
            switch (activeFilter) {
              case 'accepted':
                return list.filter(r => ['accepted', 'processing', 'locked', 'out_for_delivery'].includes(r.user_status || '') || r.is_locked);
              case 'completed':
                return list.filter(r => r.user_status === 'completed');
              case 'reported':
                return list.filter(r => (r.store_report_count && r.store_report_count > 0) || Boolean(r.store_contact_note) || (r.user_report_count && r.user_report_count > 0) || Boolean(r.user_contact_note));
              default:
                return list;
            }
          })()}
          renderItem={renderItem}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 40, paddingBottom: 150 }}
          showsVerticalScrollIndicator={false}
          onEndReached={() => !loadingMore && !isLastPage && fetchResponses(page + 1, true)}
          onEndReachedThreshold={0.5}
          // 💎 Production Tweak: Optimization props for FlatList
          initialNumToRender={5}
          maxToRenderPerBatch={5}
          windowSize={11}
          removeClippedSubviews={Platform.OS === 'android'}
          ListFooterComponent={loadingMore ? <ActivityIndicator size="small" color="#059669" className="py-12" /> : <View className="h-12" />}
          ListEmptyComponent={!loading ? (
            <View className="mt-40 items-center px-10">
              {error ? (
                <>
                  <View className="w-24 h-24 bg-red-50 rounded-[3rem] items-center justify-center mb-6 border border-red-100">
                    <MaterialCommunityIcons name="alert-circle-outline" size={40} color="#ef4444" />
                  </View>
                  <Text className="text-slate-900 font-black text-xl tracking-tighter mb-2 uppercase">Sync Failed</Text>
                  <Text className="text-red-500 font-bold text-xs text-center leading-5 px-6 mb-6">{error}</Text>
                  <TouchableOpacity
                    onPress={() => fetchResponses(1, false)}
                    className="bg-slate-900 px-8 py-4 rounded-2xl shadow-xl active:bg-slate-800"
                  >
                    <Text className="text-white font-black text-[10px] uppercase tracking-[3px]">Retry Radar Scan</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <MaterialCommunityIcons name="radar" size={64} color="#e2e8f0" />
                  <Text className="text-gray-400 font-extrabold text-[11px] uppercase tracking-[4px] mt-8 text-center px-4">Scanning for nearby prescriptions...</Text>
                  <Text className="text-gray-300 font-bold text-[9px] uppercase tracking-[2px] mt-2 text-center px-10">Showing matches from the last 7 days</Text>
                </>
              )}
            </View>
          ) : null}
        />

        {/* <FlatList
          data={data}
          renderItem={renderItem}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ padding: 16 }}
          onEndReached={() => !loadingMore && !isLastPage && fetchResponses(page + 1, true)}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color="#10B981" />
                <Text className="text-sm mt-1">Loading more...</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            !loading ? (
              <View className="mt-8 items-center">
                <Text className="text-gray-600 text-sm">No prescriptions found.</Text>
              </View>
            ) : null
          }
        // ListFooterComponent={loadingMore ? <ActivityIndicator color="#10B981" /> : null}
        // ListEmptyComponent={!loading ? <Text className="text-center mt-10">No prescriptions found.</Text> : null}
        /> */}

        <Modal transparent visible={modalReportVisible} animationType="slide" onRequestClose={() => setReportModalVisible(false)}>
          <View className="flex-1 justify-end bg-slate-950/60">
            <BlurView intensity={22} tint="dark" className="absolute inset-0" />
            <Pressable className="absolute inset-0" onPress={() => setReportModalVisible(false)} />
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              className="w-full"
            >
              <View
                className="bg-white rounded-t-[2rem] shadow-2xl overflow-hidden border-t border-slate-100"
                style={{ height: SCREEN_HEIGHT * 0.75 }}
              >
                <LinearGradient
                  colors={['#020617', '#0f172a', '#064e3b']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <View className="items-center pt-3 pb-2">
                    <View className="w-12 h-1.5 rounded-full bg-white/20" />
                  </View>

                  <View className="px-5 pt-3 pb-5 flex-row items-start justify-between">
                    <View className="flex-1 pr-4">
                      <Text className="text-white text-xl font-black uppercase tracking-tight">Report Enquiry</Text>
                      <Text className="text-emerald-300 text-[9px] font-black uppercase tracking-[2px] mt-1">
                        Patient / order issue
                      </Text>
                      <View className="flex-row items-center mt-4">
                        <View className="w-9 h-9 rounded-2xl bg-white/10 border border-white/10 items-center justify-center mr-3">
                          <MaterialCommunityIcons name="account-alert-outline" size={18} color="#a7f3d0" />
                        </View>
                        <View className="flex-1">
                          <Text className="text-white font-black text-sm" numberOfLines={1}>{currentReportItem?.user_name || 'Patient'}</Text>
                          <Text className="text-slate-300 font-bold text-[10px] mt-0.5" numberOfLines={1}>
                            Order #{currentReportItem?.response_id || currentReportItem?.id || SelectedReportId} • {currentReportItem?.user_status || 'enquiry'}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => setReportModalVisible(false)}
                      className="w-10 h-10 rounded-2xl bg-white/10 border border-white/10 items-center justify-center active:bg-white/20"
                    >
                      <MaterialCommunityIcons name="close" size={20} color="white" />
                    </TouchableOpacity>
                  </View>
                </LinearGradient>

                <ScrollView
                  className="flex-1"
                  contentContainerStyle={{ padding: 18, paddingBottom: 18 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {currentPatientReportText && (
                    <View className="mb-5 bg-amber-50 rounded-[1.25rem] border border-amber-100 p-4">
                      <View className="flex-row items-center mb-2">
                        <MaterialCommunityIcons name="account-voice" size={15} color="#d97706" />
                        <Text className="text-amber-700 font-black text-[8px] uppercase tracking-[2px] ml-2">
                          Patient Report {currentPatientReportCount}
                        </Text>
                      </View>
                      <Text className="text-amber-950 font-bold text-[12px] leading-5">{currentPatientReportText}</Text>
                    </View>
                  )}

                  {storeReportCount > 0 && (
                    <View className="mb-5 bg-slate-50 rounded-[1.25rem] border border-slate-100 overflow-hidden">
                      <View className="px-4 py-3 border-b border-slate-100 flex-row items-center justify-between">
                        <Text className="text-slate-500 font-black text-[8px] uppercase tracking-[2px]">Submitted Reports</Text>
                        <Text className="text-emerald-700 font-black text-[10px]">{storeReportCount}</Text>
                      </View>
                      <ScrollView style={{ maxHeight: Math.min(150, SCREEN_HEIGHT * 0.18) }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                        {storeReports.map((note, index) => (
                          <View key={`${note.created_at}-${index}`} className="px-4 py-3 border-b border-slate-100/80">
                            <Text className="text-slate-900 font-bold text-[12px] leading-5">{note.note}</Text>
                            <Text className="text-slate-400 font-black text-[8px] uppercase tracking-widest mt-1">{note.created_at}</Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  )}

                  <Text className="text-slate-400 font-black text-[9px] uppercase tracking-[2.5px] mb-3">Report Reason</Text>
                  <View className="flex-row flex-wrap gap-2 mb-5">
                    {reportOptions.map((option) => {
                      const selected = selectedReportReason === option;
                      return (
                        <TouchableOpacity
                          key={option}
                          onPress={() => setSelectedReportReason(option)}
                          className={`px-3.5 py-3 rounded-2xl border ${selected ? 'bg-slate-950 border-slate-950' : 'bg-slate-50 border-slate-100'}`}
                          style={{ maxWidth: SCREEN_WIDTH < 380 ? '100%' : '48%' }}
                        >
                          <Text className={`font-black text-[10px] uppercase leading-4 ${selected ? 'text-emerald-300' : 'text-slate-500'}`} numberOfLines={2}>
                            {option}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View className="bg-slate-50 rounded-[1.25rem] border border-slate-100 p-4 mb-4">
                    <View className="flex-row items-center mb-3">
                      <MaterialCommunityIcons name="text-box-outline" size={15} color="#64748b" />
                      <Text className="text-slate-400 font-black text-[8px] uppercase tracking-[2px] ml-2">Additional Details</Text>
                    </View>
                    <TextInput
                      placeholder="Add call attempts, patient response, address issue, or other context..."
                      placeholderTextColor="#94a3b8"
                      className="text-slate-950 font-bold text-[13px] leading-5"
                      style={{ minHeight: SCREEN_HEIGHT < 700 ? 86 : 116 }}
                      multiline
                      value={reportDetails}
                      onChangeText={setReportDetails}
                      textAlignVertical="top"
                    />
                  </View>
                </ScrollView>

                <View className="px-5 pt-3 pb-5 bg-white border-t border-slate-100">
                  <TouchableOpacity
                    onPress={submitReport}
                    disabled={reportSubmitting || (!selectedReportReason.trim() && !reportDetails.trim())}
                    className={`py-4 rounded-[1.35rem] items-center justify-center flex-row shadow-xl ${reportSubmitting || (!selectedReportReason.trim() && !reportDetails.trim()) ? 'bg-slate-300 shadow-transparent' : 'bg-emerald-600 shadow-emerald-200 active:bg-emerald-700'}`}
                  >
                    {reportSubmitting ? (
                      <ActivityIndicator size="small" color="white" />
                    ) : (
                      <MaterialCommunityIcons name="send-check-outline" size={18} color="white" />
                    )}
                    <Text className="text-white font-black uppercase text-[11px] tracking-[3px] ml-2">
                      {reportSubmitting ? 'Submitting' : 'Submit Report'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* Nested Modal: Add Medicines */}
        <Modal visible={showItemsModal} transparent animationType="slide">
          <View className="flex-1 bg-gray-950/60 justify-end">
            <BlurView intensity={25} tint="dark" className="absolute inset-0" />
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              className="bg-white rounded-t-[3rem] shadow-2xl overflow-hidden"
              style={{ maxHeight: SCREEN_HEIGHT * 0.85 }}
            >
              <View className="items-center py-5"><View className="w-16 h-1 bg-gray-100 rounded-full" /></View>
              <View className="px-10 pb-6 flex-row justify-between items-center border-b border-gray-100">
                <View>
                  <Text className="text-2xl font-black text-gray-900 tracking-tighter uppercase">Inventory Build</Text>
                  <Text className="text-[9px] font-bold text-emerald-600 uppercase tracking-[3px] mt-1">Itemized Pricing Table</Text>
                </View>
                <TouchableOpacity onPress={() => setShowItemsModal(false)} className="bg-gray-100 p-4 rounded-2xl"><MaterialCommunityIcons name="close" size={20} color="#1e293b" /></TouchableOpacity>
              </View>

              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} className="p-6 pt-4" contentContainerStyle={{ paddingBottom: 120 }}>
                {/* Prescription Thumbnail */}
                <TouchableOpacity
                  onPress={() => {
                    const imageUrl = buildMediaUrl(BASE_URL, currentItem?.image);
                    if (imageUrl) setSelectedImage(imageUrl);
                  }}
                  className="mb-5 w-full h-[140px] bg-slate-200 rounded-3xl border border-slate-200 shadow-sm overflow-hidden relative"
                >
                  {currentItem?.image ? (
                    <>
                      <Image
                        source={{ uri: buildMediaUrl(BASE_URL, currentItem.image) || '' }}
                        className="w-full h-full"
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                      <BlurView intensity={30} tint="dark" className="absolute bottom-0 left-0 right-0 py-1.5 items-center">
                        <Text className="text-white text-[9px] font-bold uppercase tracking-widest">Tap to view full prescription 🔍</Text>
                      </BlurView>
                    </>
                  ) : (
                    <View className="flex-1 items-center justify-center bg-white">
                      <MaterialCommunityIcons name="image-off-outline" size={30} color="#cbd5e1" />
                    </View>
                  )}
                </TouchableOpacity>

                {/* Medicine Cards */}
                <View className="gap-3">
                  {medicines.map((med, idx) => {
                    const isExpanded = expandedMedIdx === idx;
                    return (
                      <View key={idx} className={`rounded-2xl border overflow-hidden ${med.is_available ? 'border-emerald-100 bg-white' : 'border-red-100 bg-red-50/30'}`}>
                        {/* Row 1: Name + Stock Toggle + Delete */}
                        <View className="flex-row items-center px-4 pt-4 pb-2 gap-3">
                          <View className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-100 items-center justify-center">
                            <MaterialCommunityIcons name="pill" size={16} color="#059669" />
                          </View>
                          <TextInput
                            value={med.medicine_name}
                            onChangeText={(text) => {
                              const newMed = [...medicines];
                              newMed[idx].medicine_name = text;
                              setMedicines(newMed);
                            }}
                            placeholder="Medicine name..."
                            placeholderTextColor="#94a3b8"
                            className="flex-1 text-slate-900 font-black text-sm"
                          />
                          <TouchableOpacity
                            onPress={() => {
                              const newMed = [...medicines];
                              newMed[idx].is_available = !newMed[idx].is_available;
                              setMedicines(newMed);
                            }}
                            className={`px-3 py-1.5 rounded-full ${med.is_available ? 'bg-emerald-500' : 'bg-red-400'}`}
                          >
                            <Text className="text-white text-[9px] font-black uppercase">{med.is_available ? '✓ In Stock' : '✗ Out'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => { setMedicines(medicines.filter((_, i) => i !== idx)); }}
                            className="p-1.5"
                          >
                            <MaterialCommunityIcons name="trash-can-outline" size={16} color="#94a3b8" />
                          </TouchableOpacity>
                        </View>

                        {/* Row 2: Type Selector */}
                        <View className="flex-row mx-4 mb-2 rounded-xl overflow-hidden border border-slate-100">
                          {['brand', 'generic', 'substitute'].map((type) => (
                            <TouchableOpacity
                              key={type}
                              onPress={() => {
                                const newMed = [...medicines];
                                newMed[idx].medicine_type = type;
                                setMedicines(newMed);
                              }}
                              className={`flex-1 py-2 items-center ${med.medicine_type === type ? 'bg-slate-900' : 'bg-slate-50'}`}
                            >
                              <Text className={`font-black text-[9px] uppercase tracking-wider ${med.medicine_type === type ? 'text-emerald-400' : 'text-slate-400'}`}>{type}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        {/* Row 3: Expand Toggle (Optional Details) */}
                        <TouchableOpacity
                          onPress={() => setExpandedMedIdx(isExpanded ? null : idx)}
                          className="flex-row items-center justify-center py-2 mx-4 mb-3 bg-slate-50 rounded-xl border border-slate-100"
                        >
                          <MaterialCommunityIcons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="#94a3b8" />
                          <Text className="text-slate-400 text-[9px] font-bold uppercase tracking-widest ml-1">
                            {isExpanded ? 'Hide optional details' : 'Add company & price (optional)'}
                          </Text>
                        </TouchableOpacity>

                        {/* Expanded: Company + Price */}
                        {isExpanded && (
                          <View className="px-4 pb-4 gap-3">
                            <View>
                              <Text className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Company / Brand</Text>
                              <TextInput
                                value={med.medicine_brand}
                                onChangeText={(text) => {
                                  const newMed = [...medicines];
                                  newMed[idx].medicine_brand = text;
                                  setMedicines(newMed);
                                }}
                                placeholder="e.g. Sun Pharma, GSK..."
                                placeholderTextColor="#cbd5e1"
                                className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 font-bold text-sm"
                              />
                            </View>
                            <View>
                              <Text className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Price per strip (₹)</Text>
                              <TextInput
                                value={med.price}
                                onChangeText={(text) => {
                                  const newMed = [...medicines];
                                  newMed[idx].price = text;
                                  setMedicines(newMed);
                                }}
                                placeholder="0.00"
                                placeholderTextColor="#cbd5e1"
                                keyboardType="numeric"
                                className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 font-black text-sm"
                              />
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={() => setMedicines([...medicines, { medicine_name: '', price: '', is_available: true, medicine_brand: '', medicine_type: 'brand' }])}
                  className="mt-4 py-4 border-2 border-dashed border-emerald-500/30 rounded-2xl items-center justify-center bg-emerald-50/30 active:bg-emerald-50"
                >
                  <View className="flex-row items-center">
                    <MaterialCommunityIcons name="plus-circle" size={20} color="#059669" />
                    <Text className="text-emerald-700 font-black text-xs ml-3 uppercase tracking-widest">Append New Line Item</Text>
                  </View>
                </TouchableOpacity>
              </ScrollView>

              <View className="absolute bottom-0 left-0 right-0 p-8 pt-5 bg-white/95 border-t border-gray-100 flex-row gap-4">
                <TouchableOpacity onPress={() => setShowItemsModal(false)} className="flex-1 py-5 bg-gray-50 rounded-[1.5rem] items-center">
                  <Text className="text-gray-500 font-bold text-xs uppercase tracking-widest">Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowItemsModal(false)}
                  className="flex-[2.5] py-5 bg-slate-900 rounded-[1.5rem] items-center shadow-2xl shadow-slate-300"
                >
                  <Text className="text-emerald-500 font-bold text-sm uppercase tracking-[2px]">Save Inventory</Text>
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>



        {/* Fullscreen Image Modal */}
        <Modal visible={!!selectedImage} transparent animationType="fade">
          <View className="flex-1 bg-black/90 justify-center items-center">
            <Pressable onPress={() => setSelectedImage(null)} className="absolute top-10 right-10 z-50 p-2">
              <MaterialCommunityIcons name="close" size={30} color="white" />
            </Pressable>
            {selectedImage && (
              <>
                <ScrollView
                  contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
                  maximumZoomScale={3}
                  minimumZoomScale={1}
                  showsVerticalScrollIndicator={false}
                  showsHorizontalScrollIndicator={false}
                >
                  <Image
                    source={{ uri: selectedImage } as ImageSourcePropType}
                    style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.8, resizeMode: 'contain' }}
                  />
                </ScrollView>
                <View className="absolute bottom-10 left-8 right-8 gap-4">
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedImage(null);
                      if (currentItem && selectedImage.includes(currentItem.image || '')) {
                        setShowPriceModal(true);
                      }
                    }}
                    className="bg-emerald-600 py-5 rounded-[2rem] items-center shadow-2xl flex-row justify-center"
                  >
                    <MaterialCommunityIcons name="currency-inr" size={20} color="white" />
                    <Text className="text-white font-black uppercase text-sm tracking-[4px] ml-2">Send Price Quote</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setSelectedImage(null)}
                    className="bg-white/10 border border-white/20 py-4 rounded-[1.75rem] items-center"
                  >
                    <Text className="text-white font-bold uppercase text-[10px] tracking-[5px]">Close Viewer</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </Modal>


        <Modal
          visible={completionOtpModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => !completionOtpLoading && setCompletionOtpModalVisible(false)}
        >
          <View className="flex-1 bg-black/60 justify-center items-center px-6">
            <View className="bg-white rounded-[2rem] w-full p-6 border border-slate-200 shadow-2xl">
              <View className="items-center mb-5">
                <View className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 items-center justify-center mb-4">
                  <MaterialCommunityIcons name="shield-key-outline" size={28} color="#059669" />
                </View>
                <Text className="text-slate-950 text-xl font-black uppercase tracking-tight">Verify Customer OTP</Text>
                <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-[2px] mt-2 text-center">
                  Ask customer for the hidden OTP shown in their order card
                </Text>
              </View>

              <TextInput
                value={completionOtpInput}
                onChangeText={(text) => setCompletionOtpInput(text.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="6 digit OTP"
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                maxLength={6}
                className="bg-slate-50 border border-slate-200 rounded-[1.25rem] px-5 py-4 text-slate-950 text-center text-2xl font-black tracking-[8px]"
              />

              <View className="flex-row gap-3 mt-6">
                <TouchableOpacity
                  onPress={() => {
                    if (completionOtpLoading) return;
                    setCompletionOtpModalVisible(false);
                    setCompletionOtpInput('');
                  }}
                  disabled={completionOtpLoading}
                  className="flex-1 py-4 bg-slate-50 border border-slate-200 rounded-[1.25rem] items-center"
                >
                  <Text className="text-slate-500 font-black text-xs uppercase tracking-widest">Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={verifyCompletionOtp}
                  disabled={completionOtpLoading}
                  className="flex-[1.6] py-4 bg-emerald-600 rounded-[1.25rem] items-center shadow-xl shadow-emerald-100"
                >
                  {completionOtpLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-white font-black text-xs uppercase tracking-widest">Complete Order</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>


        {showDatePicker.visible && (
          <DateTimePicker
            mode="date"
            value={new Date()}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleDateChange}
          />
        )}
        {/* Filter Sheet modal - your existing filter code */}
        {/* ===== Premium Filter Modal ===== */}
        <Modal animationType="slide" transparent visible={filterSheetVisible}>
          <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 40, borderTopRightRadius: 40, paddingHorizontal: 28, paddingTop: 16, paddingBottom: 44, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.12, shadowRadius: 24, elevation: 24 }}>

              {/* Handle */}
              <View style={{ alignItems: 'center', marginBottom: 28 }}>
                <View style={{ width: 48, height: 5, backgroundColor: '#E2E8F0', borderRadius: 99 }} />
              </View>

              {/* Header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 }}>
                <View>
                  <Text style={{ fontSize: 26, fontWeight: '900', color: '#0F172A', letterSpacing: -0.5 }}>Filter by Date</Text>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#94A3B8', marginTop: 4, letterSpacing: 1 }}>Select a date range to narrow scope</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setFilterSheetVisible(false)}
                  style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' }}
                >
                  <MaterialCommunityIcons name="close" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>

              {/* Date Pickers */}
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 32 }}>
                <TouchableOpacity
                  onPress={() => setShowDatePicker({ mode: 'start', visible: true })}
                  style={{ flex: 1, backgroundColor: '#F8FAFC', borderRadius: 20, borderWidth: 1.5, borderColor: startDate ? '#059669' : '#E2E8F0', padding: 18 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <MaterialCommunityIcons name="calendar-start" size={14} color={startDate ? '#059669' : '#94A3B8'} />
                    <Text style={{ fontSize: 10, fontWeight: '700', color: startDate ? '#059669' : '#94A3B8', marginLeft: 6, letterSpacing: 1.5, textTransform: 'uppercase' }}>From</Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#0F172A', letterSpacing: -0.3 }}>
                    {startDate ? startDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Start date'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowDatePicker({ mode: 'end', visible: true })}
                  style={{ flex: 1, backgroundColor: '#F8FAFC', borderRadius: 20, borderWidth: 1.5, borderColor: endDate ? '#059669' : '#E2E8F0', padding: 18 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <MaterialCommunityIcons name="calendar-end" size={14} color={endDate ? '#059669' : '#94A3B8'} />
                    <Text style={{ fontSize: 10, fontWeight: '700', color: endDate ? '#059669' : '#94A3B8', marginLeft: 6, letterSpacing: 1.5, textTransform: 'uppercase' }}>To</Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#0F172A', letterSpacing: -0.3 }}>
                    {endDate ? endDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'End date'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Quick Chips */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 32 }}>
                {[{ label: 'Last 7D', days: 7 }, { label: 'Last 30D', days: 30 }, { label: '3 Months', days: 90 }].map((chip) => {
                  const isActive = startDate && (new Date().getTime() - startDate.getTime() >= (chip.days - 1) * 24 * 3600 * 1000) && endDate;
                  return (
                    <TouchableOpacity
                      key={chip.label}
                      onPress={() => {
                        const d = new Date(); d.setDate(d.getDate() - chip.days); d.setHours(0, 0, 0, 0);
                        const e = new Date(); e.setHours(23, 59, 59, 999);
                        setStartDate(d);
                        setEndDate(e);
                        // Optionally fetch immediately on chip selection if desired, or let user click apply
                      }}
                      style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: isActive ? '#059669' : '#F1F5F9', borderWidth: 1.5, borderColor: isActive ? '#059669' : '#E2E8F0' }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: isActive ? '#fff' : '#64748B', letterSpacing: 0.5 }}>{chip.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Action Buttons */}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity
                  onPress={() => {
                    setStartDate(null);
                    setEndDate(null);
                    setFilterSheetVisible(false);
                    fetchResponses(1, false, null, null);
                  }}
                  style={{ flex: 1, paddingVertical: 18, borderRadius: 20, alignItems: 'center', backgroundColor: '#F8FAFC', borderWidth: 1.5, borderColor: '#E2E8F0' }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#64748B', letterSpacing: 0.5 }}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setFilterSheetVisible(false);
                    fetchResponses(1, false, startDate, endDate);
                  }}
                  style={{ flex: 2, paddingVertical: 18, borderRadius: 20, alignItems: 'center', backgroundColor: '#059669', shadowColor: '#059669', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#fff', letterSpacing: 1 }}>Apply Scope</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* ===== ✦ Premium Sort & Filter Bottom Sheet ===== */}
        <Modal
          visible={sortFilterSheetOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setSortFilterSheetOpen(false)}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }}
            activeOpacity={1}
            onPress={() => setSortFilterSheetOpen(false)}
          />
          <View style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            backgroundColor: '#ffffff',
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            paddingBottom: 40,
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 24,
            elevation: 24,
          }}>
            {/* Handle */}
            <View style={{ alignItems: 'center', paddingTop: 14, marginBottom: 4 }}>
              <View style={{ width: 44, height: 4, backgroundColor: '#e2e8f0', borderRadius: 99 }} />
            </View>

            {/* Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 16 }}>
              <View>
                <Text style={{ fontSize: 18, fontWeight: '900', color: '#0f172a', letterSpacing: -0.5 }}>Sort & Filter</Text>
                <Text style={{ fontSize: 10, fontWeight: '600', color: '#94a3b8', letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 2 }}>Select one option</Text>
              </View>
              {activeFilter !== 'all' && (
                <TouchableOpacity
                  onPress={() => { setActiveFilter('all'); setSortFilterSheetOpen(false); }}
                  style={{ backgroundColor: '#f1f5f9', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#64748b', letterSpacing: 1, textTransform: 'uppercase' }}>Reset</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Divider */}
            <View style={{ height: 1, backgroundColor: '#f1f5f9', marginHorizontal: 24 }} />

            {/* Filter Options Grid */}
            <View style={{ paddingHorizontal: 20, paddingTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {[
                { key: 'all', label: 'All', icon: 'view-grid-outline', desc: 'Show everything', color: '#64748b' },
                { key: 'accepted', label: 'Accepted', icon: 'check-decagram', desc: 'Orders accepted by user', color: '#34d399' },
                { key: 'completed', label: 'Completed', icon: 'check-all', desc: 'Successfully delivered', color: '#059669' },
                { key: 'reported', label: 'Reported', icon: 'flag-triangle', desc: 'Store raised issues', color: '#ef4444' },
              ].map(f => {
                const isActive = activeFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    onPress={() => { setActiveFilter(f.key); setSortFilterSheetOpen(false); }}
                    style={{
                      width: '47%',
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: 14,
                      borderRadius: 18,
                      backgroundColor: isActive ? f.color : '#f8fafc',
                      borderWidth: isActive ? 0 : 1.5,
                      borderColor: isActive ? 'transparent' : '#e2e8f0',
                      shadowColor: isActive ? f.color : 'transparent',
                      shadowOpacity: isActive ? 0.3 : 0,
                      shadowRadius: 10,
                      elevation: isActive ? 6 : 0,
                    }}
                  >
                    <View style={{
                      width: 36, height: 36, borderRadius: 12,
                      backgroundColor: isActive ? 'rgba(255,255,255,0.25)' : `${f.color}15`,
                      alignItems: 'center', justifyContent: 'center', marginRight: 10,
                    }}>
                      <MaterialCommunityIcons name={f.icon as any} size={18} color={isActive ? '#fff' : f.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, fontWeight: '900', color: isActive ? '#ffffff' : '#0f172a', letterSpacing: 0.5 }}>{f.label}</Text>
                      <Text style={{ fontSize: 8.5, fontWeight: '600', color: isActive ? 'rgba(255,255,255,0.75)' : '#94a3b8', marginTop: 1 }}>{f.desc}</Text>
                    </View>
                    {isActive && (
                      <MaterialCommunityIcons name="check-circle" size={16} color="rgba(255,255,255,0.9)" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Modal>

      </View>

      <RatingBottomSheet
        isVisible={ratingModalVisible}
        onClose={() => setRatingModalVisible(false)}
        orderId={pendingRatingOrder?.id || 0}
        raterType="store"
        orderStatus={pendingRatingOrder?.user_status || ''}
        cancelledBy={pendingRatingOrder?.cancelled_by}
        onSuccess={() => {
          setRatingModalVisible(false);
        }}
      />
    </>
  );
}
