'use client';

import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { db } from '@/lib/db';
import { openWhatsApp } from '@/lib/whatsapp/openWhatsApp';
import type { GoogleBusinessProfile } from '@/lib/google-profile/types';
import {
  buildGoogleSearchLookupUrl,
  buildReviewInviteText,
  incrementReviewInvitesSent,
} from '@/lib/google-profile/googleProfileService';
import {
  Star,
  Printer,
  Download,
  Send,
  Search,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Smartphone,
} from 'lucide-react';

interface CustomerContact {
  id: string;
  name: string;
  phone: string;
  source: 'customer' | 'guest';
}

interface ReviewBoosterTabProps {
  profile: GoogleBusinessProfile;
  isMarathi: boolean;
  onGoToSetupLink: () => void;
  onInviteSent?: () => void;
}

export const ReviewBoosterTab: React.FC<ReviewBoosterTabProps> = ({
  profile,
  isMarathi,
  onGoToSetupLink,
  onInviteSent,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [contacts, setContacts] = useState<CustomerContact[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickName, setQuickName] = useState('');
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const effectiveReviewUrl = useMemo(() => {
    return (
      profile.google_review_url.trim() ||
      profile.google_maps_url.trim() ||
      buildGoogleSearchLookupUrl(profile)
    );
  }, [profile]);

  const hasDedicatedReviewLink = Boolean(profile.google_review_url.trim());

  // Generate QR code image
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(effectiveReviewUrl, {
      width: 420,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveReviewUrl]);

  // Load recent customers & stay guests for 1-click WhatsApp invites
  useEffect(() => {
    let active = true;
    async function loadContacts() {
      try {
        const [custs, guests] = await Promise.all([
          db.customers.where('business_id').equals(profile.business_id).toArray().catch(() => []),
          db.stay_guests.where('business_id').equals(profile.business_id).toArray().catch(() => []),
        ]);

        const seenPhones = new Set<string>();
        const merged: CustomerContact[] = [];

        for (const g of guests) {
          const p = (g.phone || '').trim();
          if (p && !seenPhones.has(p)) {
            seenPhones.add(p);
            merged.push({ id: `g_${g.id}`, name: g.name, phone: p, source: 'guest' });
          }
        }
        for (const c of custs) {
          const p = (c.phone || '').trim();
          if (p && !seenPhones.has(p)) {
            seenPhones.add(p);
            merged.push({ id: `c_${c.id}`, name: c.name, phone: p, source: 'customer' });
          }
        }

        if (active) setContacts(merged.slice(0, 50));
      } catch {
        // ignore if tables empty
      }
    }
    loadContacts();
    return () => {
      active = false;
    };
  }, [profile.business_id]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts.slice(0, 12);
    return contacts
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [contacts, searchQuery]);

  const handleSendWhatsAppInvite = async (phone: string, name: string, contactId?: string) => {
    const text = buildReviewInviteText(profile, name, isMarathi);
    const res = await openWhatsApp(phone, text);
    if (res.ok) {
      await incrementReviewInvitesSent(profile.business_id).catch(() => {});
      onInviteSent?.();
      if (contactId) setSentIds((prev) => ({ ...prev, [contactId]: true }));
      setStatusMessage(
        isMarathi
          ? `${name || phone} साठी WhatsApp मेसेज उघडला आहे.`
          : `WhatsApp opened for ${name || phone}.`
      );
      setTimeout(() => setStatusMessage(null), 3500);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${(profile.business_name || 'google-review').replace(/\s+/g, '-').toLowerCase()}-google-qr.png`;
    link.click();
  };

  const handlePrintPoster = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Gentle reminder if Review Link is not yet pasted */}
      {!hasDedicatedReviewLink && (
        <div className="p-4 bg-amber-50 border-2 border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {isMarathi
                  ? 'अजून तुमची Google Review लिंक जोडलेली नाही'
                  : 'Your direct Google Review link is not added yet'}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {isMarathi
                  ? 'सध्या QR कोड तुमच्या दुकानाचा Google शोध उघडेल. थेट ५-स्टार रिव्ह्यू पेजसाठी तुमची Review लिंक जोडा.'
                  : 'Right now the QR opens your Google search result. Paste your direct Review Link in Shop Info for 1-tap 5-star reviews.'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onGoToSetupLink}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 rounded-xl"
          >
            {isMarathi ? 'लिंक जोडा →' : 'Add Review Link →'}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Printable Counter QR Standee */}
        <Card className="p-6 rounded-2xl border-2 border-amber-200/80 bg-white flex flex-col items-center text-center space-y-4">
          <div className="print:hidden space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{isMarathi ? 'काउंटर QR पोस्टर' : 'Counter QR Standee'}</span>
            </span>
            <h3 className="text-lg font-black text-slate-900 pt-1">
              {isMarathi
                ? 'हे पोस्टर प्रिंट करून काउंटरवर ठेवा'
                : 'Print & Place This QR at Your Counter'}
            </h3>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? 'ग्राहक मोबाइलने स्कॅन करून १० सेकंदात तुम्हाला ५-स्टार देतील'
                : 'Customers scan with their phone camera and rate you 5 stars in 10 seconds'}
            </p>
          </div>

          {/* Printable Standee Frame */}
          <div className="w-full max-w-xs p-6 rounded-3xl border-2 border-slate-900 bg-white shadow-sm space-y-3 print:border-4 print:shadow-none print:mx-auto">
            <p className="text-xs font-black uppercase tracking-widest text-slate-500">
              {profile.business_name}
            </p>
            <div className="flex items-center justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className="w-5 h-5 fill-amber-400 text-amber-500" />
              ))}
            </div>
            <p className="text-base font-black text-slate-900 leading-tight">
              {isMarathi ? 'आम्हाला Google वर ५-स्टार द्या!' : 'Love Our Service? Rate Us on Google!'}
            </p>

            {qrDataUrl ? (
              <div className="p-2 bg-white rounded-2xl border border-slate-200 inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Google Review QR Code"
                  className="w-48 h-48 mx-auto"
                />
              </div>
            ) : (
              <div className="w-48 h-48 mx-auto bg-slate-100 rounded-2xl animate-pulse" />
            )}

            <p className="text-[11px] font-bold text-slate-500">
              {isMarathi ? 'कॅमेरा किंवा GPay स्कॅनरने स्कॅन करा' : 'Scan with Phone Camera or Google Lens'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full pt-2 print:hidden">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handlePrintPoster}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 rounded-xl min-h-[42px] px-4"
            >
              <Printer className="w-4 h-4" />
              <span>{isMarathi ? 'पोस्टर प्रिंट करा' : 'Print Standee Poster'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleDownloadQr}
              className="font-bold flex items-center gap-1.5 rounded-xl min-h-[42px] px-4"
            >
              <Download className="w-4 h-4" />
              <span>{isMarathi ? 'QR डाउनलोड करा' : 'Download QR'}</span>
            </Button>

            <a
              href={effectiveReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline px-2 py-1"
            >
              <span>{isMarathi ? 'लिंक तपासा' : 'Test Link'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </Card>

        {/* RIGHT: 1-Click WhatsApp Review Invites */}
        <Card className="p-6 rounded-2xl border-2 border-emerald-200/80 bg-white space-y-4 print:hidden">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'WhatsApp ने रिव्ह्यू मागवा' : 'WhatsApp Review Invites'}</span>
            </span>
            <h3 className="text-lg font-black text-slate-900 mt-2">
              {isMarathi
                ? 'ग्राहकांना १ क्लिकमध्ये रिव्ह्यू लिंक पाठवा'
                : 'Ask Customers for a 5★ Review in 1 Click'}
            </h3>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? 'तुमच्या जुन्या ग्राहकांना किंवा कोणत्याही नंबरवर थेट WhatsApp मेसेज पाठवा.'
                : 'Pick a recent customer or type any phone number to send a polite review link.'}
            </p>
          </div>

          {statusMessage && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Quick Send to Any Phone Number */}
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
            <p className="text-xs font-bold text-emerald-950">
              {isMarathi ? 'कोणत्याही नंबरवर पाठवा:' : 'Quick Send to Any Mobile Number:'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder={isMarathi ? 'ग्राहकाचे नाव (पर्यायी)' : 'Customer Name (Optional)'}
                className="text-xs bg-white rounded-xl"
              />
              <Input
                type="tel"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                placeholder={isMarathi ? 'मोबाईल नंबर (उदा. 98220...)' : 'Mobile No. (e.g. 98220...)'}
                className="text-xs bg-white rounded-xl"
              />
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={quickPhone.replace(/\D/g, '').length < 10}
              onClick={() => handleSendWhatsAppInvite(quickPhone, quickName)}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold min-h-[38px] rounded-xl flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'WhatsApp वर लिंक पाठवा' : 'Send Review Link on WhatsApp'}</span>
            </Button>
          </div>

          {/* Search Existing Customers */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isMarathi ? 'तुमच्या ग्राहकांचे नाव किंवा नंबर शोधा...' : 'Search saved customers by name or phone...'}
                className="pl-9 text-xs rounded-xl"
              />
            </div>

            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                {isMarathi
                  ? 'अजून कोणतेही ग्राहक सापडले नाहीत. वर नंबर टाकून थेट मेसेज पाठवा.'
                  : 'No saved customer numbers found yet. Use the Quick Send box above.'}
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {filteredContacts.map((c) => {
                  const isSent = Boolean(sentIds[c.id]);
                  return (
                    <div
                      key={c.id}
                      className="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{c.name}</p>
                        <p className="text-[11px] font-mono text-slate-500">{c.phone}</p>
                      </div>
                      <Button
                        type="button"
                        variant={isSent ? 'outline' : 'primary'}
                        size="sm"
                        onClick={() => handleSendWhatsAppInvite(c.phone, c.name, c.id)}
                        className={`text-[11px] font-bold shrink-0 rounded-lg ${
                          isSent
                            ? 'text-emerald-700 border-emerald-300 bg-emerald-50'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <Send className="w-3 h-3 mr-1" />
                        <span>{isSent ? (isMarathi ? 'पाठवले ✓' : 'Sent ✓') : (isMarathi ? 'पाठवा' : 'Invite')}</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
