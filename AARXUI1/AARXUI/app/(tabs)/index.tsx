

import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImagePickerAsset } from 'expo-image-picker';

import { useIsFocused } from '@react-navigation/native';
import axios from 'axios';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import Toast from 'react-native-toast-message';

import * as SecureStore from 'expo-secure-store';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  Platform,
  Text as RNText,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { LatLng } from 'react-native-maps';
import {
  Portal
} from 'react-native-paper';
import RatingBottomSheet from '../../components/RatingBottomSheet';

import MapModal from '../../components/MapModal';

import { LinearGradient } from 'expo-linear-gradient';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Address {
  road?: string;
  city?: string;
  state?: string;
  country?: string;
  postcode?: string;
  [key: string]: string | undefined;
}

type Store = {
  id: number;
  name: string;
  owner_name: string;
  address: string;
  mobile: string;
  store_image?: string;
};

const getUploadFileMeta = (asset: ImagePickerAsset) => {
  const mimeType = asset.mimeType || (asset.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  const extension = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const rawName = asset.fileName || `photo.${extension}`;
  const safeName = rawName.includes('.') ? rawName : `${rawName}.${extension}`;

  return {
    name: safeName.replace(/\.(jpg|jpeg|png|webp)$/i, `.${extension}`),
    type: mimeType,
  };
};

const QuickActionTile = ({ icon, title, subtitle, color, onPress }: any) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200 border border-slate-100 overflow-hidden"
    style={{ width: '47%', height: 160 }}
  >
    <LinearGradient
      colors={[`${color}05`, 'transparent']}
      className="absolute inset-0"
    />
    <View className="flex-1 p-6 justify-between">
      <View
        style={{ backgroundColor: `${color}15` }}
        className="w-12 h-12 rounded-2xl items-center justify-center"
      >
        <MaterialCommunityIcons name={icon} size={24} color={color} />
      </View>
      <View>
        <RNText className="text-base font-black text-slate-900 leading-tight uppercase">{title}</RNText>
        <RNText className="text-[8px] font-bold text-slate-400 uppercase tracking-[2px] mt-1">{subtitle}</RNText>
      </View>
    </View>
  </TouchableOpacity>
);

export default function HomeScreen() {
  const BASE_URL = Constants.expoConfig?.extra?.BASE_URL;
  const [token, setToken] = useState<string | null>(null);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [image, setImage] = useState<ImagePickerAsset | null>(null);
  const [isOptionModalVisible, setOptionModalVisible] = useState(false);
  const [isImageOptionsVisible, setImageOptionsVisible] = useState(false);
  const [isImageViewVisible, setImageViewVisible] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  // const [address, setAddress] = useState<Address | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const isFocused = useIsFocused();

  const [currentlocation, setCurrentLocation] = useState<LatLng | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [showStoresModal, setShowStoresModal] = useState(false);
  const [nearbyStores] = useState<Store[]>([]);
  const [emergency, setEmergency] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [pendingRatingOrder, setPendingRatingOrder] = useState<any>(null);
  const [reviewingModalVisible, setReviewingModalVisible] = useState(false);
  const [reviewingCount, setReviewingCount] = useState(0);

  const router = useRouter();
  console.log("imageUri--", imageUri)
  console.log("image", image)
  const getLocation = async () => {
    console.log("--- getLocation Clicked ---");
    if (currentlocation) {
      console.log("Location already exists, opening map modal:", currentlocation);
      setModalVisible(true);
      return;
    }

    console.log("Location not found, checking services and permissions...");
    const enabled = await Location.hasServicesEnabledAsync();
    console.log("Location services enabled:", enabled);
    if (!enabled) {
      Alert.alert('Location Disabled', 'Please enable location services or select manually on the map.');
      setModalVisible(true);
      return;
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    console.log("Permission status:", status);
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required to find you automatically.');
      setModalVisible(true);
      return;
    }

    console.log("Fetching location with fallbacks...");
    setLoadingLocation(true); // Assuming you have this state
    try {
      // 1. Try last known position first (fastest, saves battery/time)
      let loc = await Location.getLastKnownPositionAsync({});
      console.log("Last known position fetched:", loc?.coords);

      // 2. If no last known or we want fresh, try current with a strict timeout
      if (!loc) {
        console.log("No last known position, trying getCurrentPositionAsync with 6s timeout...");
        const positionPromise = Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        // Competitive race to prevent app hang if GPS is weak
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Location Detection Timeout")), 6000)
        );

        loc = await Promise.race([positionPromise, timeoutPromise]) as Location.LocationObject;
        console.log("Current position received:", loc.coords);
      }

      if (loc) {
        const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
        setCurrentLocation(coords);

        console.log("Reverse geocoding position...");
        // Reverse geocoding can also hang, using a try/catch specifically for it
        try {
          const addressResult = await Location.reverseGeocodeAsync(coords);
          if (addressResult && addressResult.length > 0) {
            setAddress(addressResult[0]?.formattedAddress || "");
          }
        } catch (geoError) {
          console.warn("Reverse geocode failed, user will need to verify on map.");
        }
      }

      console.log("Opening map modal...");
      setModalVisible(true);
    } catch (error: any) {
      console.log("Location detection failure:", error.message);
      // Fallback: Just open the modal so user can pick manually
      setModalVisible(true);
      Toast.show({
        type: 'info',
        text1: 'Manual Selection',
        text2: 'GPS seems weak. Please pick your area on the map.',
        position: 'bottom'
      });
    } finally {
      setLoadingLocation(false);
    }
  };

  console.log("Adress", address)
  const handleMapPress = (e: any) => {
    setCurrentLocation(e.nativeEvent.coordinate);
    setModalVisible(false);
  };

  const requestPermissions = async () => {
    const cameraPerm = await ImagePicker.requestCameraPermissionsAsync();
    const mediaPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    return cameraPerm.granted && mediaPerm.granted;
  };


  const openCamera = async () => {
    setLoadingImage(true);

    const result = await ImagePicker.launchCameraAsync({ quality: 1 });
    if (!result.canceled && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
      setImage(result.assets[0]);
    }
    setLoadingImage(false);

  };

  const openGallery = async () => {
    setLoadingImage(true);

    const result = await ImagePicker.launchImageLibraryAsync({ quality: 1 });
    if (!result.canceled && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
      setImage(result.assets[0]);
    }
    setLoadingImage(false);

  };

  const handleImageTap = () => {
    if (!token) return; // ✅ Don't call if missing

    if (!imageUri) {
      setOptionModalVisible(true);
    } else {
      setImageOptionsVisible(true);
    }
  };

  // const handleSubmit = async () => {
  //   if (!image) return;

  //   const uri = image.uri;

  //   if (Platform.OS !== 'web') {
  //     const fileInfo = await FileSystem.getInfoAsync(uri);

  //     if (!fileInfo.exists) {
  //       Alert.alert('Error', 'File not found');
  //       return;
  //     }
  //   } else {
  //     // On web, you might want to add some fallback or skip this check
  //     console.log("Running on web, skipping FileSystem check");
  //   }

  //   const formData = new FormData();
  //   formData.append('image', {
  //     uri: uri,
  //     name: 'photo.jpg',
  //     type: 'image/jpeg',
  //   } as any);
  //   formData.append('emergency', emergency ? 'true' : 'false'); // 👈 Add this line

  //   // const formattedAddress = `${address?.street}, ${address?.city}, ${address?.state}`;
  //   if (address) {
  //     formData.append('user_address', address);
  //   } else {
  //     console.warn("Address is missing");
  //   }
  //   if (currentlocation?.latitude !== undefined && currentlocation?.longitude !== undefined) {
  //     formData.append('latitude', currentlocation.latitude.toString());
  //     formData.append('longitude', currentlocation.longitude.toString());
  //   } else {
  //     console.warn("Location is missing");
  //   }


  //   try {
  //     const response = await axios.post(`${BASE_URL}/api/upload/`, formData, {
  //       headers: {
  //         'Content-Type': 'multipart/form-data',
  //         'Authorization': `Bearer ${token}`,
  //       },
  //     });

  //     // console.log('Upload successful:', response.data);
  //     setImageUri(null);
  //     setImage(null);
  //     console.log("Sending data:");
  //     console.log("Address:", address);
  //     console.log("Lat:", currentlocation?.latitude);
  //     console.log("Lon:", currentlocation?.longitude);
  //     const stores = response.data.nearby_stores;

  //   if (stores && stores.length > 0) {
  //     // ✅ Show stores modal
  //     setNearbyStores(stores);
  //     setShowStoresModal(true);
  //   } else {
  //     // ✅ No stores — navigate directly
  //     router.push('/history');
  //   }
  //   //    setNearbyStores(response.data.nearby_stores);
  //   // setShowStoresModal(true); // <-- Show modal with stores
  //     // router.push('/history'); // ✅ Navigate to prescription screen

  //   } catch (error: any) {
  //     console.log("❌ Upload error caught!");

  //     if (error.response) {
  //       console.error('🔴 Response Error:', error.response.data);
  //       console.error('🔴 Status:', error.response.status);
  //       console.error('🔴 Headers:', error.response.headers);
  //     } else if (error.request) {
  //       console.error('🟡 Request Made But No Response:', error.request);
  //     } else {
  //       console.error('🔵 Other Error:', error.message);
  //     }

  //     console.log("Full error object:", error);
  //   }

  // };
  const [prescriptionId, setPrescriptionId] = useState<number | null>(null);
  const resetState = () => {
    setShowStoresModal(false);
    setSelectedStores([]);
    setEmergency(false);
    setImageUri(null);
    setImage(null);
    setPrescriptionId(null);
  };
  const handleSubmit = async () => {
    if (!image) {
      Alert.alert('Error', 'No image selected.');
      return;
    }
    setSubmitting(true); // 🟢 Show loading

    const uri = image.uri;

    // ✅ Check file existence on native platforms
    if (Platform.OS !== 'web') {
      const fileInfo = await FileSystem.getInfoAsync(uri);
      if (!fileInfo.exists) {
        Alert.alert('Error', 'File not found');
        setSubmitting(false);

        return;
      }
    } else {
      console.log("Running on web, skipping FileSystem check");
    }

    // ✅ Prepare form data
    const formData = new FormData();
    const uploadFile = getUploadFileMeta(image);
    formData.append('image', {
      uri: uri,
      name: uploadFile.name,
      type: uploadFile.type,
    } as any);

    formData.append('emergency', emergency ? 'true' : 'false');

    if (address) {
      formData.append('user_address', address);
    } else {
      console.warn("⚠ Address missing");
    }

    if (
      currentlocation?.latitude !== undefined &&
      currentlocation?.longitude !== undefined
    ) {
      formData.append('latitude', currentlocation.latitude.toString());
      formData.append('longitude', currentlocation.longitude.toString());
    } else {
      console.warn("⚠ Location missing");
    }

    try {
      const response = await axios.post(`${BASE_URL}/api/upload/`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });

      // ✅ Reset UI state after successful upload
      // setImageUri(null);
      // setImage(null);

      console.log("✅ Upload success:", response.data);

      const stores = response.data.nearby_stores || [];
      const dispatchInfo = response.data.dispatch;
      const reviewingStoresCount = dispatchInfo?.stores_notified ?? stores.length;
      const uploadedPrescriptionId = response.data.prescription_id;  // ✅ Extract prescription ID here
      setPrescriptionId(uploadedPrescriptionId);
      if (reviewingStoresCount > 0) {
        // Auto-dispatch sends the request to the ranked first batch.
        setReviewingCount(reviewingStoresCount);
        setReviewingModalVisible(true);
      } else {
        setImageUri(null);
        setImage(null);
        // ✅ No nearby stores — navigate to history
        router.push('/history');
      }

    } catch (error: any) {
      console.log("❌ Upload error caught!");

      if (error.response) {
        console.error('🔴 Response Error:', error.response.data);
      } else if (error.request) {
        console.error('🟡 Request sent but no response:', error.request);
      } else {
        console.error('🔵 Other Error:', error.message);
      }
      console.log("Full error:", error);
    }
    finally {
      setSubmitting(false); // 🔴 Hide loading in all cases
    }
  };

  useEffect(() => {
    const getToken = async () => {
      const storedToken = await SecureStore.getItemAsync('authToken');
      setToken(storedToken);
    };

    if (isFocused) {
      getToken();
      // ✅ Verification Toast
      Toast.show({
        type: 'success',
        text1: 'Aarx Elite Ready',
        text2: 'System status: Active',
        position: 'top',
        visibilityTime: 2000,
      });
    }
  }, [isFocused]);

  const checkPendingRatings = async () => {
    const storedToken = await SecureStore.getItemAsync('authToken');
    if (!storedToken) return;

    try {
      const response = await axios.get(`${BASE_URL}/api/ratings/pending/`, {
        headers: { 'Authorization': `Bearer ${storedToken}` }
      });
      if (response.data.results && response.data.results.length > 0) {
        setPendingRatingOrder(response.data.results[0]);
        setRatingModalVisible(true);
      }
    } catch (error) {
      console.log("Pending rating check failed:", error);
    }
  };

  useEffect(() => {
    if (isFocused && token) {
      // Small delay to not overwhelm on mount
      const timer = setTimeout(checkPendingRatings, 1500);
      return () => clearTimeout(timer);
    }
  }, [isFocused, token]);

  const [selectedStores, setSelectedStores] = useState<number[]>([]);
  const [sending, setSending] = useState(false);

  // const toggleStore = (storeId: number) => {
  //   setSelectedStores((prev) =>
  //     prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
  //   );
  // };
  const MAX_SELECTION = 5;

  const toggleStore = (storeId: number) => {
    let canShowToast = false;

    setSelectedStores((prev) => {
      if (prev.includes(storeId)) {
        return prev.filter((id) => id !== storeId);
      } else {
        if (prev.length >= MAX_SELECTION) {
          canShowToast = true;
          return prev;
        }
        return [...prev, storeId];
      }
    });

    // Side effect setState ke baad
    if (canShowToast) {
      Toast.show({
        type: 'error',
        text1: 'Limit reached',
        text2: 'Maximum 5 stores select kar sakte ho',
        position: 'top',
      });
    }
  };


  const handleSendToStores = async () => {
    if (selectedStores.length === 0) {
      Alert.alert('Select Store', 'कृपया कम से कम एक मेडिकल स्टोर चुनें');
      return;
    }
    if (!image) {
      Alert.alert('Error', 'No image selected.');
      return;
    }
    const uri = image?.uri;

    // ✅ Check file existence on native platforms
    if (Platform.OS !== 'web') {
      const fileInfo = await FileSystem.getInfoAsync(uri);
      if (!fileInfo.exists) {
        Alert.alert('Error', 'File not found');
        setSubmitting(false);

        return;
      }
    } else {
      console.log("Running on web, skipping FileSystem check");
    }
    try {
      setSending(true);

      const formData = new FormData();

      if (!prescriptionId) {
        Alert.alert('Error', 'Prescription ID missing. Please re-upload.');
        setSending(false);
        return;
      }

      formData.append('prescription_id', prescriptionId.toString());

      selectedStores.forEach(storeId => {
        formData.append('store_ids', storeId.toString());
      });

      if (emergency) {
        formData.append('emergency', 'true');
      }


      const response = await axios.post(`${BASE_URL}/api/send-prescription-to-stores/`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });

      Toast.show({
        type: 'success',
        text1: 'प्रिस्क्रिप्शन सफलतापूर्वक भेजा गया!',
        text2: 'स्टोर जल्दी ही आपको दवा की कीमत बताएगा। The store will contact you soon.',
        position: 'top',
        visibilityTime: 5000,
      });

      if (emergency) {
        setReviewingCount(response.data.reviewing_pharmacies_count || 0);
        setReviewingModalVisible(true);
      } else {
        resetState();
        router.push('/history');
      }

      // ✅ Delay navigation so user can see the Toast
      // setTimeout(() => {
      //   router.push('/history');
      // }, 1500);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'प्रिस्क्रिप्शन भेजने में समस्या आई!',
        text2: 'कृपया पुनः प्रयास करें। There was an issue sending the prescription.',
        position: 'top',
        visibilityTime: 5000,
      });
      console.error("Error sending prescription:", error);
    } finally {
      setSending(false);
    }
  };
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    if (!showStoresModal) {
      setSelectedStores([]);
    }
  }, [showStoresModal]);

  return (
    <View className="flex-1 bg-white">
      {/* 🚀 Elite Hero Section */}
      <View className="h-[270px] relative overflow-hidden">
        <LinearGradient
          colors={['#0f172a', '#1e293b', '#064e3b']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          className="absolute inset-0 rounded-bl-[5rem] rounded-br-[2rem]"
        />

        {/* Abstract Background Accents */}
        <View className="absolute -top-24 -right-24 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl" />
        <View className="absolute top-40 -left-20 w-60 h-60 bg-blue-500/10 rounded-full blur-3xl" />

        <View className="pt-16 px-8 flex-1">
          <View className="flex-row items-center justify-between mb-6">
            <View>
              {/* ✦ Ultra Premium Wordmark — Stacked with Divider */}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {/* Brand wordmark */}
                <View>
                  <RNText style={{
                    fontSize: 30,
                    fontWeight: '900',
                    color: '#ffffff',
                    letterSpacing: 5,
                    lineHeight: 32,
                  }}>
                    AARX
                  </RNText>
                </View>
                {/* Vertical Divider */}
                <View style={{
                  width: 1.5,
                  height: 36,
                  backgroundColor: '#34d399',
                  marginHorizontal: 10,
                  borderRadius: 2,
                  opacity: 0.7,
                }} />
                {/* Stacked labels */}
                <View style={{ justifyContent: 'center' }}>
                  <RNText style={{
                    fontSize: 9,
                    fontWeight: '800',
                    color: '#34d399',
                    letterSpacing: 2,
                    textTransform: 'uppercase',
                    lineHeight: 13,
                  }}>Pharmacy</RNText>
                  <RNText style={{
                    fontSize: 9,
                    fontWeight: '800',
                    color: '#f5f7f6ff',
                    letterSpacing: 1.5,
                    textTransform: 'uppercase',
                    lineHeight: 13,
                  }}>Network</RNText>
                </View>
              </View>
              {/* Micro tagline */}
              <RNText style={{
                fontSize: 6.5,
                fontWeight: '500',
                color: '#f5f7f6ff',
                letterSpacing: 2,
                textTransform: 'uppercase',
                marginTop: 4,
              }}>Sasti Dawa · Har Ghar Ke Paas</RNText>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/settings')}
              className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 items-center justify-center"
            >
              <MaterialCommunityIcons name="account-details-outline" size={24} color="white" />
            </TouchableOpacity>
          </View>

          {/* 📍 Frosted Glass Location Bar */}
          <View className="rounded-[2.5rem] overflow-hidden shadow-2xl shadow-black/20">
            <BlurView intensity={20} tint="dark" className="p-1">
              <TouchableOpacity
                onPress={getLocation}
                className="bg-white/5 rounded-[2.25rem] p-4 flex-row items-center"
              >
                <View className="w-10 h-10 rounded-xl bg-emerald-500 items-center justify-center shadow-lg shadow-emerald-500/20">
                  <MaterialIcons name="location-searching" size={18} color="white" />
                </View>
                <View className="ml-4 flex-1">
                  <RNText className="text-emerald-400 font-bold text-[8px] uppercase tracking-[3px]">Active Coverage Zone</RNText>
                  <RNText className="text-white text-[11px] font-medium tracking-tight mt-0.5" numberOfLines={1}>
                    {address || "Locating Medical Scope..."}
                  </RNText>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color="white" className="mr-2 opacity-50" />
              </TouchableOpacity>
            </BlurView>
          </View>

          <RNText className="text-[50px] font-black text-white/5 absolute -bottom-10 left-8 tracking-tighter uppercase whitespace-nowrap">
            Elite Care
          </RNText>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 150 }}
        className="flex-1 -mt-16 px-8"
      >
        {/* 🆘 Emergency Controller Card */}
        <TouchableOpacity
          onPress={() => setEmergency(!emergency)}
          activeOpacity={0.9}
          className={`rounded-[3rem] p-6 mb-8 border ${emergency ? 'bg-rose-600 border-rose-500 shadow-2xl shadow-rose-200' : 'bg-white border-slate-100 shadow-xl shadow-slate-200/50'}`}
        >
          <View className="flex-row items-center">
            <View className={`w-14 h-14 rounded-2xl items-center justify-center shadow-inner ${emergency ? 'bg-white/20 shadow-white/40' : 'bg-rose-50'}`}>
              <MaterialCommunityIcons name={emergency ? "heart-flash" : "flash-outline"} size={28} color={emergency ? '#FFF' : '#e11d48'} />
            </View>
            <View className="ml-5 flex-1">
              <RNText className={`text-xl font-bold tracking-tight uppercase ${emergency ? 'text-white' : 'text-slate-900'}`}>Emergency Dispatch</RNText>
              <RNText className={`text-[9px] font-bold uppercase tracking-[2px] mt-1 ${emergency ? 'text-white/70' : 'text-emerald-600'}`}>
                {emergency ? 'EMERGENCY BROADCAST ACTIVE: 10X PRIORITY' : 'Activate for 10x faster response from stores'}
              </RNText>
            </View>
            <View className={`w-10 h-10 rounded-full items-center justify-center border ${emergency ? 'bg-white/20 border-white/40' : 'bg-slate-50 border-slate-200'}`}>
              <MaterialCommunityIcons name={emergency ? "power-on" : "power-off"} size={16} color={emergency ? "#FFF" : "#cbd5e1"} />
            </View>
          </View>
        </TouchableOpacity>

        {/* 📷 The Scanner Core (Elite Medical Instrument Design) */}
        <View className="mb-10">
          <TouchableOpacity
            onPress={handleImageTap}
            activeOpacity={0.9}
            className="bg-slate-900 rounded-[3.5rem] p-1 border border-slate-800 shadow-2xl shadow-black/20"
          >
            <View className="bg-slate-950 rounded-[3.25rem] p-9 overflow-hidden">
              {/* Complex Background Motif */}
              <View className="absolute -top-10 -right-10 w-40 h-40 bg-emerald-500/5 rounded-full blur-3xl" />
              <View className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500/20 shadow-xl shadow-emerald-500" />

              <View className="flex-row items-center justify-between mb-8">
                <View>
                  <RNText className="text-3xl font-black text-white leading-none uppercase tracking-[-1.5px]">Digital{'\n'}Prescription</RNText>
                  <RNText className="text-emerald-500 font-bold text-[8px] uppercase tracking-[4px] mt-2 ml-1">Precision Medical Lab</RNText>
                </View>
                <View className="w-10 h-10 rounded-full border border-white/10 items-center justify-center">
                  <MaterialCommunityIcons name="molecule" size={18} color="#10b981" className="opacity-50" />
                </View>
              </View>

              <View className="flex-row items-center gap-6">
                <View className="w-40 h-40 bg-slate-900 rounded-[2.5rem] items-center justify-center border border-slate-800 shadow-inner relative overflow-hidden">
                  <View className="absolute inset-2 border border-dashed border-emerald-500/20 rounded-[2rem]" />

                  {loadingImage ? (
                    <ActivityIndicator color="#10b981" />
                  ) : imageUri ? (
                    <Image source={{ uri: imageUri }} className="w-full h-full opacity-90" />
                  ) : (
                    <View className="items-center">
                      <View className="w-16 h-16 rounded-full bg-emerald-500/10 items-center justify-center mb-3">
                        <MaterialCommunityIcons name="camera-plus" size={32} color="#10b981" />
                      </View>
                      <RNText className="text-emerald-500/40 font-black text-[8px] uppercase tracking-widest">Capture Hub</RNText>
                    </View>
                  )}

                  {/* Neon Scanner Line (Active only when awaiting file) */}
                  {!imageUri && !loadingImage && (
                    <View className="absolute w-full h-[2px] bg-emerald-400 top-1/2 shadow-lg shadow-emerald-400 opacity-30" />
                  )}
                </View>

                <View className="flex-1 justify-center py-2">
                  <View className="bg-slate-900/50 p-4 rounded-3xl border border-white/5 mb-4">
                    <RNText className={`text-[9px] leading-4 font-black uppercase tracking-widest ${(!address || !imageUri) ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {!address
                        ? "📍 1. Select Delivery Area"
                        : !imageUri
                          ? "📷 2. Upload Prescription"
                          : "✅ 3. All Systems Ready"}
                    </RNText>
                    <RNText className="text-slate-400 text-[8px] font-medium leading-3 mt-1.5 opacity-60">
                      Step-by-step: Pick your area, upload photo, and get best prices.
                    </RNText>
                  </View>

                  <View className="flex-row gap-3 ml-2">
                    <View className={`w-1.5 h-1.5 rounded-full ${address ? 'bg-emerald-500 shadow-sm shadow-emerald-500' : 'bg-slate-800'}`} />
                    <View className={`w-1.5 h-1.5 rounded-full ${imageUri ? 'bg-emerald-500 shadow-sm shadow-emerald-500' : 'bg-slate-800'}`} />
                  </View>
                </View>
              </View>

              {(imageUri && address) && (
                <TouchableOpacity
                  disabled={submitting}
                  onPress={handleSubmit}
                  className="mt-10 bg-emerald-600 py-6 rounded-[2rem] items-center justify-center flex-row shadow-2xl shadow-emerald-500/40"
                >
                  <MaterialCommunityIcons name="lightning-bolt" size={20} color="#FFF" />
                  <RNText className="text-white font-black text-sm ml-3 uppercase tracking-[3px]">Find Best Prices</RNText>
                  {submitting && <ActivityIndicator color="#FFF" className="ml-3" />}
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        </View>

        {/* 💎 Professional Service Grid */}
        <View className="mb-6">
          <RNText className="text-[10px] font-black text-slate-400 uppercase tracking-[4px] ml-2 mb-6">Medical Logistics Suite</RNText>
          <View className="flex-row flex-wrap justify-between gap-y-6">
            <QuickActionTile
              icon="layers-search-outline"
              title="Active Bids"
              subtitle="Real-time Quotes"
              color="#10b981"
              onPress={() => router.push('/prescription')}
            />
            <QuickActionTile
              icon="calendar-check-outline"
              title="History"
              subtitle="Order Records"
              color="#3b82f6"
              onPress={() => router.push('/history')}
            />
          </View>
        </View>
      </ScrollView>

      {/* --- Modals Integration (Light Contrast) --- */}

      {/* Upload Options Modal */}
      <Portal>
        <Modal visible={isOptionModalVisible} transparent animationType="slide">
          <View className="flex-1 justify-end bg-slate-900/10">
            <BlurView intensity={30} tint="light" className="absolute inset-0" />
            <View className="bg-white rounded-t-[3.5rem] p-12 shadow-2xl border-t border-slate-100">
              <View className="items-center mb-10"><View className="w-16 h-1.5 bg-slate-100 rounded-full" /></View>
              <RNText className="text-3xl font-black text-slate-900 tracking-tighter uppercase mb-2">Digital Scan</RNText>
              <RNText className="text-[10px] font-bold text-emerald-600 uppercase tracking-[4px] mb-12">Select visual source hub</RNText>

              <View className="flex-row gap-6 mb-10">
                <TouchableOpacity
                  className="flex-1 bg-slate-50 p-10 rounded-[2.5rem] items-center border border-slate-100 shadow-sm"
                  onPress={async () => (await requestPermissions()) && (openCamera(), setOptionModalVisible(false))}
                >
                  <View className="w-16 h-16 rounded-[1.5rem] bg-emerald-500 items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                    <MaterialCommunityIcons name="camera" size={32} color="white" />
                  </View>
                  <RNText className="text-slate-900 font-black text-xs uppercase tracking-widest">Camera</RNText>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-1 bg-slate-50 p-10 rounded-[2.5rem] items-center border border-slate-100 shadow-sm"
                  onPress={async () => (await requestPermissions()) && (openGallery(), setOptionModalVisible(false))}
                >
                  <View className="w-16 h-16 rounded-[1.5rem] bg-blue-500 items-center justify-center mb-4 shadow-lg shadow-blue-500/20">
                    <MaterialCommunityIcons name="image" size={32} color="white" />
                  </View>
                  <RNText className="text-slate-900 font-black text-xs uppercase tracking-widest">Library</RNText>
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={() => setOptionModalVisible(false)} className="py-6 bg-slate-900 rounded-[2rem] items-center shadow-lg shadow-slate-400">
                <RNText className="text-white font-bold text-xs uppercase tracking-[4px]">Abort Action</RNText>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </Portal>

      {/* Stores Selection Modal */}
      <Modal visible={showStoresModal} animationType="slide" transparent>
        <View className="flex-1 bg-slate-900/10 justify-end">
          <BlurView intensity={30} tint="light" className="absolute inset-0" />
          <View style={{ maxHeight: '85%' }} className="bg-white rounded-t-[3.5rem] shadow-2xl border-t border-slate-100 p-10">
            <View className="items-center py-4 mb-4"><View className="w-16 h-1.5 bg-slate-100 rounded-full" /></View>
            <View className="flex-row justify-between items-center mb-8">
              <View>
                <RNText className="text-3xl font-black text-slate-900 tracking-tighter uppercase">Nearby Pharmacies</RNText>
                <RNText className="text-[10px] font-bold text-emerald-600 uppercase tracking-[3px] mt-1.5 ml-1">Select stores to get quotes from</RNText>
              </View>
              <TouchableOpacity onPress={() => setShowConfirmModal(true)} className="bg-slate-50 p-4 rounded-2xl">
                <MaterialCommunityIcons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} className="mb-10">
              <RNText className="text-rose-600 text-[10px] font-black uppercase tracking-widest mb-6 bg-rose-50 p-3 rounded-xl border border-rose-100 text-center">
                Selection Restricted to {MAX_SELECTION} Units Maximum
              </RNText>

              {nearbyStores?.map((store) => {
                const isSelected = selectedStores.includes(store.id);

                return (
                  <TouchableOpacity
                    key={store.id}
                    onPress={() => toggleStore(store.id)}
                    className={`p-6 rounded-[2rem] mb-5 border-2 ${isSelected
                      ? 'bg-emerald-50 border-emerald-500'
                      : 'bg-slate-50 border-transparent'
                      }`}
                    style={{
                      opacity:
                        !isSelected && selectedStores.length >= MAX_SELECTION
                          ? 0.5
                          : 1,
                    }}
                  >
                    <View className="flex-row items-center">
                      <Image
                        source={{
                          uri: store.store_image
                            ? `${BASE_URL}${store.store_image}`
                            : 'https://via.placeholder.com/100',
                        }}
                        className="w-16 h-16 rounded-2xl mr-4 bg-slate-200"
                      />

                      <View className="flex-1">
                        <RNText className="text-slate-900 font-black text-base uppercase tracking-tighter">
                          {store.name}
                        </RNText>
                        <RNText
                          className="text-slate-500 font-bold text-[9px] uppercase tracking-widest mt-1"
                          numberOfLines={1}
                        >
                          {store.address}
                        </RNText>
                      </View>

                      <MaterialCommunityIcons
                        name={
                          isSelected
                            ? "checkbox-marked-circle"
                            : "checkbox-blank-circle-outline"
                        }
                        size={24}
                        color={isSelected ? "#10b981" : "#cbd5e1"}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View className="pt-6 border-t border-slate-100">
              <TouchableOpacity
                disabled={sending || selectedStores.length === 0}
                onPress={handleSendToStores}
                className={`py-7 rounded-[2.5rem] items-center shadow-2xl ${sending || selectedStores.length === 0 ? 'bg-slate-200' : 'bg-emerald-600 shadow-emerald-500/30'}`}
              >
                {sending ? (
                  <View className="flex-row items-center">
                    <ActivityIndicator color="#94a3b8" size="small" className="mr-2" />
                    <RNText className="text-slate-400 font-bold text-xs uppercase tracking-[4px]">
                      Sending...
                    </RNText>
                  </View>
                ) : (
                  <RNText className={selectedStores.length === 0 ? "text-slate-400 font-bold text-xs uppercase tracking-[4px]" : "text-white font-bold text-xs uppercase tracking-[4px]"}>
                    Send to Pharmacies
                  </RNText>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Image Options Modal (Change/View/Remove) - Implementation requested */}
      <Portal>
        <Modal visible={isImageOptionsVisible} transparent animationType="slide">
          <View className="flex-1 justify-end bg-slate-900/10">
            <BlurView intensity={30} tint="light" className="absolute inset-0" />
            <View className="bg-white rounded-t-[3.5rem] p-12 shadow-2xl border-t border-slate-100">
              <View className="items-center mb-10"><View className="w-16 h-1.5 bg-slate-100 rounded-full" /></View>
              <RNText className="text-3xl font-black text-slate-900 tracking-tighter uppercase mb-2">Photo Hub</RNText>
              <RNText className="text-[10px] font-bold text-emerald-600 uppercase tracking-[4px] mb-12">Manage active prescription</RNText>

              <View className="flex-row gap-4 mb-10">
                <TouchableOpacity
                  className="flex-1 bg-slate-50 p-6 rounded-[2rem] items-center border border-slate-100 shadow-sm"
                  onPress={() => { setImageOptionsVisible(false); setOptionModalVisible(true); }}
                >
                  <View className="w-14 h-14 rounded-2xl bg-emerald-500 items-center justify-center mb-3 shadow-lg shadow-emerald-500/20">
                    <MaterialCommunityIcons name="camera-flip" size={24} color="white" />
                  </View>
                  <RNText className="text-slate-900 font-black text-[10px] uppercase tracking-widest">Change</RNText>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-1 bg-slate-50 p-6 rounded-[2rem] items-center border border-slate-100 shadow-sm"
                  onPress={() => { setImageOptionsVisible(false); setImageViewVisible(true); }}
                >
                  <View className="w-14 h-14 rounded-2xl bg-blue-500 items-center justify-center mb-3 shadow-lg shadow-blue-500/20">
                    <MaterialCommunityIcons name="eye-outline" size={24} color="white" />
                  </View>
                  <RNText className="text-slate-900 font-black text-[10px] uppercase tracking-widest">View</RNText>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-1 bg-slate-100 p-6 rounded-[2rem] items-center border border-slate-100 shadow-sm"
                  onPress={() => { setImageUri(null); setImage(null); setImageOptionsVisible(false); }}
                >
                  <View className="w-14 h-14 rounded-2xl bg-rose-500 items-center justify-center mb-3 shadow-lg shadow-rose-500/20">
                    <MaterialCommunityIcons name="trash-can-outline" size={24} color="white" />
                  </View>
                  <RNText className="text-slate-900 font-black text-[10px] uppercase tracking-widest text-rose-600">Remove</RNText>
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={() => setImageOptionsVisible(false)} className="py-6 bg-slate-900 rounded-[2rem] items-center shadow-lg shadow-slate-400">
                <RNText className="text-white font-bold text-xs uppercase tracking-[4px]">Close Lab</RNText>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </Portal>

      {/* Full Screen Image Viewer Modal */}
      <Modal visible={isImageViewVisible} transparent animationType="fade">
        <View style={styles.fullScreenModal}>
          <BlurView intensity={90} tint="dark" className="absolute inset-0" />
          <TouchableOpacity
            onPress={() => setImageViewVisible(false)}
            style={[styles.closeButton, { zIndex: 100, backgroundColor: 'rgba(255,255,255,0.2)', padding: 10, borderRadius: 20 }]}
          >
            <MaterialCommunityIcons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {imageUri && (
            <Image
              source={{ uri: imageUri }}
              style={{ width: '90%', height: '80%', resizeMode: 'contain' }}
            />
          )}
        </View>
      </Modal>

      {/* Confirmation Modal */}
      <Modal visible={showConfirmModal} transparent animationType="fade">
        <View className="flex-1 justify-center items-center bg-slate-900/10 p-6">
          <BlurView intensity={20} tint="light" className="absolute inset-0" />
          <View className="bg-white w-full rounded-[3rem] p-10 shadow-2xl border border-slate-100">
            <View className="w-20 h-20 bg-rose-50 rounded-[2rem] items-center justify-center mb-8 border border-rose-100">
              <MaterialCommunityIcons name="alert-decagram" size={40} color="#e11d48" />
            </View>
            <RNText className="text-3xl font-black text-slate-900 mb-2 uppercase tracking-tighter">Cancel Order?</RNText>
            <RNText className="text-slate-500 text-[10px] font-bold leading-5 mb-10 uppercase tracking-widest">
              This will clear your current prescription data.
            </RNText>
            <View className="flex-row gap-4">
              <TouchableOpacity onPress={() => setShowConfirmModal(false)} className="flex-1 bg-slate-100 h-16 rounded-2xl items-center justify-center">
                <RNText className="text-slate-500 text-[10px] font-black uppercase tracking-widest">Go Back</RNText>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setShowConfirmModal(false);
                  setShowStoresModal(false);
                  setEmergency(false);
                  setSelectedStores([]);
                  setImageUri(null);
                  setImage(null);
                }}
                className="flex-1 bg-rose-500 h-16 rounded-2xl items-center justify-center shadow-lg shadow-rose-500/30"
              >
                <RNText className="text-white text-[10px] font-black uppercase tracking-widest">Yes, Cancel</RNText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Map Modal Integration */}
      {modalVisible && (
        <MapModal
          setModalVisible={(val: boolean) => setModalVisible(val)}
          setCurrentLocation={(loc: any) => setCurrentLocation(loc)}
          currentlocation={currentlocation as any}
          setAddress={(addr: string) => setAddress(addr)}
          address={address || ""}
        />
      )}

      {/* 🚨 Emergency Mode Reviewing Modal */}
      <Portal>
        <Modal visible={reviewingModalVisible} transparent animationType="fade">
          <View className="flex-1 bg-black/60 items-center justify-center px-6">
            <View className="bg-white rounded-[2rem] w-full p-8 items-center shadow-2xl">
              <View className="w-20 h-20 rounded-full bg-emerald-50 mb-6 items-center justify-center">
                <MaterialCommunityIcons name="radar" size={40} color="#10b981" />
              </View>

              <RNText className="text-xl font-black text-slate-900 text-center uppercase tracking-tight mb-2">
                {reviewingCount > 0 ? `${reviewingCount} Pharmacies` : "Waiting for Pharmacies"}
              </RNText>

              <RNText className="text-sm font-medium text-slate-500 text-center mb-8">
                {reviewingCount > 0
                  ? "are reviewing your prescription. You will be notified as soon as they provide a quote."
                  : "to review your prescription. We will alert you once they respond."}
              </RNText>

              <TouchableOpacity
                onPress={() => {
                  setReviewingModalVisible(false);
                  resetState();
                  router.push('/history');
                }}
                className="w-full bg-emerald-600 py-4 rounded-xl items-center flex-row justify-center shadow-lg shadow-emerald-500/30"
              >
                <MaterialCommunityIcons name="timeline-check-outline" size={20} color="#FFF" />
                <RNText className="text-white font-bold text-sm uppercase tracking-widest ml-2">
                  Track Status
                </RNText>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </Portal>

      <RatingBottomSheet
        isVisible={ratingModalVisible}
        onClose={() => setRatingModalVisible(false)}
        orderId={pendingRatingOrder?.id || 0}
        raterType="user"
        orderStatus={pendingRatingOrder?.user_status || ''}
        cancelledBy={pendingRatingOrder?.cancelled_by}
        onSuccess={() => {
          setRatingModalVisible(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // backgroundColor: '#F5F5F5',
    padding: 20,
    justifyContent: 'center',
  }, skeleton: {
    backgroundColor: '#e0e0e0', // light gray
    borderRadius: 70, // circular like avatar
  },
  avatarWithBorder: {
    position: 'relative',          // for absolute camera icon positioning
    borderWidth: 2,                // thickness of border
    borderColor: '#10B981',        // blue border color
    borderRadius: 20,              // round border matching avatar radius
    padding: 50,                   // some padding so border doesn't clip image
    alignSelf: 'center',          // center horizontally
  },

  heading: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#E53935',
    marginBottom: 20,
    textAlign: 'center',
  },
  locationIconWrapper: {
    position: 'absolute',
    top: 20,
    right: 20,
    backgroundColor: '#E0F7FA',
    padding: 8,
    borderRadius: 25,
    elevation: 3,
  },
  avatarContainer: {
    alignSelf: 'center',
    position: 'relative',
  },
  avatarImage: {
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  cameraIconContainer: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#000',
    borderRadius: 20,
    padding: 6,
  },
  instructionText: {
    textAlign: 'center',
    marginTop: 12,
    fontSize: 16,
    color: '#555',
  },
  submitButton: {
    marginTop: 30,
    backgroundColor: '#10B981',
    borderRadius: 0,
  },
  removeButton: {
    marginTop: 15,
    borderColor: 'red',
    borderRadius: 8,
  },
  fullScreenModal: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
  },
  bottomSheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  bottomSheet: {
    backgroundColor: '#fff',
    paddingVertical: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
    alignItems: 'center',
  },
  modalCloseBtn: {
    alignSelf: 'flex-end',
    marginRight: 10,
    marginBottom: 10,
  },
  optionLabel: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 15,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 40,
  },
  optionButton: {
    alignItems: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    // backgroundColor: 'black',
    borderWidth: 1, // Use borderWidth for the border
    borderColor: '#B0BEC5', // Light gray color for border (you can adjust to your preference)

    borderRadius: 40, // This makes the icon container round
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10, // Space between icon and text
  },
  optionText: {
    marginTop: 6,
    fontSize: 14,
    color: '#333',
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
  },
  changeText: {
    marginLeft: 8,
    color: '#1E88E5',
    fontWeight: '600',
    fontSize: 16,
  },
  locationInfo: {
    marginTop: 16,
  },
  map: {
    flex: 1,
  },

  closeButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
