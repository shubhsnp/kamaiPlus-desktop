'use client';

import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { GoogleBusinessProfile } from '@/lib/google-profile/types';
import {
  buildSmartReviewReply,
  buildGoogleSearchLookupUrl,
} from '@/lib/google-profile/googleProfileService';
import { MessageSquareHeart, Star, Copy, Check, ExternalLink } from 'lucide-react';

interface ReviewReplyTabProps {
  profile: GoogleBusinessProfile;
  isMarathi: boolean;
}

export const ReviewReplyTab: React.FC<ReviewReplyTabProps> = ({
  profile,
  isMarathi,
}) => {
  const [rating, setRating] = useState<5 | 4 | 3 | 2 | 1>(5);
  const [reviewerName, setReviewerName] = useState('');
  const [replyText, setReplyText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setReplyText(
      buildSmartReviewReply(rating, reviewerName, profile.business_name, isMarathi)
    );
  }, [rating, reviewerName, profile.business_name, isMarathi]);

  const handleCopyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(replyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // clipboard optional
    }
  };

  const handleOpenGoogleReviews = () => {
    const url =
      profile.google_review_url.trim() ||
      profile.google_maps_url.trim() ||
      buildGoogleSearchLookupUrl(profile);
    window.open(url, '_blank', 'noopener');
  };

  return (
    <Card className="p-6 rounded-2xl border-2 border-sky-200/80 bg-white max-w-3xl mx-auto space-y-5">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-700 bg-sky-50 px-3 py-1 rounded-full border border-sky-200">
          <MessageSquareHeart className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'रिव्ह्यूला उत्तर द्या' : 'Smart Review Reply Helper'}</span>
        </span>
        <h3 className="text-lg font-black text-slate-900 mt-2">
          {isMarathi
            ? 'ग्राहकांच्या Google रिव्ह्यूला १ क्लिकमध्ये छान उत्तर तयार करा'
            : 'Write a Polite Reply to Any Google Review in 1 Click'}
        </h3>
        <p className="text-xs text-slate-500">
          {isMarathi
            ? 'ग्राहकांनी दिलेले स्टार निवडा, त्यांचे नाव टाका आणि तयार उत्तर कॉपी करून Google वर पेस्ट करा.'
            : 'Pick the star rating the customer gave, type their name, copy the reply & paste on Google.'}
        </p>
      </div>

      {/* Step 1: Pick Star Rating */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-slate-800 block">
          {isMarathi ? '१. ग्राहकाने किती स्टार दिले?' : '1. How many stars did the customer give?'}
        </label>
        <div className="flex flex-wrap gap-2">
          {([5, 4, 3, 2, 1] as const).map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className={`px-3.5 py-2 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                rating === star
                  ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <span>{star}</span>
              <Star
                className={`w-4 h-4 ${
                  rating === star ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      {/* Step 2: Customer Name */}
      <Input
        label={isMarathi ? '२. ग्राहकाचे नाव (पर्यायी)' : '2. Customer Name (Optional)'}
        value={reviewerName}
        onChange={(e) => setReviewerName(e.target.value)}
        placeholder={isMarathi ? 'उदा. अमित कुलकर्णी' : 'e.g. Amit Kulkarni'}
        className="text-xs sm:text-sm rounded-xl"
      />

      {/* Step 3: Ready Reply */}
      <div>
        <label className="text-xs font-bold text-slate-800 block mb-1">
          {isMarathi ? '३. तयार उत्तर (तुम्ही बदल करू शकता):' : '3. Ready-to-Use Reply (Editable):'}
        </label>
        <textarea
          rows={4}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-sky-50/30 p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-sky-600"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={handleCopyAndOpen}
          className="bg-sky-600 hover:bg-sky-700 text-white font-bold min-h-[42px] px-5 rounded-xl flex items-center gap-2"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>
            {copied
              ? isMarathi ? 'उत्तर कॉपी झाले ✓' : 'Reply Copied ✓'
              : isMarathi ? 'उत्तर कॉपी करा' : 'Copy Reply'}
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={handleOpenGoogleReviews}
          className="font-bold min-h-[42px] px-5 rounded-xl flex items-center gap-2"
        >
          <ExternalLink className="w-4 h-4" />
          <span>{isMarathi ? 'Google रिव्ह्यू उघडा' : 'Open Google Profile'}</span>
        </Button>
      </div>
    </Card>
  );
};
