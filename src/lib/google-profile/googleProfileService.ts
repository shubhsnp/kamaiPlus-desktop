import { db } from '@/lib/db';
import type { Business } from '@/types';
import type {
  GoogleBusinessProfile,
  GoogleProfilePost,
  GooglePostType,
  ProfileChecklistItem,
  WeeklyHours,
} from './types';

export const DEFAULT_WEEKLY_HOURS: WeeklyHours = {
  mon: { open: '09:00', close: '21:00', closed: false },
  tue: { open: '09:00', close: '21:00', closed: false },
  wed: { open: '09:00', close: '21:00', closed: false },
  thu: { open: '09:00', close: '21:00', closed: false },
  fri: { open: '09:00', close: '21:00', closed: false },
  sat: { open: '09:00', close: '21:00', closed: false },
  sun: { open: '10:00', close: '20:00', closed: false },
};

export const BUSINESS_HIGHLIGHTS_OPTIONS = [
  { id: 'upi', label: 'UPI / GPay Accepted', labelMr: 'UPI / गुगल पे उपलब्ध' },
  { id: 'parking', label: 'Free Parking', labelMr: 'फ्री पार्किंग' },
  { id: 'wifi', label: 'Free Wi-Fi', labelMr: 'फ्री वाय-फाय' },
  { id: 'ac', label: 'AC Available', labelMr: 'AC सुविधा' },
  { id: 'delivery', label: 'Home Delivery', labelMr: 'होम डिलिव्हरी' },
  { id: 'family', label: 'Family Friendly', labelMr: 'फॅमिली फ्रेंडली' },
  { id: '24x7', label: 'Open 24 Hours', labelMr: '२४ तास सुरू' },
  { id: 'verified', label: 'Clean & Hygienic', labelMr: 'स्वच्छ व सुरक्षित' },
];

export interface PostTemplate {
  id: string;
  type: GooglePostType;
  title: string;
  titleMr: string;
  content: string;
  contentMr: string;
}

export const GOOGLE_POST_TEMPLATES: PostTemplate[] = [
  {
    id: 'festival_offer',
    type: 'festival',
    title: 'Festival Special Offer',
    titleMr: 'सण / उत्सव खास ऑफर',
    content: '🎉 Festival Special Offer at {NAME}! Visit us today for special festive discounts & great service. Call {PHONE} for details.',
    contentMr: '🎉 {NAME} मध्ये खास सण ऑफर! आजच भेट द्या आणि विशेष सवलतीचा लाभ घ्या. अधिक माहितीसाठी कॉल करा: {PHONE}',
  },
  {
    id: 'weekend_deal',
    type: 'offer',
    title: 'Weekend Special Deal',
    titleMr: 'वीकेंड स्पेशल ऑफर',
    content: '✨ Weekend Special! Enjoy our best prices and quality service this Saturday & Sunday at {NAME}. Book or visit now! 📞 {PHONE}',
    contentMr: '✨ वीकेंड स्पेशल! या शनिवार आणि रविवारी {NAME} येथे खास दरांचा आणि उत्कृष्ट सेवेचा आनंद घ्या. 📞 {PHONE}',
  },
  {
    id: 'new_arrival',
    type: 'update',
    title: 'New Stock / Fresh Menu',
    titleMr: 'नवीन स्टॉक / ताजा मेन्यू',
    content: '🆕 Fresh arrivals & new options now available at {NAME}! Come check out what is new today. Open {OPEN} to {CLOSE}.',
    contentMr: '🆕 {NAME} मध्ये नवीन व्हरायटी आणि ताजा माल उपलब्ध झाला आहे! आजच भेट द्या. वेळ: {OPEN} ते {CLOSE}.',
  },
  {
    id: 'trust_quality',
    type: 'update',
    title: 'Fast Service & Best Quality',
    titleMr: 'विश्वासार्ह आणि जलद सेवा',
    content: '⭐ Looking for trusted quality and best rates in {CITY}? Visit {NAME} today! UPI, Cash & Card accepted. Call {PHONE}.',
    contentMr: '⭐ {CITY} मध्ये उत्तम दर्जा आणि योग्य दर हवा आहे का? आजच {NAME} ला भेट द्या! कॉल करा: {PHONE}',
  },
];

export function formatCategoryLabel(businessType?: string): string {
  switch (businessType) {
    case 'hotel':
    case 'lodge':
      return 'Hotel & Lodge';
    case 'restaurant':
      return 'Restaurant & Cafe';
    case 'pharmacy':
      return 'Medical & Pharmacy';
    case 'kirana':
      return 'Grocery & Kirana Store';
    case 'electronics':
      return 'Electronics & Mobile';
    case 'clothing':
      return 'Clothing & Apparel';
    default:
      return 'Local Business & Shop';
  }
}

export async function getOrCreateGoogleProfile(business?: Business | null): Promise<GoogleBusinessProfile> {
  const businessId = business?.id || 'default';
  const existing = await db.google_profiles.where('business_id').equals(businessId).first();
  if (existing) return existing;

  const now = new Date().toISOString();
  const profile: GoogleBusinessProfile = {
    id: `gprof_${businessId}`,
    business_id: businessId,
    business_name: business?.name || 'My Business',
    category: formatCategoryLabel(business?.business_type),
    phone: business?.phone || '',
    whatsapp_phone: business?.phone || '',
    address: business?.address || '',
    city: '',
    pincode: '',
    description: '',
    google_maps_url: '',
    google_review_url: '',
    highlights: ['upi'],
    hours: DEFAULT_WEEKLY_HOURS,
    review_message_template:
      'Hello {CUSTOMER}, thank you for visiting {BUSINESS}! If you liked our service, please take 10 seconds to give us a 5-star review on Google: {LINK}',
    created_at: now,
    updated_at: now,
  };

  await db.google_profiles.put(profile);
  return profile;
}

export async function saveGoogleProfile(profile: GoogleBusinessProfile): Promise<GoogleBusinessProfile> {
  const updated: GoogleBusinessProfile = {
    ...profile,
    updated_at: new Date().toISOString(),
  };
  await db.google_profiles.put(updated);
  return updated;
}

export async function getGooglePosts(businessId: string): Promise<GoogleProfilePost[]> {
  const posts = await db.google_posts.where('business_id').equals(businessId).toArray();
  return posts.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function createGooglePost(
  businessId: string,
  input: Pick<GoogleProfilePost, 'post_type' | 'title' | 'content' | 'offer_code'>
): Promise<GoogleProfilePost> {
  const post: GoogleProfilePost = {
    id: `gpost_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    business_id: businessId,
    post_type: input.post_type,
    title: input.title,
    content: input.content,
    offer_code: input.offer_code,
    created_at: new Date().toISOString(),
  };
  await db.google_posts.put(post);
  return post;
}

export async function deleteGooglePost(postId: string): Promise<void> {
  await db.google_posts.delete(postId);
}

export function calculateProfileChecklist(
  profile: GoogleBusinessProfile,
  postsCount: number
): { score: number; items: ProfileChecklistItem[] } {
  const items: ProfileChecklistItem[] = [
    {
      id: 'basic_info',
      label: 'Business Name, Phone & Address',
      labelMr: 'व्यवसायाचे नाव, फोन आणि पत्ता',
      done: Boolean(profile.business_name.trim() && profile.phone.trim() && profile.address.trim()),
      targetTab: 'info',
    },
    {
      id: 'maps_link',
      label: 'Connect Google Maps Link',
      labelMr: 'गुगल मॅप्स लिंक जोडा',
      done: Boolean(profile.google_maps_url.trim()),
      targetTab: 'info',
    },
    {
      id: 'review_link',
      label: 'Add Google Review Link (for QR)',
      labelMr: 'गुगल रिव्ह्यू लिंक जोडा (QR साठी)',
      done: Boolean(profile.google_review_url.trim()),
      targetTab: 'reviews',
    },
    {
      id: 'description',
      label: 'Write Short Business Description',
      labelMr: 'व्यवसायाबद्दल थोडक्यात माहिती लिहा',
      done: Boolean(profile.description.trim().length >= 15),
      targetTab: 'info',
    },
    {
      id: 'highlights',
      label: 'Select 2+ Customer Highlights',
      labelMr: 'किमान २ सुविधा निवडा (उदा. UPI, Parking)',
      done: profile.highlights.length >= 2,
      targetTab: 'info',
    },
    {
      id: 'first_post',
      label: 'Create First Offer / Update Post',
      labelMr: 'पहिली ऑफर किंवा अपडेट पोस्ट तयार करा',
      done: postsCount > 0,
      targetTab: 'posts',
    },
  ];

  const completed = items.filter((i) => i.done).length;
  const score = Math.round((completed / items.length) * 100);
  return { score, items };
}

export function buildGoogleSearchLookupUrl(profile: GoogleBusinessProfile): string {
  const q = [profile.business_name, profile.city || profile.address].filter(Boolean).join(' ');
  return `https://www.google.com/search?q=${encodeURIComponent(q || 'my business')}`;
}

export function buildReviewInviteText(
  profile: GoogleBusinessProfile,
  customerName: string,
  isMarathi: boolean
): string {
  const targetLink = profile.google_review_url.trim() || profile.google_maps_url.trim() || buildGoogleSearchLookupUrl(profile);
  const name = customerName.trim() || (isMarathi ? 'ग्राहक' : 'Customer');

  if (profile.review_message_template.trim()) {
    return profile.review_message_template
      .replace(/\{CUSTOMER\}/gi, name)
      .replace(/\{BUSINESS\}/gi, profile.business_name)
      .replace(/\{LINK\}/gi, targetLink);
  }

  if (isMarathi) {
    return `नमस्कार ${name}, ${profile.business_name} ला भेट दिल्याबद्दल धन्यवाद! आमची सेवा आवडली असल्यास कृपया १० सेकंद वेळ काढून आम्हाला Google वर ५-स्टार (⭐⭐⭐⭐⭐) रिव्ह्यू द्या: ${targetLink}`;
  }

  return `Hello ${name}, thank you for visiting ${profile.business_name}! If you enjoyed our service, please take 10 seconds to leave us a 5-star review on Google: ${targetLink}`;
}

export function buildSmartReviewReply(
  rating: 5 | 4 | 3 | 2 | 1,
  reviewerName: string,
  businessName: string,
  isMarathi: boolean
): string {
  const guest = reviewerName.trim() || (isMarathi ? 'ग्राहक' : 'Guest');
  if (rating === 5) {
    return isMarathi
      ? `खूप खूप धन्यवाद ${guest}! तुमच्या ५-स्टार रिव्ह्यूमुळे आमचा उत्साह वाढला आहे. ${businessName} ला पुन्हा नक्की भेट द्या!`
      : `Thank you so much, ${guest}! We truly appreciate your 5-star rating and kind words. Looking forward to welcoming you again at ${businessName}!`;
  }
  if (rating === 4) {
    return isMarathi
      ? `धन्यवाद ${guest}! तुमचा अभिप्राय आमच्यासाठी महत्त्वाचा आहे. पुढील वेळी आम्ही तुम्हाला ५-स्टार अनुभव देण्याचा नक्की प्रयत्न करू. — ${businessName}`
      : `Thank you for your 4-star review, ${guest}! We're glad you had a good experience at ${businessName} and will keep working to make your next visit 5-star!`;
  }
  return isMarathi
    ? `नमस्कार ${guest}, तुमच्या अनुभवाबद्दल आम्हाला खेद आहे. आम्ही आमची सेवा नक्की सुधारू. कृपया आम्हाला एक संधी द्या आणि थेट संपर्क साधा. — ${businessName}`
    : `Hello ${guest}, thank you for sharing your honest feedback. We sincerely apologize that your experience at ${businessName} did not meet expectations. Please reach out to us directly so we can make it right.`;
}

export const GOOGLE_BUSINESS_MANAGER_URL = 'https://business.google.com/locations';
export const GOOGLE_BUSINESS_CREATE_URL = 'https://business.google.com/create';
export const GOOGLE_PLACE_ID_FINDER_URL = 'https://developers.google.com/maps/documentation/places/web-service/place-id';

/**
 * Extract a Google Place ID (ChIJ...) from raw text/URL and build the exact 1-tap 5-star review popup URL.
 */
export function buildWriteReviewUrlFromPlaceId(input: string): { placeId?: string; reviewUrl?: string } {
  const clean = (input || '').trim();
  if (!clean) return {};

  // Match Place ID like ChIJ... (usually 20-40 chars alphanumeric + _ -)
  const match = clean.match(/(ChIJ[a-zA-Z0-9_-]{15,})/);
  if (match) {
    const placeId = match[1];
    return {
      placeId,
      reviewUrl: `https://search.google.com/local/writereview?placeid=${placeId}`,
    };
  }
  return {};
}

/**
 * Free Local SEO Optimizer: generates a keyword-rich Google Business description from shop details & highlights.
 */
export function generateLocalSeoDescription(
  profile: GoogleBusinessProfile,
  isMarathi: boolean
): string {
  const name = profile.business_name || 'Our Business';
  const category = profile.category || 'Local Business';
  const city = profile.city || profile.address || '';
  const locPhrase = city ? (isMarathi ? `${city} मध्ये` : `in ${city}`) : '';

  const highlightLabels = BUSINESS_HIGHLIGHTS_OPTIONS
    .filter((opt) => profile.highlights.includes(opt.id))
    .map((opt) => (isMarathi ? opt.labelMr : opt.label));

  const highlightsSentence =
    highlightLabels.length > 0
      ? isMarathi
        ? `आमच्या प्रमुख सुविधा: ${highlightLabels.join(', ')}.`
        : `Key highlights: ${highlightLabels.join(', ')}.`
      : '';

  const phonePart = profile.phone
    ? isMarathi
      ? `अधिक माहिती व बुकिंगसाठी कॉल करा: ${profile.phone}.`
      : `Call ${profile.phone} for inquiries and quick service.`
    : '';

  if (isMarathi) {
    return `${name} हे ${locPhrase} मधील एक विश्वासार्ह ${category} आहे. आम्ही ग्राहकांना उत्कृष्ट दर्जा, स्वच्छता आणि योग्य दरात सेवा देतो. ${highlightsSentence} ${phonePart}`.trim();
  }

  return `${name} is a trusted ${category} ${locPhrase}, known for quality service, clean environment, and fair pricing. ${highlightsSentence} ${phonePart}`.trim();
}

/**
 * Track review invites sent locally so the business owner sees real monthly growth.
 */
export async function incrementReviewInvitesSent(businessId: string): Promise<number> {
  const existing = await db.google_profiles.where('business_id').equals(businessId).first();
  if (!existing) return 0;
  const nextCount = (existing.review_invites_sent || 0) + 1;
  await db.google_profiles.put({
    ...existing,
    review_invites_sent: nextCount,
    updated_at: new Date().toISOString(),
  });
  return nextCount;
}

