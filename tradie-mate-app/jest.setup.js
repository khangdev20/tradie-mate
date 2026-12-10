const React = require('react')

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }) => children,
}))

const createNavigatorMock = () => ({
  Navigator: ({ children }) => {
    const firstScreen = React.Children.toArray(children)[0]
    const Component = firstScreen?.props?.component
    return Component
      ? React.createElement(Component, {
          route: { params: {} },
          navigation: {
            navigate: jest.fn(),
            goBack: jest.fn(),
            popToTop: jest.fn(),
          },
        })
      : null
  },
  Screen: () => null,
})

jest.mock('@react-navigation/native', () => ({
  NavigationContainer: ({ children }) => children,
}))

jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: jest.fn(createNavigatorMock),
}))

jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: jest.fn(createNavigatorMock),
}))

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }) => children,
  SafeAreaView: ({ children }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))

jest.mock('@rnmapbox/maps', () => ({
  setAccessToken: jest.fn(),
  MapView: 'MapView',
  Camera: 'Camera',
  ShapeSource: 'ShapeSource',
  LineLayer: 'LineLayer',
  PointAnnotation: 'PointAnnotation',
}))

jest.mock('@stripe/stripe-react-native', () => ({
  initStripe: jest.fn(() => Promise.resolve()),
}))

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(() => Promise.resolve()),
    requestPermission: jest.fn(() => Promise.resolve({ authorizationStatus: 1 })),
    displayNotification: jest.fn(() => Promise.resolve()),
  },
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}))

jest.mock('@react-native-firebase/messaging', () => {
  const messaging = () => ({
    onMessage: jest.fn(() => jest.fn()),
    registerDeviceForRemoteMessages: jest.fn(() => Promise.resolve()),
    getToken: jest.fn(() => Promise.resolve('test-fcm-token-1234567890')),
  })
  return messaging
})

jest.mock('@react-native-firebase/app', () => ({
  __esModule: true,
  default: {},
  firebase: {},
}))

jest.mock('@react-native-firebase/firestore', () => {
  const firestore = () => ({
    collection: jest.fn(() => ({
      doc: jest.fn(() => ({
        set: jest.fn(() => Promise.resolve()),
        update: jest.fn(() => Promise.resolve()),
        delete: jest.fn(() => Promise.resolve()),
        get: jest.fn(() => Promise.resolve({ exists: false, data: () => null })),
      })),
    })),
  })
  firestore.FieldValue = { serverTimestamp: jest.fn(() => ({ _methodName: 'serverTimestamp' })) }
  return firestore
})

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}))

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(() => Promise.resolve(true)),
    signIn: jest.fn(() => Promise.resolve({
      data: {
        idToken: 'test-google-id-token',
        user: { name: 'Test Tradie', email: 'test@example.com', photo: null },
      },
    })),
    signOut: jest.fn(() => Promise.resolve()),
  },
}))

jest.mock('@invertase/react-native-apple-authentication', () => ({
  __esModule: true,
  default: {
    performRequest: jest.fn(() => Promise.resolve({
      identityToken: 'test-apple-token',
      fullName: { givenName: 'Test', familyName: 'Tradie' },
      email: 'test@example.com',
    })),
    Operation: { LOGIN: 'LOGIN' },
    Scope: { FULL_NAME: 'FULL_NAME', EMAIL: 'EMAIL' },
  },
}))

jest.mock('react-native-biometrics', () => {
  return jest.fn().mockImplementation(() => ({
    isSensorAvailable: jest.fn(() => Promise.resolve({ available: false })),
    simplePrompt: jest.fn(() => Promise.resolve({ success: false })),
  }))
})

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}))

jest.mock('@react-native-community/geolocation', () => ({
  requestAuthorization: jest.fn(),
  getCurrentPosition: jest.fn((success) => success({
    coords: {
      latitude: -27.4698,
      longitude: 153.0251,
      accuracy: 10,
    },
  })),
  watchPosition: jest.fn(() => 1),
  clearWatch: jest.fn(),
}))

jest.mock('react-native-signature-canvas', () => 'SignatureCanvas')

jest.mock('react-native-url-polyfill/auto', () => ({}))

jest.mock('react-native-keychain', () => {
  const credentials = new Map()
  return {
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WhenUnlockedThisDeviceOnly' },
    getGenericPassword: jest.fn(async ({ service }) => credentials.get(service) ?? false),
    setGenericPassword: jest.fn(async (username, password, { service }) => {
      credentials.set(service, { service, username, password })
      return { service }
    }),
    resetGenericPassword: jest.fn(async ({ service }) => {
      credentials.delete(service)
      return true
    }),
  }
})

jest.mock('react-native-mmkv', () => ({
  MMKV: jest.fn().mockImplementation(() => {
    const values = new Map()
    return {
      set: jest.fn((key, value) => values.set(key, value)),
      getString: jest.fn((key) => values.get(key)),
      getBoolean: jest.fn((key) => values.get(key)),
      delete: jest.fn((key) => values.delete(key)),
      clearAll: jest.fn(() => values.clear()),
    }
  }),
}))

jest.mock('react-native-config', () => ({}))

jest.mock('react-native-localize', () => ({
  getLocales: jest.fn(() => []),
}))

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon')

jest.mock('react-native-vision-camera', () => ({
  Camera: 'Camera',
  useCameraDevice: jest.fn(() => null),
  useCameraPermission: jest.fn(() => ({
    hasPermission: false,
    requestPermission: jest.fn(() => Promise.resolve(false)),
  })),
}))

jest.mock('@nozbe/watermelondb', () => ({
  Database: class {
    constructor() {}
    write = jest.fn(async (work) => work())
    get = () => ({
      query: () => ({ fetch: jest.fn(() => Promise.resolve([])) }),
      create: jest.fn(() => Promise.resolve({ id: 'local-id' })),
      find: jest.fn(() => Promise.resolve({ update: jest.fn(() => Promise.resolve()) })),
    })
  },
  Model: class {},
  appSchema: (schema) => schema,
  tableSchema: (schema) => schema,
}))

jest.mock('@nozbe/watermelondb/adapters/sqlite', () => ({
  __esModule: true,
  default: class {},
}))

jest.mock('@nozbe/watermelondb/decorators', () => ({
  field: () => () => {},
  text: () => () => {},
  date: () => () => {},
}))

// Native date/time picker: render a host element that tests can drive.
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: 'DateTimePicker',
  DateTimePickerAndroid: { open: jest.fn() },
}))

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  types: { images: 'public.image', pdf: 'com.adobe.pdf' },
  errorCodes: {
    OPERATION_CANCELED: 'OPERATION_CANCELED',
    IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS',
    UNABLE_TO_OPEN_FILE_TYPE: 'UNABLE_TO_OPEN_FILE_TYPE',
    NULL_PRESENTER: 'NULL_PRESENTER',
  },
  isErrorWithCode: (err) => Boolean(err && typeof err === 'object' && 'code' in err),
}))
