// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Load configuration from a separate file
async function loadConfig() {
    try {
        const response = await fetch('/config.json');
        const config = await response.json();
        return config;
    } catch (error) {
        console.error('Error loading configuration:', error);
        throw error;
    }
}

// Initialize Firebase
let app, auth, db;

async function initializeFirebase() {
    try {
        const firebaseConfig = await loadConfig();
        app = initializeApp(firebaseConfig);
        auth = getAuth(app);
        db = getFirestore(app);
    } catch (error) {
        console.error('Error initializing Firebase:', error);
    }
}

// Initialize Firebase immediately
initializeFirebase();

export { auth, db }; 