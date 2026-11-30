'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { DayOfWeek, GoogleBusinessProfile } from '@/lib/google-profile/types';
import {
  BUSINESS_HIGHLIGHTS_OPTIONS,
  buildGoogleSearchLookupUrl,
} from '@/lib/google-profile/googleProfileService';
import {
  Store,
  Clock,
  Check,
  HelpCircle,
  ExternalLink,
  Save,
  Sparkles,
} from 'lucide-react';

interface BusinessInfoTabProps {
  profile: GoogleBusinessProfile;
  isMarathi: boolean;
  onSave: (updated: GoogleBusinessProfile) => Promise<void>;
}

const DAY_LABELS: { id: DayOfWeek; en: string; mr: string }[] = [
  { id: 'mon', en: 'Monday', mr: 'सोमवार' },
  { id: 'tue', en: 'Tuesday', mr: 'मंगळवार' },
  { id: 'wed', en: 'Wednesday', mr: 'बुधवार' },
  { id: 'thu', en: 'Thursday', mr: 'गुरुवार' },
  { id: 'fri', en: 'Friday', mr: 'शुक्रवार' },
  { id: 'sat', en: 'Saturday', mr: 'शनिवार' },
  { id: 'sun', en: 'Sunday', mr: 'रविवार' },
];

export const BusinessInfoTab: React.FC<BusinessInfoTabProps> = ({
  profile,
  isMarathi,
  onSave,
}) => {
  const [form, setForm] = useState<GoogleBusinessProfile>(profile);
  const [showLinkGuide, setShowLinkGuide] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const toggleHighlight = (id: string) => {
    const exists = form.highlights.includes(id);
    setForm({
      ...form,
      highlights: exists
        ? form.highlights.filter((h) => h !== id)
        : [...form.highlights, id],
    });
  };

  const applyMondayToWeekdays = () => {
    const mon = form.hours.mon;
    setForm({
      ...form,
      hours: {
        ...form.hours,
        tue: { ...mon },
        wed: { ...mon },
        thu: { ...mon },
        fri: { ...mon },
        sat: { ...mon },
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave(form);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Basic Info & Google Links */}
        <Card className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-violet-600" />
              <h3 className="text-base font-black text-slate-900">
                {isMarathi ? 'दुकानाची / हॉटेलची माहिती' : 'Business Details & Google Links'}
              </h3>
            </div>
            <a
              href={buildGoogleSearchLookupUrl(form)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-sky-700 hover:underline flex items-center gap-1"
            >
              <span>{isMarathi ? 'Google वर शोधा' : 'Find on Google'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={isMarathi ? 'व्यवसायाचे नाव *' : 'Business Name *'}
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              required
              className="text-xs rounded-xl"
            />
            <Input
              label={isMarathi ? 'व्यवसाय प्रकार (Category)' : 'Business Category'}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Hotel, Restaurant, Kirana"
              className="text-xs rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={isMarathi ? 'फोन नंबर' : 'Phone Number'}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g. 9822012345"
              className="text-xs rounded-xl"
            />
            <Input
              label={isMarathi ? 'शहर / गाव' : 'City / Area'}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="e.g. Pune"
              className="text-xs rounded-xl"
            />
          </div>

          <Input
            label={isMarathi ? 'पूर्ण पत्ता' : 'Full Address'}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Shop/Hotel address as shown on Google Maps"
            className="text-xs rounded-xl"
          />

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              {isMarathi ? 'व्यवसायाबद्दल थोडक्यात माहिती' : 'Short Business Description'}
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={
                isMarathi
                  ? 'उदा. आमच्या येथे स्वच्छ खोल्या, उत्तम जेवण आणि २४ तास सेवा उपलब्ध आहे...'
                  : 'e.g. Clean rooms, family-friendly service, best rates and UPI accepted...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>

          {/* Google Maps & Review Links */}
          <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-sky-950">
                {isMarathi ? 'तुमच्या Google लिंक्स (पेस्ट करा)' : 'Your Google Profile Links'}
              </span>
              <button
                type="button"
                onClick={() => setShowLinkGuide(!showLinkGuide)}
                className="text-[11px] font-bold text-sky-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'लिंक कशी मिळवायची?' : 'How to get link?'}</span>
              </button>
            </div>

            {showLinkGuide && (
              <div className="p-3 bg-white rounded-xl border border-sky-200 text-[11px] text-slate-700 space-y-1">
                <p className="font-bold text-slate-900">
                  {isMarathi ? '१० सेकंदात लिंक मिळवा:' : 'Get your link in 10 seconds:'}
                </p>
                <p>1. {isMarathi ? 'Google Maps वर तुमचे दुकान/हॉटेल शोधा.' : 'Search your shop/hotel on Google Maps.'}</p>
                <p>2. {isMarathi ? '"Share" (शेअर) बटनावर क्लिक करा आणि Link कॉपी करा.' : 'Tap "Share" and copy the link.'}</p>
                <p>3. {isMarathi ? 'ती लिंक खालील बॉक्समध्ये पेस्ट करा!' : 'Paste that link into the boxes below!'}</p>
              </div>
            )}

            <Input
              label={isMarathi ? 'Google Maps लिंक' : 'Google Maps Link'}
              value={form.google_maps_url}
              onChange={(e) => setForm({ ...form, google_maps_url: e.target.value })}
              placeholder="https://maps.app.goo.gl/..."
              className="text-xs bg-white rounded-xl"
            />

            <Input
              label={isMarathi ? 'Google Review (५-स्टार) लिंक' : 'Google Review Link (for QR & WhatsApp)'}
              value={form.google_review_url}
              onChange={(e) => setForm({ ...form, google_review_url: e.target.value })}
              placeholder="https://g.page/r/.../review"
              className="text-xs bg-white rounded-xl"
            />
          </div>
        </Card>

        {/* RIGHT: Opening Hours & Customer Highlights */}
        <div className="space-y-6">
          <Card className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900">
                  {isMarathi ? 'उघडण्याची व बंद होण्याची वेळ' : 'Opening & Closing Hours'}
                </h3>
              </div>
              <button
                type="button"
                onClick={applyMondayToWeekdays}
                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 cursor-pointer"
              >
                {isMarathi ? 'सोमवारची वेळ सोम–शनि लावा' : 'Copy Mon to Mon–Sat'}
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {DAY_LABELS.map((d) => {
                const day = form.hours[d.id];
                return (
                  <div
                    key={d.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-slate-800 w-24">
                      {isMarathi ? d.mr : d.en}
                    </span>

                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={day.closed}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            hours: {
                              ...form.hours,
                              [d.id]: { ...day, closed: e.target.checked },
                            },
                          })
                        }
                        className="rounded"
                      />
                      <span>{isMarathi ? 'बंद' : 'Closed'}</span>
                    </label>

                    {!day.closed ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={day.open}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              hours: {
                                ...form.hours,
                                [d.id]: { ...day, open: e.target.value },
                              },
                            })
                          }
                          className="border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono"
                        />
                        <span className="text-slate-400">–</span>
                        <input
                          type="time"
                          value={day.close}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              hours: {
                                ...form.hours,
                                [d.id]: { ...day, close: e.target.value },
                              },
                            })
                          }
                          className="border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono"
                        />
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-rose-500 px-3">
                        {isMarathi ? 'सुट्टी / बंद' : 'Closed'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-6 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-black text-slate-900">
                {isMarathi ? 'तुमच्याकडील खास सुविधा (Highlights)' : 'Customer Highlights'}
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? 'तुमच्या दुकानात किंवा हॉटेलमध्ये उपलब्ध असलेल्या सुविधा निवडा:'
                : 'Tap the facilities your customers get:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {BUSINESS_HIGHLIGHTS_OPTIONS.map((opt) => {
                const selected = form.highlights.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleHighlight(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                      selected
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    <span>{isMarathi ? opt.labelMr : opt.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      {/* Save Action Bar */}
      <div className="flex items-center justify-end gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        {savedBanner && (
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 flex items-center gap-1.5">
            <Check className="w-4 h-4" />
            <span>{isMarathi ? 'माहिती सेव्ह झाली ✓' : 'Profile Saved ✓'}</span>
          </span>
        )}
        <Button
          type="submit"
          variant="primary"
          size="md"
          isLoading={isSaving}
          className="bg-slate-900 hover:bg-slate-800 text-white font-black min-h-[44px] px-6 rounded-xl flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{isMarathi ? 'माहिती सेव्ह करा' : 'Save Business Info'}</span>
        </Button>
      </div>
    </form>
  );
};
