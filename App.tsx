
import React, { useState, useEffect, useCallback } from 'react';
import { GoogleGenerativeAI } from "@google/genai";
import { initializeApp } from "firebase/app";
import { getDatabase, ref as dbRef, onValue, get, set, serverTimestamp, update, runTransaction, child } from "firebase/database";
import { getAuth, signInAnonymously } from "firebase/auth";
import type { SiteConfig, AllCategories, Batch, Module, Lecture, Resource, Notification, RequestedCourse } from './types';
import HomeView from './components/views/HomeView';
import BatchesView from './components/views/BatchesView';
import FavoritesView from './components/views/FavoritesView';
import SectionsView from './components/views/SectionsView';
import ContentView from './components/views/ContentView';
import PlayerView from './components/views/PlayerView';
import NotificationsView from './components/views/NotificationsView';
import RequestCoursesView from './components/views/RequestCoursesView';
import TimerView from './components/views/TimerView';
import AboutMeView from './components/views/AboutMeView';
import AccessLock from './components/modals/AccessLock';
import NamePopup from './components/modals/NamePopup';
import WelcomePopup from './components/modals/WelcomePopup';
import BatchDetailModal from './components/modals/BatchDetailModal';
import RedirectPopup from './components/modals/RedirectPopup';
import KeySuccessPopup from './components/modals/KeySuccessPopup';
import TopNavbar from './components/ui/TopNavbar';
import BottomNavbar from './components/ui/BottomNavbar';
import SliderMenu from './components/ui/SliderMenu';
import Loader from './components/ui/Loader';
import NotificationBanner from './components/ui/NotificationBanner';

// Firebase Config
const firebaseConfig = {
    apiKey: "AIzaSyChwpbFb6M4HtG6zwjg0AXh7Lz9KjnrGZk",
    authDomain: "adminneast.firebaseapp.com",
    databaseURL: "https://adminneast-default-rtdb.firebaseio.com",
    projectId: "adminneast",
    storageBucket: "adminneast.appspot.com",
    messagingSenderId: "883877553418",
    appId: "1:883877553418:web:84ce8200f4b471bfffc6f3",
    measurementId: "G-PCH99BDF1S"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const rtdb = getDatabase(app);
const auth = getAuth(app);


// Gemini Service
const generateOverview = async (title: string, description: string): Promise<string> => {
    try {
        if (!process.env.API_KEY) {
            return "API key not configured. Please contact the administrator.";
        }
        const ai = new GoogleGenerativeAI({ apiKey: process.env.API_KEY });
        const prompt = `Provide a concise, engaging overview for an online course titled "${title}". The course is described as: "${description}". The overview should be about 2-3 paragraphs long, highlight the key benefits, and be suitable for a course catalog. Format the output in simple HTML using paragraphs (<p>) and bold tags (<b>) for emphasis. Do not use markdown.`;
        
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
        });

        const text = response.text?.trim() ?? "Could not generate an overview at this time.";
        return text;
    } catch (error) {
        console.error("Error generating overview with Gemini:", error);
        return "Failed to generate AI overview. The model may be unavailable or an API error occurred.";
    }
};

export default function App() {
    const [loading, setLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [hasAccess, setHasAccess] = useState(false);
    const [showNamePopup, setShowNamePopup] = useState(false);
    const [showWelcomePopup, setShowWelcomePopup] = useState(false);
    const [showKeySuccessPopup, setShowKeySuccessPopup] = useState(false);

    const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
    const [allCategories, setAllCategories] = useState<AllCategories>({});
    const [allRequestedCourses, setAllRequestedCourses] = useState<Record<string, RequestedCourse>>({});
    const [allPersonalNotifications, setAllPersonalNotifications] = useState<Record<string, Notification>>({});
    const [allAnnouncements, setAllAnnouncements] = useState<Record<string, Notification>>({});
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);

    const [userName, setUserName] = useState<string>(() => localStorage.getItem('userName') || 'Guest');
    const [userRole, setUserRole] = useState<string>(() => localStorage.getItem('userRole') || '');
    
    const [favorites, setFavorites] = useState<string[]>(() => JSON.parse(localStorage.getItem('favorites') || '[]'));

    const [currentView, setCurrentView] = useState('home');
    const [navigationStack, setNavigationStack] = useState<{ view: string; context: any }[]>([{ view: 'home', context: {} }]);

    const [modalData, setModalData] = useState<{ batch: Batch; categoryId: string } | null>(null);
    const [redirectData, setRedirectData] = useState<{ type: 'bundles' | 'pdfs' } | null>(null);

    const [homepageNotification, setHomepageNotification] = useState<Notification | null>(null);

    const checkAccess = useCallback(() => {
        const expiry = localStorage.getItem('accessExpiry');
        if (expiry && Date.now() < parseInt(expiry, 10)) {
            setHasAccess(true);
            return true;
        }
        localStorage.removeItem('accessExpiry');
        setHasAccess(false);
        return false;
    }, []);

    const grantAccess = (validityHours: number) => {
        const expiryTimestamp = Date.now() + validityHours * 60 * 60 * 1000;
        localStorage.setItem('accessExpiry', String(expiryTimestamp));
        setHasAccess(true);
        setShowKeySuccessPopup(true);
    };
    
    useEffect(() => {
        signInAnonymously(auth)
            .then((userCredential) => {
                setUserId(userCredential.user.uid);
                setIsAuthenticated(true);
            })
            .catch((error) => console.error("Firebase Auth Error:", error));
    }, []);

    useEffect(() => {
        if (!isAuthenticated) return;

        const access = checkAccess();
        if(!access) {
            setLoading(false);
            return;
        }

        const configRef = dbRef(rtdb, 'siteConfig');
        const categoriesRef = dbRef(rtdb, 'categories');
        const homeNotifRef = dbRef(rtdb, 'notifications');
        const requestedCoursesRef = dbRef(rtdb, 'requestedCourses');
        const personalNotifsRef = dbRef(rtdb, `notificationsV2/personal`);
        const announcementsRef = dbRef(rtdb, `notificationsV2/announcements`);


        const onConfigValue = onValue(configRef, (snapshot) => setSiteConfig(snapshot.val()));
        const onCategoriesValue = onValue(categoriesRef, (snapshot) => setAllCategories(snapshot.val() || {}));
        const onRequestedCoursesValue = onValue(requestedCoursesRef, (snapshot) => setAllRequestedCourses(snapshot.val() || {}));
        const onPersonalNotifsValue = onValue(personalNotifsRef, (snapshot) => setAllPersonalNotifications(snapshot.val() || {}));
        const onAnnouncementsValue = onValue(announcementsRef, (snapshot) => setAllAnnouncements(snapshot.val() || {}));
        
        const onHomeNotifValue = onValue(homeNotifRef, (snapshot) => {
            const notif = snapshot.val();
            const lastTimestamp = JSON.parse(localStorage.getItem('lastHomepageNotificationTimestamp') || '0');
            if (notif && notif.timestamp > lastTimestamp) {
                setHomepageNotification(notif);
                localStorage.setItem('lastHomepageNotificationTimestamp', notif.timestamp);
            }
        });

        Promise.all([get(configRef), get(categoriesRef)]).then(() => {
            setLoading(false);
            const storedName = localStorage.getItem('userName');
            const storedRole = localStorage.getItem('userRole');
            if (!storedName || !storedRole) {
                setShowNamePopup(true);
            } else {
                 const welcomeShown = sessionStorage.getItem('welcomePopupShown');
                 if(!welcomeShown) {
                     setShowWelcomePopup(true);
                     sessionStorage.setItem('welcomePopupShown', 'true');
                 }
            }
        });

        return () => {
            onConfigValue();
            onCategoriesValue();
            onRequestedCoursesValue();
            onHomeNotifValue();
            onPersonalNotifsValue();
            onAnnouncementsValue();
        };
    }, [isAuthenticated, checkAccess]);

    useEffect(() => {
        if (!userId) return;
        let count = 0;
        const readNotifs = JSON.parse(localStorage.getItem(`readNotifs_${userId}`) || '{}');

        Object.keys(allPersonalNotifications).forEach(id => {
            if (!allPersonalNotifications[id].readBy?.[userId]) count++;
        });
        Object.keys(allAnnouncements).forEach(id => {
            if (!allAnnouncements[id].readBy?.[userId]) count++;
        });
        
        setUnreadNotifCount(count);

    }, [allPersonalNotifications, allAnnouncements, userId]);

    const handleNavigate = (view: string, context: any = {}) => {
        setNavigationStack(prev => [...prev, { view, context }]);
        setCurrentView(view);
        window.scrollTo(0, 0);
    };

    const handleNavigateBack = () => {
        if (navigationStack.length > 1) {
            const newStack = [...navigationStack];
            newStack.pop();
            const prevState = newStack[newStack.length - 1];
            setCurrentView(prevState.view);
            setNavigationStack(newStack);
            window.scrollTo(0, 0);
        }
    };
    
    const handleSetUser = (name: string, role: string) => {
        localStorage.setItem('userName', name);
        localStorage.setItem('userRole', role);
        setUserName(name);
        setUserRole(role);
        setShowNamePopup(false);
        if(!sessionStorage.getItem('welcomePopupShown')) {
            setShowWelcomePopup(true);
            sessionStorage.setItem('welcomePopupShown', 'true');
        }
    };

    const toggleFavorite = (batchId: string) => {
        const newFavorites = favorites.includes(batchId)
            ? favorites.filter(id => id !== batchId)
            : [...favorites, batchId];
        setFavorites(newFavorites);
        localStorage.setItem('favorites', JSON.stringify(newFavorites));
    };

    const isFullscreen = ['sections', 'content', 'player', 'notifications', 'requests', 'timer', 'about'].includes(currentView);

    if (loading) return <Loader />;
    if (!hasAccess) return <AccessLock rtdb={rtdb} userId={userId} onAccessGranted={grantAccess} />;

    const CurrentView = () => {
        const { context } = navigationStack[navigationStack.length - 1];
        switch (currentView) {
            case 'home': return <HomeView siteConfig={siteConfig} allCategories={allCategories} favoritesCount={favorites.length} navigateTo={handleNavigate} setRedirectData={setRedirectData}/>;
            case 'batches': return <BatchesView allCategories={allCategories} categoryId={context.categoryId} navigateTo={handleNavigate} openBatchModal={setModalData} favorites={favorites} toggleFavorite={toggleFavorite} />;
            case 'favorites': return <FavoritesView allCategories={allCategories} favorites={favorites} toggleFavorite={toggleFavorite} navigateTo={handleNavigate} openBatchModal={setModalData} />;
            case 'sections': return <SectionsView categoryId={context.categoryId} batchId={context.batchId} allCategories={allCategories} navigateTo={handleNavigate} />;
            case 'content': return <ContentView context={context} allCategories={allCategories} navigateTo={handleNavigate} />;
            case 'player': return <PlayerView context={context} siteConfig={siteConfig} rtdb={rtdb} userId={userId}/>;
            case 'notifications': return <NotificationsView personalNotifs={allPersonalNotifications} announcements={allAnnouncements} rtdb={rtdb} userId={userId}/>;
            case 'requests': return <RequestCoursesView requestedCourses={allRequestedCourses} userId={userId} rtdb={rtdb} />;
            case 'timer': return <TimerView />;
            case 'about': return <AboutMeView />;
            default: return <HomeView siteConfig={siteConfig} allCategories={allCategories} favoritesCount={favorites.length} navigateTo={handleNavigate} setRedirectData={setRedirectData}/>;
        }
    };

    return (
        <div className={`min-h-screen bg-primary-dark transition-all duration-300 ${isFullscreen ? '' : 'pb-24 md:pb-0'}`}>
            {showNamePopup && <NamePopup onSubmit={handleSetUser} />}
            {showWelcomePopup && siteConfig?.welcomePopup && <WelcomePopup config={siteConfig.welcomePopup} onClose={() => setShowWelcomePopup(false)} />}
            {showKeySuccessPopup && <KeySuccessPopup onClose={() => setShowKeySuccessPopup(false)} onNavigateTimer={() => handleNavigate('timer')} />}
            {modalData && <BatchDetailModal batch={modalData.batch} categoryId={modalData.categoryId} onClose={() => setModalData(null)} generateOverview={generateOverview} />}
            {redirectData && <RedirectPopup type={redirectData.type} config={siteConfig} onClose={() => setRedirectData(null)} />}
            
            <SliderMenu siteConfig={siteConfig} onNavigate={handleNavigate} />
            <TopNavbar unreadCount={unreadNotifCount} siteConfig={siteConfig} onNavigate={handleNavigate} />
            
            {homepageNotification && <NotificationBanner notification={homepageNotification} onDismiss={() => setHomepageNotification(null)} onNavigate={handleNavigate}/>}

            <main className={`transition-all duration-300 ${isFullscreen ? '' : 'p-4 container mx-auto'}`}>
                <div className={`${isFullscreen ? 'fixed inset-0 top-0 z-20 bg-primary-dark overflow-y-auto' : ''}`}>
                    { (currentView !== 'home' && !isFullscreen) && (
                        <button onClick={handleNavigateBack} className="mb-4 flex items-center gap-2 text-text-light hover:text-accent-purple transition-colors">
                            <i className="fas fa-arrow-left"></i> Back
                        </button>
                    )}
                    { isFullscreen && (
                         <div className="p-4 container mx-auto">
                            <button onClick={handleNavigateBack} className="mb-4 flex items-center gap-2 text-text-light hover:text-accent-purple transition-colors">
                                <i className="fas fa-arrow-left"></i> Back to previous page
                            </button>
                         </div>
                    )}
                    <CurrentView />
                </div>
            </main>

            <BottomNavbar currentView={currentView} onNavigate={handleNavigate} setRedirectData={setRedirectData} />
        </div>
    );
}
