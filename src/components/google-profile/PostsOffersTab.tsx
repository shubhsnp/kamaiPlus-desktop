'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { openWhatsApp } from '@/lib/whatsapp/openWhatsApp';
import type {
  GoogleBusinessProfile,
  GoogleProfilePost,
  GooglePostType,
} from '@/lib/google-profile/types';
import {
  GOOGLE_POST_TEMPLATES,
  createGooglePost,
  deleteGooglePost,
  buildGoogleSearchLookupUrl,
} from '@/lib/google-profile/googleProfileService';
import {
  Megaphone,
  Copy,
  Check,
  ExternalLink,
  Send,
  Trash2,
  Sparkles,
} from 'lucide-react';

interface PostsOffersTabProps {
  profile: GoogleBusinessProfile;
  posts: GoogleProfilePost[];
  isMarathi: boolean;
  onPostsChange: (posts: GoogleProfilePost[]) => void;
}

export const PostsOffersTab: React.FC<PostsOffersTabProps> = ({
  profile,
  posts,
  isMarathi,
  onPostsChange,
}) => {
  const [postType, setPostType] = useState<GooglePostType>('offer');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [offerCode, setOfferCode] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const applyTemplate = (tplId: string) => {
    const tpl = GOOGLE_POST_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;

    const rawContent = isMarathi ? tpl.contentMr : tpl.content;
    const filled = rawContent
      .replace(/\{NAME\}/g, profile.business_name || 'Our Shop')
      .replace(/\{PHONE\}/g, profile.phone || '')
      .replace(/\{CITY\}/g, profile.city || 'your area')
      .replace(/\{OPEN\}/g, profile.hours.mon.open)
      .replace(/\{CLOSE\}/g, profile.hours.mon.close);

    setPostType(tpl.type);
    setTitle(isMarathi ? tpl.titleMr : tpl.title);
    setContent(filled);
  };

  const handleSaveAndCopy = async () => {
    if (!content.trim()) return;
    setIsSaving(true);
    try {
      const saved = await createGooglePost(profile.business_id, {
        post_type: postType,
        title: title.trim() || (isMarathi ? 'नवीन अपडेट' : 'Business Update'),
        content: content.trim(),
        offer_code: offerCode.trim() || undefined,
      });

      onPostsChange([saved, ...posts]);

      try {
        await navigator.clipboard.writeText(
          offerCode.trim()
            ? `${content.trim()}\nOffer Code: ${offerCode.trim()}`
            : content.trim()
        );
        setCopiedMsg(true);
        setTimeout(() => setCopiedMsg(false), 3000);
      } catch {
        // clipboard optional
      }

      setTitle('');
      setContent('');
      setOfferCode('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleShareWhatsApp = async (text: string) => {
    await openWhatsApp(null, text);
  };

  const handleOpenGoogle = () => {
    const url = profile.google_maps_url.trim() || buildGoogleSearchLookupUrl(profile);
    window.open(url, '_blank', 'noopener');
  };

  const handleDelete = async (postId: string) => {
    await deleteGooglePost(postId);
    onPostsChange(posts.filter((p) => p.id !== postId));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* LEFT: Create New Offer / Update Post */}
      <Card className="p-6 rounded-2xl border-2 border-violet-200/80 bg-white space-y-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-violet-700 bg-violet-50 px-3 py-1 rounded-full border border-violet-200">
            <Megaphone className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'ऑफर व सण पोस्ट' : 'Offers & Updates'}</span>
          </span>
          <h3 className="text-lg font-black text-slate-900 mt-2">
            {isMarathi
              ? 'ग्राहकांना आकर्षित करण्यासाठी नवीन ऑफर लिहा'
              : 'Create a Google Offer or Update in 1 Click'}
          </h3>
          <p className="text-xs text-slate-500">
            {isMarathi
              ? 'तयार टेम्प्लेट निवडा, कॉपी करा आणि तुमच्या Google Profile किंवा WhatsApp वर शेअर करा.'
              : 'Pick a ready-made template below, customize it, and post to Google or WhatsApp.'}
          </p>
        </div>

        {/* Ready-Made 1-Click Templates */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-violet-600" />
            <span>{isMarathi ? 'तयार टेम्प्लेट निवडा:' : 'Tap a Ready Template:'}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {GOOGLE_POST_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.id)}
                className="px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-900 border border-violet-200 text-xs font-bold transition cursor-pointer"
              >
                {isMarathi ? tpl.titleMr : tpl.title}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={isMarathi ? 'पोस्ट शीर्षक' : 'Post Title'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isMarathi ? 'उदा. दिवाळी खास सूट' : 'e.g. Weekend Room Deal'}
              className="text-xs rounded-xl"
            />
            <Input
              label={isMarathi ? 'ऑफर कोड (पर्यायी)' : 'Offer Code (Optional)'}
              value={offerCode}
              onChange={(e) => setOfferCode(e.target.value)}
              placeholder="e.g. SAVE10"
              className="text-xs font-mono rounded-xl"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              {isMarathi ? 'पोस्ट मजकूर *' : 'Post Message *'}
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                isMarathi
                  ? 'तुमची ऑफर किंवा नवीन माहिती येथे लिहा...'
                  : 'Write your offer, discount, or new arrival message here...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={!content.trim() || isSaving}
              onClick={handleSaveAndCopy}
              className="bg-violet-600 hover:bg-violet-700 text-white font-bold min-h-[42px] rounded-xl flex items-center gap-1.5 px-4"
            >
              {copiedMsg ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>
                {copiedMsg
                  ? isMarathi ? 'सेव्ह व कॉपी झाले ✓' : 'Saved & Copied ✓'
                  : isMarathi ? 'सेव्ह व कॉपी करा' : 'Save & Copy Text'}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={!content.trim()}
              onClick={() => handleShareWhatsApp(content)}
              className="font-bold min-h-[42px] rounded-xl flex items-center gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              <Send className="w-4 h-4" />
              <span>{isMarathi ? 'WhatsApp वर पाठवा' : 'Share on WhatsApp'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleOpenGoogle}
              className="font-bold min-h-[42px] rounded-xl flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{isMarathi ? 'Google उघडा' : 'Open Google'}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* RIGHT: Saved Posts History */}
      <Card className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-900">
            {isMarathi ? 'तुमच्या मागील पोस्ट' : 'Your Saved Posts & Offers'}
          </h3>
          <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
            {posts.length}
          </span>
        </div>

        {posts.length === 0 ? (
          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
            {isMarathi
              ? 'अजून कोणतीही पोस्ट तयार केलेली नाही. डावीकडील टेम्प्लेट वापरून पहिली पोस्ट तयार करा!'
              : 'No posts yet. Tap a template on the left to create your first offer post!'}
          </div>
        ) : (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {posts.map((post) => (
              <div
                key={post.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-violet-100 text-violet-800 mr-2">
                      {post.post_type}
                    </span>
                    <span className="text-xs font-black text-slate-900">{post.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(post.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {post.content}
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                  <span className="text-[10px] text-slate-400 font-medium">
                    {new Date(post.created_at).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(post.content)}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {isMarathi ? 'कॉपी' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareWhatsApp(post.content)}
                      className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      WhatsApp
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
