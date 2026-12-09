import React, { useState, useEffect } from 'react';
import { 
  User, 
  NavTab, 
  FrameMode, 
  ARGlassesDevice, 
  GalleryItem, 
  NotificationSettings, 
  SyncState 
} from './types';
import { 
  INITIAL_USER, 
  INITIAL_AR_GLASSES, 
  INITIAL_GALLERY, 
  INITIAL_NOTIFICATIONS 
} from './data/initialData';
import { sanitizeGalleryList, mergeGalleries } from './utils/galleryUtils';
import { hydrateGalleryVideos, deleteVideoBlob } from './utils/mediaStorage';
import { 
  saveGalleryItemToCloud, 
  deleteGalleryItemFromCloud, 
  syncUserProfileToFirestore, 
  loadGalleryFromCloud 
} from './services/firebaseClient';
import { isUnlimitedUser } from './utils/creditUtils';
import { AuthScreen } from './components/AuthScreen';
import { HeaderBar } from './components/HeaderBar';
import { HomeTab } from './components/HomeTab';
import { GalleryTab } from './components/GalleryTab';
import { AITab } from './components/AITab';
import { SettingsTab } from './components/SettingsTab';
import { BottomNav } from './components/BottomNav';
import { ARGlassesManagerModal } from './components/ARGlassesManagerModal';
import { PaywallModal } from './components/PaywallModal';
import { MobileDeviceFrame } from './components/MobileDeviceFrame';
import { GlassesNotConnectedModal } from './components/GlassesNotConnectedModal';
import { BluetoothScannerModal } from './components/BluetoothScannerModal';
import { TutorialModal } from './components/TutorialModal';

export default function App() {
  // Authentication State
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('gocsps_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.email) {
          const profileKey = `gocsps_profile_${parsed.email.toLowerCase()}`;
          const savedAccountProfile = localStorage.getItem(profileKey);
          if (savedAccountProfile) {
            return { ...parsed, ...JSON.parse(savedAccountProfile) };
          }
        }
        return parsed;
      } catch (e) {
        console.warn('Error reading saved user:', e);
      }
    }
    return INITIAL_USER;
  });

  // Main UI Navigation State
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [frameMode, setFrameMode] = useState<FrameMode>('responsive');

  // Hardware AR Glasses State
  const [glasses, setGlasses] = useState<ARGlassesDevice>(INITIAL_AR_GLASSES);
  const [isGlassesModalOpen, setIsGlassesModalOpen] = useState<boolean>(false);
  const [isDisconnectedModalOpen, setIsDisconnectedModalOpen] = useState<boolean>(false);
  const [isBleScannerOpen, setIsBleScannerOpen] = useState<boolean>(false);

  // Subscription Paywall Modal State
  const [isPaywallOpen, setIsPaywallOpen] = useState<boolean>(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(false);

  // Gallery & Media Vault - isolated per logged in account
  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    if (user?.email) {
      const accountKey = `gocsps_gallery_${user.email.toLowerCase()}`;
      const saved = localStorage.getItem(accountKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return sanitizeGalleryList(parsed);
          }
        } catch (e) {
          console.warn('Error parsing stored gallery:', e);
        }
      }
      if (user.gallery && user.gallery.length > 0) return sanitizeGalleryList(user.gallery);
    }
    return INITIAL_GALLERY;
  });

  // Pre-selected gallery item for AI analysis
  const [preSelectedAiItem, setPreSelectedAiItem] = useState<GalleryItem | null>(null);

  // Notification Controls
  const [notifications, setNotifications] = useState<NotificationSettings>(INITIAL_NOTIFICATIONS);

  // Synchronization State
  const [syncState, setSyncState] = useState<SyncState>({
    isSyncing: false,
    lastSyncedAt: new Date().toISOString(),
    pendingCount: 0,
    statusText: 'Synchronized with GoCSPS Cloud',
  });

  // Toast Notification
  const [toastMsg, setToastMsg] = useState<string>('');

  // Flag to track whether cloud gallery has finished initial loading for current user
  const [isCloudLoaded, setIsCloudLoaded] = useState<boolean>(false);

  // Fetch cloud account data on initial mount, window focus, visibility change, and whenever logged in user changes
  useEffect(() => {
    if (user?.email) {
      setIsCloudLoaded(false);
      fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.user) {
            if (data.user.gallery && Array.isArray(data.user.gallery)) {
              const cloudGal = sanitizeGalleryList(data.user.gallery);
              setGallery((currentGal) => {
                const merged = mergeGalleries(cloudGal, currentGal);
                return merged.length > 0 ? merged : cloudGal;
              });
            }
          }
        })
        .catch((err) => console.warn('Cloud sync load failed:', err))
        .finally(() => {
          setIsCloudLoaded(true);
        });
    } else {
      setIsCloudLoaded(true);
    }

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && user?.email) {
        fetch('/api/user/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: user.email }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.success && data.user && Array.isArray(data.user.gallery)) {
              const cloudGal = sanitizeGalleryList(data.user.gallery);
              setGallery((currentGal) => mergeGalleries(cloudGal, currentGal));
            }
          })
          .catch((err) => console.warn('Cross-device sync error:', err));
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    return () => {
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [user?.email]);

  // Persist user to localStorage under both active session and account profile key
  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem('gocsps_user', JSON.stringify(user));
        if (user.email) {
          const profileKey = `gocsps_profile_${user.email.toLowerCase()}`;
          localStorage.setItem(profileKey, JSON.stringify(user));
        }
      } else {
        localStorage.removeItem('gocsps_user');
      }
    } catch (err) {
      console.warn('Could not save user to localStorage:', err);
    }
  }, [user]);

  // Persist account-isolated gallery to localStorage whenever gallery or user changes & auto-sync to GoCSPS Cloud
  useEffect(() => {
    if (user?.email && isCloudLoaded) {
      const sanitizedGallery = sanitizeGalleryList(gallery);
      try {
        const accountKey = `gocsps_gallery_${user.email.toLowerCase()}`;
        localStorage.setItem(accountKey, JSON.stringify(sanitizedGallery));
      } catch (err) {
        console.warn('LocalStorage quota exceeded or restricted while saving gallery:', err);
      }

      // Sync gallery to server so it persists cross-device and across logouts
      fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          gallery: sanitizedGallery,
          userProfile: user,
        }),
      }).catch((err) => console.warn('Background gallery sync error:', err));
    }
  }, [gallery, user?.email, isCloudLoaded]);

  // Restore playable video Blob URLs from IndexedDB across page refreshes, logouts & logbacks
  useEffect(() => {
    let active = true;
    if (gallery && gallery.length > 0) {
      hydrateGalleryVideos(gallery).then((hydrated) => {
        if (!active) return;
        let needsUpdate = false;
        const updated = gallery.map((item, i) => {
          if (hydrated[i] && hydrated[i].url !== item.url) {
            needsUpdate = true;
            return hydrated[i];
          }
          return item;
        });
        if (needsUpdate) {
          setGallery(updated);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [user?.email, isCloudLoaded, gallery]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  // Profile Update Handler
  const handleUpdateUser = (updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...updatedFields };
      if (updated.email) {
        const profileKey = `gocsps_profile_${updated.email.toLowerCase()}`;
        try {
          localStorage.setItem(profileKey, JSON.stringify(updated));
        } catch (e) {
          console.warn('Error saving profile to localStorage:', e);
        }

        if (updated.uid) {
          syncUserProfileToFirestore(updated.uid, updated);
        }

        // Auto-sync profile changes with backend
        fetch('/api/user/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: updated.email,
            userProfile: updated,
            gallery,
          }),
        }).catch((err) => console.warn('Background profile sync error:', err));
      }
      return updated;
    });
    showToast('Profile changes saved.');
  };

  // Auth Handlers
  const handleLoginSuccess = (authenticatedUser: User) => {
    setIsCloudLoaded(false);
    let finalUser = authenticatedUser;
    if (authenticatedUser?.email) {
      const profileKey = `gocsps_profile_${authenticatedUser.email.toLowerCase()}`;
      const savedProfileStr = localStorage.getItem(profileKey);
      if (savedProfileStr) {
        try {
          const parsed = JSON.parse(savedProfileStr);
          finalUser = { ...authenticatedUser, ...parsed };
        } catch (e) {
          console.warn('Error parsing stored account profile:', e);
        }
      }
    }

    setUser(finalUser);

    if (finalUser?.email) {
      const tutorialKey = `gocsps_tutorial_shown_${finalUser.email.toLowerCase()}`;
      const hasShown = localStorage.getItem(tutorialKey);
      if (!hasShown) {
        setIsTutorialOpen(true);
        localStorage.setItem(tutorialKey, 'true');
      }
    }

    if (finalUser?.uid) {
      syncUserProfileToFirestore(finalUser.uid, finalUser);
      loadGalleryFromCloud(finalUser.uid).then((cloudItems) => {
        if (cloudItems && cloudItems.length > 0) {
          setGallery((prev) => mergeGalleries(sanitizeGalleryList(cloudItems), prev));
        }
      }).catch(err => console.warn('Cloud gallery load error:', err));
    }

    // Sync user profile to backend server
    if (finalUser?.email) {
      fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: finalUser.email,
          userProfile: finalUser,
        }),
      }).catch((err) => console.warn('Login sync error:', err));
    }

    // Load account-isolated gallery for this specific user (merging local & cloud items)
    let localItems: GalleryItem[] = [];
    if (finalUser?.email) {
      const accountKey = `gocsps_gallery_${finalUser.email.toLowerCase()}`;
      const saved = localStorage.getItem(accountKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            localItems = sanitizeGalleryList(parsed);
          }
        } catch (e) {
          console.warn('Error parsing stored gallery:', e);
        }
      }
    }

    let cloudItems: GalleryItem[] = [];
    if (finalUser.gallery && Array.isArray(finalUser.gallery)) {
      cloudItems = sanitizeGalleryList(finalUser.gallery);
    }

    const merged = mergeGalleries(cloudItems, localItems);
    setGallery(merged.length > 0 ? merged : INITIAL_GALLERY);

    showToast(`Welcome back, ${finalUser.name}!`);
  };

  const handleLogout = () => {
    setIsCloudLoaded(false);
    setUser(null);
    setGallery(INITIAL_GALLERY);
    showToast('Logged out of GoCSPS Platform.');
  };

  // Gallery Handlers
  const handleAddGalleryItem = async (newItem: GalleryItem) => {
    setGallery((prev) => [newItem, ...prev]);
    showToast(`Added "${newItem.title}" to Gallery`);
    if (user?.uid) {
      try {
        await saveGalleryItemToCloud(user.uid, newItem);
      } catch (e) {
        console.warn('Error saving gallery item to cloud:', e);
      }
    }
  };

  const handleDeleteGalleryItem = async (id: string) => {
    deleteVideoBlob(id);
    setGallery((prev) => prev.filter((i) => i.id !== id));
    showToast('Item deleted from gallery.');
    if (user?.uid) {
      try {
        await deleteGalleryItemFromCloud(user.uid, id);
      } catch (e) {
        console.warn('Error deleting gallery item from cloud:', e);
      }
    }
  };

  const handleUpdateCredits = (addedCredits: number) => {
    setUser((prev) => {
      if (!prev) return null;
      const current = prev.credits ?? 50;
      const updated = { ...prev, credits: current + addedCredits };
      if (updated.email) {
        const profileKey = `gocsps_profile_${updated.email.toLowerCase()}`;
        try { localStorage.setItem(profileKey, JSON.stringify(updated)); } catch (e) {}
        if (updated.uid) syncUserProfileToFirestore(updated.uid, updated);
      }
      return updated;
    });
    showToast(`Successfully added ${addedCredits} AI Credits!`);
  };

  const handleDeductCredits = (amount: number) => {
    setUser((prev) => {
      if (!prev) return null;
      if (isUnlimitedUser(prev.email)) return prev;
      const current = prev.credits ?? 50;
      const updated = { ...prev, credits: Math.max(0, current - amount) };
      if (updated.email) {
        const profileKey = `gocsps_profile_${updated.email.toLowerCase()}`;
        try { localStorage.setItem(profileKey, JSON.stringify(updated)); } catch (e) {}
        if (updated.uid) syncUserProfileToFirestore(updated.uid, updated);
      }
      return updated;
    });
  };

  // Helper check if AR Glasses are connected
  const checkGlassesConnected = (): boolean => {
    if (!glasses.connected || glasses.connectionType === 'disconnected') {
      setIsDisconnectedModalOpen(true);
      return false;
    }
    return true;
  };

  // Connect Bluetooth from BLE scanner or direct request
  const handleSelectBleDevice = (selectedDevice: { name: string; batteryLevel: number; signalStrength: number }) => {
    setGlasses((prev) => ({
      ...prev,
      name: selectedDevice.name,
      connected: true,
      connectionType: 'bluetooth',
      batteryLevel: selectedDevice.batteryLevel,
      signalStrength: selectedDevice.signalStrength,
      isStreaming: true,
    }));
    showToast(`Paired & connected to "${selectedDevice.name}" via BLE 5.3!`);
  };

  // Disconnect AR Glasses
  const handleDisconnectGlasses = () => {
    setGlasses((prev) => ({
      ...prev,
      name: 'No Device Connected',
      connected: false,
      connectionType: 'disconnected',
      batteryLevel: 0,
      signalStrength: 0,
      isStreaming: false,
      recordingActive: false,
    }));
    showToast('AR Glasses disconnected.');
  };

  // Hardware Quick Snap Photo
  const handleQuickCaptureFromGlasses = () => {
    if (!checkGlassesConnected()) return;

    const newCap: GalleryItem = {
      id: `cap-${Date.now()}`,
      title: `AR Glasses Photo - ${new Date().toLocaleTimeString()}`,
      type: 'photo',
      source: 'ar_glasses',
      url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
      createdAt: new Date().toISOString(),
      fileSize: '4.8 MB',
      tags: ['AR Glasses', 'Live Snapshot'],
    };
    handleAddGalleryItem(newCap);
    showToast('Photo captured from GoCSPS AR Glasses!');
  };

  // Hardware Toggle Record Video
  const handleToggleRecordVideo = () => {
    if (!checkGlassesConnected()) return;

    const newRecState = !glasses.recordingActive;
    setGlasses((prev) => ({ ...prev, recordingActive: newRecState }));
    if (newRecState) {
      showToast('AR Glasses 4K HD Video Recording Started...');
    } else {
      const newVideoItem: GalleryItem = {
        id: `rec-video-${Date.now()}`,
        title: `AR Glasses HD Recording - ${new Date().toLocaleTimeString()}`,
        type: 'video',
        source: 'ar_glasses',
        url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        createdAt: new Date().toISOString(),
        fileSize: '18.6 MB',
        tags: ['AR Glasses Video', '4K Stream', 'Live HUD Recording'],
      };
      handleAddGalleryItem(newVideoItem);
      showToast('HD Video recording stopped & saved to Safety Gallery!');
    }
  };

  // Personal Data Sync Handler
  const handleTriggerSync = async () => {
    if (!user) return;
    setSyncState((prev) => ({ ...prev, isSyncing: true }));

    try {
      const res = await fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          gallery,
          settings: notifications,
          userProfile: user,
        }),
      });
      const data = await res.json();
      setSyncState({
        isSyncing: false,
        lastSyncedAt: new Date().toISOString(),
        pendingCount: 0,
        statusText: data.serverMessage || 'Data synchronized',
      });
      setUser((prev) => (prev ? { ...prev, lastSynced: new Date().toISOString() } : null));
      showToast('Personal data & gallery successfully synced with GoCSPS Cloud!');
    } catch (err) {
      setSyncState((prev) => ({ ...prev, isSyncing: false }));
      showToast('Local sync complete.');
    }
  };

  // Subscription Plan Update Handler
  const handleUpdateSubscription = (newPlanName: string) => {
    if (user) {
      handleUpdateUser({
        subscribed: true,
        plan: newPlanName,
        subscriptionExpires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      });
      showToast(`Account upgraded to ${newPlanName}!`);
    }
  };

  // Render Login/Signup screen if unauthenticated
  if (!user) {
    return <AuthScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <MobileDeviceFrame mode={frameMode}>
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col pb-20">
        {/* Toast Alert Popup */}
        {toastMsg && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-cyan-500 text-slate-950 px-4 py-2 rounded-full font-bold text-xs shadow-xl animate-bounce flex items-center gap-1.5 border border-cyan-300">
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Header Bar */}
        <HeaderBar
          user={user}
          glasses={glasses}
          frameMode={frameMode}
          onSetFrameMode={setFrameMode}
          onOpenGlassesManager={() => setIsGlassesModalOpen(true)}
          onOpenPaywall={() => setIsPaywallOpen(true)}
          onTriggerSync={handleTriggerSync}
          syncState={syncState}
          onLogout={handleLogout}
        />

        {/* Main Content Area */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 md:p-6">
          {activeTab === 'home' && (
            <HomeTab
              user={user}
              glasses={glasses}
              gallery={gallery}
              onNavigateTab={setActiveTab}
              onOpenGlassesManager={() => setIsGlassesModalOpen(true)}
              onOpenPaywall={() => setIsPaywallOpen(true)}
              onQuickCaptureFromGlasses={handleQuickCaptureFromGlasses}
            />
          )}

          {activeTab === 'gallery' && (
            <GalleryTab
              user={user}
              gallery={gallery}
              onAddGalleryItem={handleAddGalleryItem}
              onDeleteGalleryItem={handleDeleteGalleryItem}
              onSelectForAIAnalysis={(item) => setPreSelectedAiItem(item)}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'ai' && (
            <AITab
              user={user}
              gallery={gallery}
              preSelectedItem={preSelectedAiItem}
              onExportToGallery={handleAddGalleryItem}
              onNavigateTab={setActiveTab}
              onOpenPaywall={() => setIsPaywallOpen(true)}
              onDeductCredits={handleDeductCredits}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              user={user}
              onUpdateUser={handleUpdateUser}
              notifications={notifications}
              onUpdateNotifications={(updatedNotifs) =>
                setNotifications({ ...notifications, ...updatedNotifs })
              }
              frameMode={frameMode}
              onSetFrameMode={setFrameMode}
              onOpenPaywall={() => setIsPaywallOpen(true)}
              onTriggerSync={handleTriggerSync}
              syncState={syncState}
              onLogout={handleLogout}
            />
          )}
        </main>

        {/* Bottom Navigation */}
        <BottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          galleryBadgeCount={gallery.length}
        />

        {/* Hardware AR Glasses Connectivity Modal */}
        <ARGlassesManagerModal
          isOpen={isGlassesModalOpen}
          onClose={() => setIsGlassesModalOpen(false)}
          glasses={glasses}
          onUpdateGlasses={(updated) => setGlasses((prev) => ({ ...prev, ...updated }))}
          onCapturePhoto={handleQuickCaptureFromGlasses}
          onToggleRecord={handleToggleRecordVideo}
          onOpenScanner={() => setIsBleScannerOpen(true)}
          onDisconnectGlasses={handleDisconnectGlasses}
        />

        {/* Glasses Not Connected Alert Modal */}
        <GlassesNotConnectedModal
          isOpen={isDisconnectedModalOpen}
          onClose={() => setIsDisconnectedModalOpen(false)}
          onConnectBluetooth={() => setIsBleScannerOpen(true)}
        />

        {/* Bluetooth Vicinity Device Scanner Modal */}
        <BluetoothScannerModal
          isOpen={isBleScannerOpen}
          onClose={() => setIsBleScannerOpen(false)}
          onSelectDevice={handleSelectBleDevice}
        />

        {/* Credit Refill Modal */}
        <PaywallModal
          isOpen={isPaywallOpen}
          onClose={() => setIsPaywallOpen(false)}
          user={user}
          onUpdateCredits={handleUpdateCredits}
        />

        {/* Onboarding Tutorial Modal */}
        <TutorialModal
          isOpen={isTutorialOpen}
          onClose={() => setIsTutorialOpen(false)}
          userName={user?.name}
        />
      </div>
    </MobileDeviceFrame>
  );
}
