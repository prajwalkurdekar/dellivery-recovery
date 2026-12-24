import { maskTranslationPhones, translateWithProvider } from './provider.mjs';

const phrases = [
  ['Please share a suitable delivery date and time.', 'Delivery ki date aur time bata dijiye.', 'कृपया डिलीवरी की सुविधाजनक तारीख और समय बताएं।', 'டெலிவரிக்கு வசதியான தேதியையும் நேரத்தையும் சொல்லுங்கள்.'],
  ['I’m reviewing your delivery request.', 'Main aapki delivery request check kar raha hoon.', 'मैं आपके डिलीवरी अनुरोध की जाँच कर रहा हूँ।', 'உங்கள் டெலிவரி கோரிக்கையைச் சரிபார்க்கிறேன்.'],
  ['Please share your corrected address and pincode.', 'Sahi address aur pincode bhej dijiye.', 'कृपया अपना सही पता और पिनकोड भेजें।', 'சரியான முகவரியையும் அஞ்சல் குறியீட்டையும் அனுப்புங்கள்.'],
  ['I need help with my delivery.', 'Mujhe delivery mein madad chahiye.', 'मुझे डिलीवरी में मदद चाहिए।', 'எனக்கு டெலிவரிக்கு உதவி வேண்டும்.'],
  ['Tomorrow morning works for me.', 'Kal subah theek hai.', 'कल सुबह ठीक है।', 'நாளை காலை சரியாக இருக்கும்.'],
  ['I’d like to talk to a person.', 'Mujhe kisi insaan se baat karni hai.', 'मैं किसी इंसान से बात करना चाहता हूँ।', 'மனிதரிடம் பேச வேண்டும்'],
  ['Talk to a person', 'Kisi insaan se baat karein', 'इंसान से बात करें', 'மனிதரிடம் பேச வேண்டும்'],
  ['Thank you for confirming.', 'Confirm karne ke liye dhanyavaad.', 'पुष्टि करने के लिए धन्यवाद।', 'உறுதி செய்ததற்கு நன்றி.']
];

const languages = ['en', 'hinglish', 'hi', 'ta'];
const normalize = text => text.trim().toLowerCase().replace(/[.!।?]+$/u, '');

export async function translate(text, from, to, providers) {
  if (from === to) {
    const masked = maskTranslationPhones(text);
    return { text: masked, source: 'original', redacted: masked !== text };
  }
  const known = phrases.find(row => row.some(value => normalize(value) === normalize(text)));
  if (known) return { text: known[languages.indexOf(to)], source: 'phrase' };
  for (const provider of providers) {
    if (!provider.translate) continue;
    try {
      const result = await translateWithProvider(provider, { text, from, to });
      if (typeof result?.text === 'string' && result.text.trim() && result.text.length <= 3000) {
        return { text: result.text.trim(), source: 'provider', redacted: Boolean(result.redacted) };
      }
    } catch {
      // Preserve the original and let staff retry or write a manual translation.
    }
  }
  return null;
}

export const replyPhrases = [phrases[0][0], phrases[1][0], phrases[2][0], phrases[7][0]];
