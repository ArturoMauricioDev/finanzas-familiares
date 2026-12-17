process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = "test-web-client";
process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = "test-android-client";
process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = "test-ios-client";

jest.mock("expo-system-ui", () => ({
  setBackgroundColorAsync: jest.fn(async () => {}),
}));

jest.mock("react-native-nitro-google-signin", () => ({
  GoogleOneTapSignIn: {
    configure: jest.fn(),
    checkPlayServices: jest.fn(async () => undefined),
    signIn: jest.fn(async () => ({ type: "noSavedCredentialFound", data: null })),
    createAccount: jest.fn(async () => ({ type: "cancelled", data: null })),
    presentExplicitSignIn: jest.fn(async () => ({ type: "cancelled", data: null })),
  },
  statusCodes: {
    PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
    SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED",
    DEVELOPER_ERROR: "DEVELOPER_ERROR",
    ONE_TAP_START_FAILED: "ONE_TAP_START_FAILED",
  },
  isSuccessResponse: (response) => response?.type === "success",
  isNoSavedCredentialFoundResponse: (response) =>
    response?.type === "noSavedCredentialFound",
  isCancelledResponse: (response) => response?.type === "cancelled",
  isErrorWithCode: (error) => typeof error?.code === "string",
}));

jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    SafeAreaProvider: ({ children }) => React.createElement(View, null, children),
    SafeAreaView: ({ children, ...props }) => React.createElement(View, props, children),
    SafeAreaConsumer: ({ children }) => children(insets),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    initialWindowMetrics: { insets, frame: { x: 0, y: 0, width: 390, height: 844 } },
  };
});

jest.mock("lucide-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Icon = (props) => React.createElement(View, props);
  return new Proxy(
    {},
    {
      get: (_target, property) => (property === "__esModule" ? true : Icon),
    },
  );
});

jest.mock("expo-secure-store", () => {
  const store = new Map();

  return {
    getItemAsync: jest.fn(async (key) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      store.delete(key);
    }),
    __clear: () => store.clear(),
  };
});

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: "denied" })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 19.4326, longitude: -99.1332 },
  })),
  reverseGeocodeAsync: jest.fn(async () => [{ isoCountryCode: "MX" }]),
}));

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ""),
}));

jest.mock("expo-network", () => ({
  getNetworkStateAsync: jest.fn(async () => ({
    isConnected: true,
    isInternetReachable: true,
    type: "WIFI",
  })),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
  NetworkStateType: { NONE: "NONE", WIFI: "WIFI", CELLULAR: "CELLULAR", UNKNOWN: "UNKNOWN" },
}));

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  requestPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[test]" })),
  setNotificationChannelAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}));

jest.mock("expo-device", () => ({
  isDevice: true,
  deviceName: "test-device",
}));

jest.mock("expo-audio", () => {
  const players = [];
  return {
    setAudioModeAsync: jest.fn(async () => {}),
    createAudioPlayer: jest.fn(() => {
      const player = {
        seekTo: jest.fn(async () => {}),
        play: jest.fn(),
        pause: jest.fn(),
        release: jest.fn(),
        remove: jest.fn(),
      };
      players.push(player);
      return player;
    }),
    __players: players,
  };
});

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map();
  return {
    getItem: jest.fn(async (key) => store.get(key) ?? null),
    setItem: jest.fn(async (key, value) => {
      store.set(key, value);
    }),
    removeItem: jest.fn(async (key) => {
      store.delete(key);
    }),
    clear: jest.fn(async () => {
      store.clear();
    }),
    __clear: () => store.clear(),
  };
});
