'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from '@/lib/i18n';
import { useBusiness } from '@/components/layout/BusinessProvider';
import { Button } from '@/components/ui/Button';
import type {
  GoogleBusinessProfile,
  GoogleProfilePost,
} from '@/lib/google-profile/types';
import {
  getOrCreateGoogleProfile,
  saveGoogleProfile,
  getGooglePosts,
  calculateProfileChecklist,
  buildGoogleSearchLookupUrl,
} from '@/lib/google-profile/googleProfileService';
import { ReviewBoosterTab } from './ReviewBoosterTab';
import { PostsOffersTab } from './PostsOffersTab';
import { ReviewReplyTab } from './ReviewReplyTab';
import { BusinessInfoTab } from './BusinessInfoTab';
import {
  MapPin,
  Star,
  Megaphone,
  MessageSquareHeart,
  Store,
  ExternalLink,
  CheckCircle2,
  Circle,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';

type GoogleTab = 'reviews' | 'posts' | 'replies' | 'info';

export const GoogleProfileModule: React.FC = () => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';
  const business = useBusiness();

  const [profile, setProfile] = useState<GoogleBusinessProfile | null>(null);
  const [posts, setPosts] = useState<GoogleProfilePost[]>([]);
  const [activeTab, setActiveTab] = useState<GoogleTab>('reviews');
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const prof = await getOrCreateGoogleProfile(business);
      const fetchedPosts = await getGooglePosts(prof.business_id);
      setProfile(prof);
      setPosts(fetchedPosts);
    } catch (err) {
      console.error('Failed to load Google Profile data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [business]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checklist = useMemo(() => {
    if (!profile) return { score: 0, items: [] };
    return calculateProfileChecklist(profile, posts.length);
  }, [profile, posts.length]);

  const handleSaveProfile = async (updated: GoogleBusinessProfile) => {
    const saved = await saveGoogleProfile(updated);
    setProfile(saved);
  };

  if (isLoading || !profile) {
    return (
      <div className="max-w-5xl mx-auto p-12 text-center text-sm font-semibold text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
        <span>{isMarathi ? 'गुगल प्रोफाईल लोड होत आहे...' : 'Loading Google Profile Growth Hub...'}</span>
      </div>
    );
  }

  const TABS: {
    id: GoogleTab;
    title: string;
    titleMr: string;
    subtitle: string;
    subtitleMr: string;
    icon: React.ElementType;
    pastel: string;
    activePastel: string;
  }[] = [
    {
      id: 'reviews',
      title: 'Get 5★ Reviews',
      titleMr: '५-स्टार रिव्ह्यू वाढवा',
      subtitle: 'Counter QR & WhatsApp Invites',
      subtitleMr: 'काउंटर QR व WhatsApp लिंक',
      icon: Star,
      pastel: 'bg-amber-50/70 border-amber-200 text-amber-950 hover:bg-amber-100/70',
      activePastel: 'bg-amber-500 border-amber-600 text-white shadow-sm',
    },
    {
      id: 'posts',
      title: 'Post Offers',
      titleMr: 'ऑफर पोस्ट करा',
      subtitle: 'Festival & Discount Updates',
      subtitleMr: 'सण व डिस्काउंट अपडेट्स',
      icon: Megaphone,
      pastel: 'bg-violet-50/70 border-violet-200 text-violet-950 hover:bg-violet-100/70',
      activePastel: 'bg-violet-600 border-violet-700 text-white shadow-sm',
    },
    {
      id: 'replies',
      title: 'Reply to Reviews',
      titleMr: 'रिव्ह्यूला उत्तर द्या',
      subtitle: '1-Click Polite Reply Helper',
      subtitleMr: '१ क्लिकमध्ये छान उत्तर',
      icon: MessageSquareHeart,
      pastel: 'bg-sky-50/70 border-sky-200 text-sky-950 hover:bg-sky-100/70',
      activePastel: 'bg-sky-600 border-sky-700 text-white shadow-sm',
    },
    {
      id: 'info',
      title: 'Shop Info & Hours',
      titleMr: 'माहिती व वेळ',
      subtitle: 'Links, Address & Timings',
      subtitleMr: 'गुगल लिंक, पत्ता व वेळ',
      icon: Store,
      pastel: 'bg-emerald-50/70 border-emerald-200 text-emerald-950 hover:bg-emerald-100/70',
      activePastel: 'bg-emerald-600 border-emerald-700 text-white shadow-sm',
    },
  ];

  const openLiveGoogleUrl =
    profile.google_maps_url.trim() || buildGoogleSearchLookupUrl(profile);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* 1. Clean Header */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <MapPin className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {isMarathi ? 'गुगल प्रोफाईल (Google Growth)' : 'Google Business Profile'}
              </h1>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                {profile.business_name}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1">
              {isMarathi
                ? 'Google Maps वर तुमचा व्यवसाय वर आणा — अधिक ५-स्टार रिव्ह्यू आणि ग्राहक मिळवा'
                : 'Grow your business on Google Maps — get more 5-star reviews & walk-in customers easily'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => window.open(openLiveGoogleUrl, '_blank', 'noopener')}
          className="font-bold flex items-center gap-1.5 min-h-[40px] rounded-xl shrink-0"
        >
          <ExternalLink className="w-4 h-4 text-sky-600" />
          <span>{isMarathi ? 'Google वर पहा' : 'View on Google'}</span>
        </Button>
      </div>

      {/* 2. Simple Profile Strength Checklist (Self-Guided, Zero Training) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span className="text-xs sm:text-sm font-black text-slate-900">
              {isMarathi
                ? `तुमची गुगल तयारी: ${checklist.score}% पूर्ण`
                : `Your Google Growth Score: ${checklist.score}% Ready`}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              ⭐ {isMarathi ? 'पाठवलेले रिव्ह्यू आमंत्रणे:' : 'Review Invites Sent:'}{' '}
              {profile.review_invites_sent || 0} / {profile.monthly_review_goal || 30}
            </span>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {checklist.score === 100
              ? isMarathi ? '🎉 छान! तुमचे प्रोफाईल पूर्ण तयार आहे.' : '🎉 Great! Your profile is 100% ready.'
              : isMarathi ? 'अपूर्ण स्टेपवर क्लिक करून १ मिनिटात पूर्ण करा:' : 'Tap any incomplete step below to finish in 1 minute:'}
          </span>
        </div>

        {/* Simple Progress Bar */}
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
            style={{ width: `${checklist.score}%` }}
          />
        </div>

        {/* Clickable Steps */}
        <div className="flex flex-wrap gap-2 pt-1">
          {checklist.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.targetTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                item.done
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
              }`}
            >
              {item.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span>{isMarathi ? item.labelMr : item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. 4 Large Pastel Navigation Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[104px] ${
                isActive ? tab.activePastel : tab.pastel
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'opacity-80'}`} />
              </div>
              <div className="mt-2">
                <p className="text-sm sm:text-base font-black leading-tight">
                  {isMarathi ? tab.titleMr : tab.title}
                </p>
                <p className={`text-[11px] font-semibold mt-0.5 ${isActive ? 'text-white/85' : 'opacity-70'}`}>
                  {isMarathi ? tab.subtitleMr : tab.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 4. Active Tab Content */}
      <div>
        {activeTab === 'reviews' && (
          <ReviewBoosterTab
            profile={profile}
            isMarathi={isMarathi}
            onGoToSetupLink={() => setActiveTab('info')}
            onInviteSent={loadData}
          />
        )}

        {activeTab === 'posts' && (
          <PostsOffersTab
            profile={profile}
            posts={posts}
            isMarathi={isMarathi}
            onPostsChange={setPosts}
          />
        )}

        {activeTab === 'replies' && (
          <ReviewReplyTab profile={profile} isMarathi={isMarathi} />
        )}

        {activeTab === 'info' && (
          <BusinessInfoTab
            profile={profile}
            isMarathi={isMarathi}
            onSave={handleSaveProfile}
          />
        )}
      </div>
    </div>
  );
};
