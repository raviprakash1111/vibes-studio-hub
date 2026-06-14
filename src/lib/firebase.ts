import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDHXdiD2eMvODJExkDB2mrKTh3z6w-yoyE",
  authDomain: "vibes-studio-hub.firebaseapp.com",
  projectId: "vibes-studio-hub",
  storageBucket: "vibes-studio-hub.firebasestorage.app",
  messagingSenderId: "757862713787",
  appId: "1:757862713787:web:3618c34c1fb1b3aca91c9e",
  measurementId: "G-H1MVF514MD"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Analytics if needed (only runs in browser environment)
let analytics;
if (typeof window !== 'undefined') {
  analytics = getAnalytics(app);
}

// Initialize Cloud Firestore and get a reference to the service
const db = getFirestore(app);

export { app, analytics, db };
