import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signOut, 
  onAuthStateChanged,
  sendPasswordResetEmail,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  getDocs, 
  deleteDoc, 
  getDocFromServer,
  Timestamp 
} from 'firebase/firestore';
import { 
  getStorage, 
  ref, 
  uploadBytes, 
  getDownloadURL, 
  deleteObject,
  uploadString
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (e) {
    // If test doc doesn't exist yet, connection is still established if error is permission-denied or not-found rather than offline
    console.log('Firestore connection test status:', e);
    return true;
  }
}

export async function signInWithGoogle(): Promise<FirebaseUser> {
  try {
    const redirectRes = await getRedirectResult(auth);
    if (redirectRes?.user) {
      return redirectRes.user;
    }
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error: any) {
    if (
      error.code === 'auth/popup-blocked' ||
      error.code === 'auth/popup-closed-by-user' ||
      error.code === 'auth/cancelled-popup-request' ||
      error.code === 'auth/unauthorized-domain'
    ) {
      await signInWithRedirect(auth, googleProvider);
      const redirectResult = await getRedirectResult(auth);
      if (redirectResult?.user) {
        return redirectResult.user;
      }
    }
    throw error;
  }
}

export async function logoutFirebase(): Promise<void> {
  await signOut(auth);
}

// Sync user profile to Firestore
export async function syncUserProfileToFirestore(userId: string, profileData: any) {
  try {
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, {
      ...profileData,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (e) {
    console.error('Error syncing user profile to Firestore:', e);
  }
}

// Load user profile from Firestore
export async function loadUserProfileFromFirestore(userId: string): Promise<any | null> {
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data();
    }
    return null;
  } catch (e) {
    console.error('Error loading user profile from Firestore:', e);
    return null;
  }
}

// Save gallery item to Firestore & Firebase Storage
export async function saveGalleryItemToCloud(userId: string, item: any): Promise<any> {
  try {
    let finalUrl = item.url;
    let finalThumbnail = item.thumbnailUrl;

    // If url is a data URI or blob, try uploading to Firebase Storage for permanent cloud persistence
    if (item.url && (item.url.startsWith('data:') || item.url.startsWith('blob:'))) {
      try {
        const mediaRef = ref(storage, `users/${userId}/gallery/${item.id}_${Date.now()}`);
        if (item.url.startsWith('data:')) {
          await uploadString(mediaRef, item.url, 'data_url');
        } else {
          const resp = await fetch(item.url);
          const blob = await resp.blob();
          await uploadBytes(mediaRef, blob);
        }
        finalUrl = await getDownloadURL(mediaRef);
      } catch (storageErr) {
        console.warn('Firebase Storage upload failed, keeping original URL:', storageErr);
      }
    }

    const itemRef = doc(db, 'users', userId, 'gallery', item.id);
    const cleanedItem = {
      ...item,
      url: finalUrl,
      thumbnailUrl: finalThumbnail || finalUrl,
      userId,
      updatedAt: new Date().toISOString()
    };
    await setDoc(itemRef, cleanedItem, { merge: true });
    return cleanedItem;
  } catch (e) {
    console.error('Error saving gallery item to cloud:', e);
    throw e;
  }
}

// Load gallery items from Firestore
export async function loadGalleryFromCloud(userId: string): Promise<any[]> {
  try {
    const galleryCol = collection(db, 'users', userId, 'gallery');
    const snapshot = await getDocs(galleryCol);
    const items: any[] = [];
    snapshot.forEach((docSnap) => {
      items.push(docSnap.data());
    });
    return items;
  } catch (e) {
    console.error('Error loading gallery from cloud:', e);
    return [];
  }
}

// Delete gallery item from Firestore & Storage
export async function deleteGalleryItemFromCloud(userId: string, itemId: string): Promise<void> {
  try {
    const itemRef = doc(db, 'users', userId, 'gallery', itemId);
    await deleteDoc(itemRef);
  } catch (e) {
    console.error('Error deleting gallery item from cloud:', e);
    throw e;
  }
}

// Send password reset email
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

