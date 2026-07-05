// services/firebase.js
import { initializeApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyAhCfj3OvR_w3YpjHcWYwWMA8zWyF2_Ses",
  authDomain: "easy-pills-11bbb.firebaseapp.com",
  projectId: "easy-pills-11bbb",
  storageBucket: "easy-pills-11bbb.firebasestorage.app",
  messagingSenderId: "50236591117",
  appId: "1:50236591117:web:900d78b2b3882176b19944"
};

const app = initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});
export const db = getFirestore(app);
