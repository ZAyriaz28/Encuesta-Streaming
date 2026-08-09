/**
 * firebase-config.js
 * ------------------------------------------------------------------
 * Inicialización centralizada de Firebase (App + Firestore + Auth).
 *
 * *** REEMPLAZA los valores de abajo por los de TU proyecto Firebase ***
 * (Firebase Console -> ⚙️ Configuración del proyecto -> Tus apps -> SDK).
 *
 * Nota de seguridad: estas claves NO son secretas. Firebase está
 * diseñado para que este objeto de configuración viaje en el
 * navegador del cliente; la seguridad real la imponen las
 * Reglas de Firestore (ver firestore.rules), no este archivo.
 * ------------------------------------------------------------------
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";

// 👇👇👇 PEGA AQUÍ TU CONFIGURACIÓN DE FIREBASE 👇👇👇
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDlYg5UIbAfBbBcCvBR-xaEqcfAqQZ89go",
  authDomain: "encuesta-streaming.firebaseapp.com",
  projectId: "encuesta-streaming",
  storageBucket: "encuesta-streaming.firebasestorage.app",
  messagingSenderId: "192243925952",
  appId: "1:192243925952:web:880fa0d205b35ff71e7e25",
  measurementId: "G-TYHXXB99FJ"
};
// 👆👆👆 ------------------------------------------ 👆👆👆

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export const RESPUESTAS_COLLECTION = "respuestas";

export {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
};
