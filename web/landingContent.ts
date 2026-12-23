export const scenarios = [
  { id: 'reschedule', name: 'Missed call' },
  { id: 'address', name: 'Wrong address' },
  { id: 'cash', name: 'No cash' },
  { id: 'refused', name: 'Parcel declined' },
  { id: 'future', name: 'Deliver later' }
] as const;

export const languages = {
  en: {
    name: 'English', label: 'English', lang: 'en',
    request: 'Tomorrow evening, please!', booked: 'Delivery rescheduled', slot: 'Tomorrow evening',
    greeting: 'We missed you today. When should we try again?',
    check: 'Shall I book tomorrow evening for you?', confirm: 'Yes, please',
    done: 'You’re all set. Your next delivery attempt is booked for tomorrow evening.'
  },
  hinglish: {
    name: 'Hinglish', label: 'Hinglish', lang: 'hi-Latn',
    request: 'Kal shaam ko bhej dena!', booked: 'Delivery reschedule ho gayi', slot: 'Kal shaam',
    greeting: 'Aaj delivery nahi ho paayi. Dobara kab aayein?',
    check: 'Kal shaam ka slot book kar doon?', confirm: 'Haan, kar do',
    done: 'Ho gaya! Kal shaam ko dobara delivery ki koshish karenge.'
  },
  hi: {
    name: 'Hindi', label: 'हिन्दी', lang: 'hi',
    request: 'कल शाम को भेज दीजिए।', booked: 'नया समय तय हो गया', slot: 'कल शाम',
    greeting: 'आज डिलीवरी नहीं हो पाई। हम दोबारा कब आएँ?',
    check: 'क्या कल शाम का समय तय कर दूँ?', confirm: 'हाँ, कर दीजिए',
    done: 'समय तय हो गया है। हम कल शाम को फिर से डिलीवरी की कोशिश करेंगे।'
  },
  ta: {
    name: 'Tamil', label: 'தமிழ்', lang: 'ta',
    request: 'நாளை மாலை அனுப்புங்க!', booked: 'நேரம் மாறியது', slot: 'நாளை மாலை',
    greeting: 'இன்று டெலிவரி செய்ய முடியவில்லை. மீண்டும் எப்போது வரலாம்?',
    check: 'நாளை மாலைக்கு முன்பதிவு செய்யலாமா?', confirm: 'ஆம், செய்யுங்கள்',
    done: 'சரி! நாளை மாலை மீண்டும் டெலிவரி செய்ய நேரம் ஒதுக்கியுள்ளோம்.'
  }
} as const;

export type PreviewLanguage = keyof typeof languages;

export function demoPath(language: PreviewLanguage, scenario: typeof scenarios[number]['id'] = 'reschedule') {
  return '/demo?' + new URLSearchParams({ scenario, language });
}
