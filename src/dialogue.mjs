import { languages, opening } from './locales.mjs';
import { availableDates, availablePeriods, dayAt, eligible, periods } from './schedule.mjs';

// Localized turns describe actual conversation state. No model-generated promise,
// unverified tracking event or exact arrival time is shown to a customer.
const lines = {
  dispute: [
    'Sorry about the mix-up. The delivery record says “declined”, but it doesn’t say who declined it. Would you still like the parcel?',
    'Sorry, isse confusion hua. Record mein “declined” likha hai, lekin kisne mana kiya, woh nahi dikh raha. Aapko parcel abhi bhi chahiye?',
    'इस गलतफ़हमी के लिए माफ़ कीजिए। रिकॉर्ड में पार्सल लेने से मना करने की बात दर्ज है, लेकिन किसने मना किया यह नहीं दिखता। क्या आप पार्सल लेना चाहेंगे?',
    'குழப்பத்திற்கு மன்னிக்கவும். பார்சலை வாங்க மறுத்ததாகப் பதிவாகியுள்ளது. யார் மறுத்தது என்ற விவரம் இல்லை. உங்களுக்குப் பார்சல் வேண்டுமா?'
  ],
  denied: [
    'Thanks for clarifying. I’ll help you receive it.',
    'Batane ke liye shukriya. Chaliye parcel dobara bhejne ka time chunte hain.',
    'बताने के लिए धन्यवाद। चलिए दोबारा डिलीवरी का समय चुनते हैं।',
    'தெளிவுபடுத்தியதற்கு நன்றி. பார்சலை மீண்டும் அனுப்ப நேரம் தேர்வு செய்வோம்.'
  ],
  reason: [
    'The last attempt was marked unsuccessful. I can’t see the driver’s location or call history.',
    'Pichhli delivery complete nahi hui thi. Mujhe driver ki location ya call history nahi dikh rahi.',
    'पिछली डिलीवरी पूरी नहीं हुई थी। मुझे ड्राइवर की लोकेशन या कॉल का रिकॉर्ड नहीं दिखता।',
    'முந்தைய டெலிவரி முயற்சி நிறைவேறவில்லை. ஓட்டுநரின் இருப்பிடத்தையோ அழைப்பு விவரத்தையோ என்னால் பார்க்க முடியாது.'
  ],
  seller: ['Seller', 'Seller', 'विक्रेता', 'விற்பனையாளர்'],
  amount: ['Cash on delivery', 'Delivery par dene hain', 'डिलीवरी पर देय राशि', 'டெலிவரியின்போது செலுத்த வேண்டிய தொகை'],
  verify: [
    'If it’s unfamiliar, check your order with the seller before accepting.',
    'Agar order yaad nahi hai toh lene se pehle seller se check kar lijiye.',
    'अगर आपको ऑर्डर याद नहीं है, तो लेने से पहले विक्रेता से जाँच कर लें।',
    'ஆர்டர் நினைவில் இல்லையெனில், வாங்கும் முன் விற்பனையாளரிடம் சரிபாருங்கள்.'
  ],
  missed: [
    'Sorry we missed you. Let’s find a time that works better.',
    'Sorry, delivery miss ho gayi. Aapki suvidha ke hisaab se dobara try karte hain.',
    'डिलीवरी नहीं हो पाई, इसके लिए माफ़ कीजिए। आपकी सुविधा से दोबारा कोशिश करते हैं।',
    'டெலிவரி தவறியதற்கு மன்னிக்கவும். உங்களுக்கு வசதியான நேரத்தைத் தேர்வு செய்வோம்.'
  ],
  wants: [
    'Got it. Let’s try delivery again.',
    'Samajh gaya, aapko parcel chahiye.',
    'समझ गया, आपको पार्सल चाहिए।',
    'சரி, மீண்டும் டெலிவரி செய்யலாம்.'
  ],
  keep: [
    'Understood. I haven’t requested a return.',
    'Theek hai, maine parcel wapas bhejne ki request nahi ki hai.',
    'ठीक है, मैंने पार्सल वापस भेजने का अनुरोध नहीं किया है।',
    'சரி, பார்சலைத் திருப்பி அனுப்ப நான் கோரவில்லை.'
  ],
  unrecognized: [
    'Thanks for letting me know. Could someone at home have ordered it? If nobody recognizes the order, choose “Return to seller” and I’ll ask you to confirm.',
    'Batane ke liye shukriya. Kya ghar mein kisi aur ne order kiya hoga? Agar kisi ne nahi kiya, “Wapas bhejein” chuniye. Pehle aapse confirm karunga.',
    'बताने के लिए धन्यवाद। क्या घर में किसी और ने ऑर्डर किया होगा? अगर किसी ने नहीं किया, तो “वापस भेजें” चुनें। पहले आपसे पुष्टि लूँगा।',
    'சொன்னதற்கு நன்றி. வீட்டில் வேறு யாராவது ஆர்டர் செய்திருக்கலாமா? யாரும் செய்யவில்லை என்றால் “திருப்பி அனுப்புங்கள்” என்பதைத் தேர்வு செய்யுங்கள். முதலில் உங்களிடம் உறுதி கேட்பேன்.'
  ],
  refusalChoice: [
    'Do you want another delivery attempt, or should the parcel go back to the seller?',
    'Aapko dobara delivery chahiye ya parcel seller ko wapas bhejna hai?',
    'आप दोबारा डिलीवरी चाहते हैं या पार्सल विक्रेता को वापस भेजना है?',
    'மீண்டும் டெலிவரி வேண்டுமா, அல்லது பார்சலை விற்பனையாளருக்குத் திருப்பி அனுப்ப வேண்டுமா?'
  ],
  returnInfo: [
    'A return sends the parcel back to the seller. I’ll only request it after you confirm. Would you like to keep the parcel or return it?',
    'Return karne par parcel seller ke paas jayega. Aapke confirm karne par hi request bhejunga. Aapko parcel chahiye ya wapas bhejna hai?',
    'वापसी में पार्सल विक्रेता के पास जाता है। आपकी पुष्टि के बाद ही अनुरोध भेजूँगा। आप पार्सल लेना चाहेंगे या वापस भेजना है?',
    'திருப்பினால் பார்சல் விற்பனையாளரிடம் செல்லும். நீங்கள் உறுதி செய்த பிறகே கோரிக்கை அனுப்புவேன். பார்சல் வேண்டுமா, திருப்பி அனுப்ப வேண்டுமா?'
  ],
  eta: [
    'There’s no new delivery booked yet.',
    'Abhi nayi delivery book nahi hui hai.',
    'अभी नई डिलीवरी तय नहीं हुई है।',
    'இன்னும் புதிய டெலிவரி நேரம் பதிவாகவில்லை.'
  ],
  today: ['Today', 'Aaj', 'आज', 'இன்று'],
  tomorrow: ['Tomorrow', 'Kal', 'कल', 'நாளை'],
  later: ['Day after tomorrow', 'Parso', 'परसों', 'நாளை மறுநாள்'],
  day: ['Which day suits you?', 'Kaunsa din theek rahega?', 'कौन सा दिन ठीक रहेगा?', 'எந்த நாள் வசதியாக இருக்கும்?'],
  dateHint: [
    'Would {day} morning work, or is another day better?',
    '{day} subah theek rahega, ya kisi aur din bhejein?',
    '{day} सुबह ठीक रहेगा या किसी और दिन भेजें?',
    '{day} காலை வசதியா, அல்லது வேறு நாள் வேண்டுமா?'
  ],
  slot: ['Would morning, afternoon or evening work best?', 'Subah, dopahar ya shaam, kya theek rahega?', 'सुबह, दोपहर या शाम में से कौन सा समय ठीक रहेगा?', 'காலை, மதியம், மாலை இவற்றில் எது வசதி?'],
  dateHeld: [
    'Let’s go with {day}.',
    'Theek hai, {day} ke liye.',
    'ठीक है, {day} के लिए।',
    'சரி, {day} என்று குறித்துள்ளேன்.'
  ],
  slotHeld: ['Preferred slot', 'Aapka pasandida slot', 'आपका चुना समय', 'தேர்ந்த நேரம்'],
  invalidDay: [
    'I can book from today through the next three days, excluding Sunday. Please choose one available date.',
    'Aaj se agle 3 din tak booking kar sakte hain. Sunday ko delivery nahi hoti. Ek available date chuniye.',
    'आज से अगले तीन दिनों तक बुकिंग हो सकती है। रविवार को डिलीवरी नहीं होती। उपलब्ध तारीखों में से एक चुनें।',
    'இன்று முதல் அடுத்த மூன்று நாட்களுக்குள் பதிவு செய்யலாம். ஞாயிற்றுக்கிழமை டெலிவரி இல்லை. கிடைக்கும் தேதிகளில் ஒன்றைத் தேர்வு செய்யுங்கள்.'
  ],
  exact: [
    'I can suggest a delivery window, but I can’t guarantee an exact time.',
    'Exact time ki guarantee nahi de sakta. Main delivery ka slot suggest kar sakta hoon.',
    'मैं डिलीवरी के लिए समय का सुझाव दे सकता हूँ। किसी खास घंटे की गारंटी नहीं दे सकता।',
    'ஒரு குறிப்பிட்ட மணிக்கு வருவதாக உறுதி அளிக்க முடியாது. உங்களுக்கு ஏற்ற நேரப் பகுதியைப் பரிந்துரைக்கலாம்.'
  ],
  passed: [
    'That time has passed or the slot has closed. Let’s pick another time.',
    'Woh time nikal gaya hai ya slot band ho gaya hai. Koi aur time chunte hain.',
    'वह समय निकल गया है या स्लॉट बंद हो गया है। कोई और समय चुनते हैं।',
    'அந்த நேரம் கடந்துவிட்டது அல்லது பதிவு முடிந்துவிட்டது. வேறு நேரத்தைத் தேர்வு செய்வோம்.'
  ],
  unavailable: [
    'I won’t book that time. When will you be available instead?',
    'Us time ki booking nahi karunga. Aap kab available honge?',
    'उस समय बुकिंग नहीं करूँगा। आप किस समय उपलब्ध होंगे?',
    'அந்த நேரத்தைப் பதிவு செய்ய மாட்டேன். வேறு எப்போது வசதியாக இருக்கும்?'
  ],
  remaining: [
    'The remaining options today are {slots}. You can also pick another day.',
    'Aaj ke liye bache hue slot hain {slots}. Koi aur din bhi chun sakte hain.',
    'आज के लिए बचे हुए समय हैं {slots}। आप कोई और दिन भी चुन सकते हैं।',
    'இன்று மீதமுள்ள நேரம் {slots}. வேறு நாளையும் தேர்வு செய்யலாம்.'
  ],
  received: [
    'Thanks for confirming you have the parcel. I’ve asked the team to check the delivery record. I haven’t booked another attempt.',
    'Batane ke liye shukriya ki parcel mil gaya. Maine team ko record check karne ke liye kaha hai. Dobara delivery book nahi ki hai.',
    'पार्सल मिल जाने की जानकारी देने के लिए धन्यवाद। मैंने टीम से रिकॉर्ड की जाँच करने को कहा है। दोबारा डिलीवरी बुक नहीं की है।',
    'பார்சல் கிடைத்ததைத் தெரிவித்ததற்கு நன்றி. பதிவைச் சரிபார்க்க குழுவிடம் கேட்டுள்ளேன். மீண்டும் டெலிவரிக்குப் பதிவு செய்யவில்லை.'
  ],
  notBooked: [
    'This is still a suggestion. Nothing has been booked yet.',
    'Abhi sirf slot chuna hai. Booking aapke confirm karne ke baad hogi.',
    'अभी केवल समय चुना गया है। आपकी पुष्टि के बाद बुकिंग होगी।',
    'இது ஒரு பரிந்துரை மட்டுமே. நீங்கள் உறுதி செய்த பிறகே பதிவு செய்யப்படும்.'
  ],
  declined: [
    'No problem. I haven’t submitted that change.',
    'Koi baat nahi, maine woh change submit nahi kiya.',
    'कोई बात नहीं। मैंने वह बदलाव नहीं भेजा है।',
    'சரி, அந்த மாற்றத்தை நான் சமர்ப்பிக்கவில்லை.'
  ],
  clarify: [
    'I may have missed what you meant. I can help with a delivery time, an address, payment or a return. Which one do you need?',
    'Shayad maine baat theek se nahi samjhi. Delivery time, address, payment ya return mein se kis cheez mein madad chahiye?',
    'शायद मैं आपकी बात ठीक से नहीं समझा। डिलीवरी का समय, पता, भुगतान या वापसी में से किसमें मदद चाहिए?',
    'நீங்கள் சொன்னது சரியாகப் புரியவில்லை. டெலிவரி நேரம், முகவரி, பணம் செலுத்துவது அல்லது பார்சலைத் திருப்புவது, எதில் உதவி வேண்டும்?'
  ],
  contact: [
    'For that request I’ve asked the delivery team to review this chat. No one has joined yet. You can add details here or return to the assistant.',
    'Maine delivery team se is chat ko dekhne ke liye kaha hai. Abhi koi juda nahi hai. Aap yahin details likh sakte hain ya assistant par wapas aa sakte hain.',
    'मैंने डिलीवरी टीम से यह चैट देखने को कहा है। अभी कोई कर्मचारी नहीं जुड़ा है। आप यहीं और जानकारी लिख सकते हैं या सहायक के पास वापस जा सकते हैं।',
    'இந்த உரையாடலைப் பார்க்க டெலிவரி குழுவிடம் கேட்டுள்ளேன். இன்னும் யாரும் இணையவில்லை. இங்கே விவரங்களைச் சேர்க்கலாம் அல்லது உதவியாளரிடம் திரும்பலாம்.'
  ],
  uncertain: [
    'I’m still unsure, so I’ve flagged this for the team. You can keep chatting here. Try “tomorrow evening”, “change my address” or “pay online”.',
    'Mujhe abhi bhi poori baat samajh nahi aayi, isliye team ko bataya hai. Aap yahin “kal shaam”, “address badalna hai” ya “online pay” likh sakte hain.',
    'बात अभी साफ़ नहीं है, इसलिए मैंने टीम को बताया है। आप यहीं “कल शाम”, “पता बदलना है” या “ऑनलाइन भुगतान” लिख सकते हैं।',
    'இன்னும் தெளிவாகப் புரியாததால் குழுவிடம் தெரிவித்துள்ளேன். இங்கேயே “நாளை மாலை”, “முகவரி மாற்றம்” அல்லது “ஆன்லைனில் செலுத்தலாம்” என எழுதலாம்.'
  ],
  review: [
    'I’ve flagged this for the delivery team to check. There’s no new change confirmed. You can add details here for the team.',
    'Iski jaanch ke liye maine delivery team ko bataya hai. Abhi koi naya change confirm nahi hua. Aap yahin aur details bhej sakte hain.',
    'मैंने डिलीवरी टीम को इसकी जाँच के लिए बताया है। अभी कोई नया बदलाव तय नहीं हुआ है। आप यहीं और जानकारी भेज सकते हैं।',
    'இதைச் சரிபார்க்க டெலிவரி குழுவிடம் தெரிவித்துள்ளேன். புதிய மாற்றம் எதுவும் உறுதியாகவில்லை. மேலும் விவரங்களை இங்கே சேர்க்கலாம்.'
  ],
  waiting: [
    'Your message is in the team’s queue. No one has joined yet.',
    'Aapka message team ki queue mein hai. Abhi koi agent nahi juda hai.',
    'आपका संदेश टीम के पास है। अभी कोई कर्मचारी नहीं जुड़ा है।',
    'உங்கள் செய்தி குழுவின் வரிசையில் உள்ளது. இன்னும் யாரும் இணையவில்லை.'
  ],
  resumed: ['I’m back. How can I help?', 'Main wapas aa gaya. Kaise madad karun?', 'मैं वापस आ गया हूँ। कैसे मदद करूँ?', 'மீண்டும் வந்துவிட்டேன். எப்படி உதவலாம்?'],
  welcome: ['You’re welcome!', 'Khushi hui madad karke!', 'आपका स्वागत है!', 'மகிழ்ச்சி!'],
  hi: ['Hello! I can help with this delivery.', 'Namaste! Main is delivery mein madad kar sakta hoon.', 'नमस्ते! मैं इस डिलीवरी में मदद कर सकता हूँ।', 'வணக்கம்! இந்த டெலிவரிக்கு உதவுகிறேன்.'],
  cash: [
    'We can keep cash on delivery and arrange another attempt.',
    'Cash on delivery rehne dete hain. Dobara delivery ka time chun lete hain.',
    'नकद भुगतान का विकल्प रहने देते हैं। दोबारा डिलीवरी का समय चुन लेते हैं।',
    'பார்சல் வரும்போது பணமாகக் கொடுக்கலாம். மீண்டும் டெலிவரி செய்ய நேரம் தேர்வு செய்வோம்.'
  ],
  pay: [
    'You can keep cash on delivery or request a prepaid link from the delivery system. Switching payment mode doesn’t mean you’ve paid. Never share a PIN or OTP here.',
    'Aap delivery par cash de sakte hain ya prepaid link ki request kar sakte hain. Mode badalne se payment nahi hoti. Yahan PIN ya OTP share na karein.',
    'आप डिलीवरी पर नकद दे सकते हैं या प्रीपेड लिंक माँग सकते हैं। तरीका बदलने से भुगतान नहीं होता। यहाँ पिन या ओटीपी साझा न करें।',
    'டெலிவரியின்போது பணமாகக் கொடுக்கலாம் அல்லது முன்பணம் செலுத்தும் இணைப்பைக் கோரலாம். முறையை மாற்றினால் மட்டும் பணம் செலுத்தியதாகாது. இங்கே PIN அல்லது OTP பகிர வேண்டாம்.'
  ],
  secrets: [
    'For your safety, don’t share an OTP, card details or a payment PIN here. I won’t use those details. What do you need help with?',
    'Yahan OTP, card details ya payment PIN share na karein. Main unka istemal nahi karunga. Aapko kis cheez mein madad chahiye?',
    'यहाँ ओटीपी, कार्ड की जानकारी या भुगतान पिन साझा न करें। मैं इनका उपयोग नहीं करूँगा। आपको किसमें मदद चाहिए?',
    'இங்கே OTP, அட்டை விவரம் அல்லது பணப் பரிவர்த்தனை PIN பகிர வேண்டாம். அவற்றை நான் பயன்படுத்த மாட்டேன். என்ன உதவி வேண்டும்?'
  ],
  street: ['Please share the house or flat number and street.', 'Ghar ya flat number aur gali ka naam bhejiye.', 'मकान या फ़्लैट नंबर और गली का नाम भेजें।', 'வீட்டு எண் மற்றும் தெருப் பெயரை அனுப்புங்கள்.'],
  landmark: ['What landmark is nearby? For example, “near the library”.', 'Paas mein kya landmark hai? Jaise “library ke paas”.', 'पास में कौन सी पहचान है? जैसे “लाइब्रेरी के पास”।', 'அருகில் என்ன அடையாளம் உள்ளது? எடுத்துக்காட்டாக, “நூலகம் அருகில்”.'],
  pin: ['What’s the six-digit pincode for this address?', 'Is address ka 6-digit pincode kya hai?', 'इस पते का छह अंकों का पिनकोड क्या है?', 'இந்த முகவரியின் ஆறு இலக்க அஞ்சல் குறியீடு என்ன?'],
  retryPin: [
    'I couldn’t check service at this pincode just now. I’ve kept your address. Send the pincode again to retry.',
    'Abhi pincode check nahi ho paya. Address yaad hai. Dobara check karne ke liye pincode phir bhejiye.',
    'अभी इस पिनकोड की जाँच नहीं हो पाई। पता मेरे पास है। फिर से जाँच के लिए पिनकोड दोबारा भेजें।',
    'இப்போது இந்த அஞ்சல் குறியீட்டைச் சரிபார்க்க முடியவில்லை. முகவரி உள்ளது. மீண்டும் முயற்சிக்க அஞ்சல் குறியீட்டைத் திரும்ப அனுப்புங்கள்.'
  ],
  city: [
    'This pincode points to a different city. A specialist needs to check it first.',
    'Yeh pincode doosre shehar ka hai. Pehle team se check karwana hoga.',
    'यह पिनकोड दूसरे शहर का है। पहले टीम को इसकी जाँच करनी होगी।',
    'இந்த அஞ்சல் குறியீடு வேறு நகரத்தைக் காட்டுகிறது. முதலில் குழு சரிபார்க்க வேண்டும்.'
  ],
  order: [
    'I can help with the delivery, but I can’t verify the item or price here. Check the seller’s order page before accepting it.',
    'Main delivery mein madad kar sakta hoon. Item ya price yahan verify nahi kar sakta. Accept karne se pehle seller ke order page par check kar lijiye.',
    'मैं डिलीवरी में मदद कर सकता हूँ। यहाँ सामान या कीमत की पुष्टि नहीं कर सकता। पार्सल लेने से पहले विक्रेता के ऑर्डर पेज पर जाँच लें।',
    'டெலிவரிக்கு உதவ முடியும். இங்கே பொருளையோ விலையையோ உறுதி செய்ய முடியாது. வாங்கும் முன் விற்பனையாளரின் ஆர்டர் பக்கத்தில் சரிபாருங்கள்.'
  ],
  changed: [
    'I’ve noted your new request. The previous update is still on record. The team needs to check it before another change.',
    'Maine aapki nayi request note kar li hai. Pehle wala update abhi bhi record mein hai. Naya change karne se pehle team check karegi.',
    'मैंने आपका नया अनुरोध दर्ज कर लिया है। पिछला बदलाव अभी भी लागू है। दोबारा बदलाव से पहले टीम को जाँच करनी होगी।',
    'உங்கள் புதிய கோரிக்கையைக் குறித்துள்ளேன். முந்தைய பதிவு இன்னும் உள்ளது. அடுத்த மாற்றத்திற்கு முன் குழு சரிபார்க்க வேண்டும்.'
  ],
  partial: [
    'The remaining changes didn’t go through. I’ve asked the team to check them.',
    'Baaki changes nahi ho paaye. Maine team ko unhe check karne ke liye kaha hai.',
    'बाकी बदलाव नहीं हो पाए। मैंने टीम से उनकी जाँच करने को कहा है।',
    'மீதமுள்ள மாற்றங்கள் நிறைவேறவில்லை. அவற்றைச் சரிபார்க்க குழுவிடம் கேட்டுள்ளேன்.'
  ],
  pendingLink: [
    'Payment is still pending. Only use the delivery system’s payment link. I can’t confirm receipt of payment here.',
    'Payment abhi pending hai. Sirf delivery system ka payment link use karein. Yahan payment milne ki pushti nahi kar sakta.',
    'भुगतान अभी बाकी है। केवल डिलीवरी सिस्टम के भुगतान लिंक का उपयोग करें। यहाँ भुगतान मिलने की पुष्टि नहीं कर सकता।',
    'பணம் செலுத்துவது இன்னும் நிலுவையில் உள்ளது. டெலிவரி அமைப்பின் இணைப்பை மட்டும் பயன்படுத்துங்கள். பணம் கிடைத்ததை இங்கே உறுதி செய்ய முடியாது.'
  ],

  receive: ['I want the parcel', 'Mujhe parcel chahiye', 'मुझे पार्सल चाहिए', 'பார்சல் வேண்டும்'],
  sendBack: ['Return to seller', 'Wapas bhejein', 'वापस भेजें', 'திருப்பி அனுப்புங்கள்'],
  cashOption: ['Pay in cash', 'Cash dunga', 'नकद दूँगा', 'நேரில் பணம்'],
  prepaid: ['I’d like to switch to prepaid', 'Prepaid karna hai', 'प्रीपेड करना है', 'முன்பணம் செலுத்தும் முறைக்கு மாற வேண்டும்'],
  edit: ['Change it', 'Nahi', 'बदलें', 'மாற்றவும்'],
  slotStatus: [
    'I can see the booked window, but no exact arrival time.',
    'Abhi sirf slot confirm hai. Exact time nahi dikh raha.',
    'अभी सिर्फ़ समय का स्लॉट तय है। आने का सटीक समय नहीं दिख रहा।',
    'டெலிவரி நேரப் பகுதி மட்டுமே உறுதியாகியுள்ளது. சரியான வருகை நேரம் தெரியவில்லை.'
  ],
  back: ['Back to assistant', 'Assistant par wapas', 'सहायक के पास वापस', 'உதவியாளரிடம் திரும்பு'],
  sample: ['Use sample address', 'Sample address', 'उदाहरण पता', 'மாதிரி முகவரி'],
  sampleText: [
    'Flat 302, Shanti Apartments, near SBI ATM, pincode 560038',
    'Flat 302, Shanti Apartments, SBI ATM ke paas, pincode 560038',
    'सही पता: Flat 302, Shanti Apartments, SBI ATM के पास, पिनकोड 560038',
    'முகவரி: Flat 302, Shanti Apartments, SBI ATM அருகில், அஞ்சல் குறியீடு 560038'
  ],
  addressOption: ['Change address', 'Address badalna hai', 'पता बदलें', 'முகவரி மாற்றம்']
};
const index = { en: 0, hinglish: 1, hi: 2, ta: 3 };
export const say = (language, key) => lines[key][index[language]];
export const join = (...chunks) => chunks.filter(Boolean).join(' ');

const dayLabels = { en: 'en-IN', hinglish: 'en-IN', hi: 'hi-IN', ta: 'ta-IN' };
const shortDates = Object.fromEntries(Object.entries(dayLabels).map(([lang, locale]) =>
  [lang, new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })]));
export function dayLabel(lang, date, now) {
  const offset = [0, 1, 2].find(i => dayAt(now, i) === date);
  const short = shortDates[lang].format(new Date(date)).replace(/\.$/u, '');
  return offset === undefined ? short : say(lang, ['today', 'tomorrow', 'later'][offset]) + ' (' + short + ')';
}

export function nextQuestion(c, now) {
  const lang = c.language;
  const t = key => say(lang, key);
  if (c.step === 'schedule' || c.step === 'date' || c.step === 'slot') {
    const { slot, date } = c.schedule || {};
    if (eligible(date, now)) {
      const available = availablePeriods(date, now);
      if (available.length < periods.length) return t('remaining').replace('{slots}', available.map(p => languages[lang][p]).join(' · '));
      return join(t('dateHeld').replace('{day}', dayLabel(lang, date, now)), t('slot'));
    }
    if (eligible(c.suggestedDay, now)) return t('dateHint').replace('{day}', dayLabel(lang, c.suggestedDay, now));
    const choices = availableDates(now, slot).map(item => dayLabel(lang, item, now)).join(' · ');
    return join(slot && t('slotHeld') + ' · ' + languages[lang][slot] + '.', t('day'), '\n' + choices);
  }
  if (c.step === 'wants') return t('refusalChoice');
  if (c.step === 'unrecognized') return t('unrecognized');
  if (c.step === 'address') return c.addressField ? t(c.addressField) : languages[lang].address;
  if (c.step === 'payment') return languages[lang].cash;
  return opening(c.reason, lang);
}

export function canResume(c) {
  return !c.owner && !c.operation && c.status === 'escalated'
    && ['requested', 'unclear', 'silent', 'legacy'].includes(escalationKind(c));
}

// Existing sessions from the first release have no escalation reason. Avoid
// reopening a protected review or a completed booking on a casual reply.
export function escalationKind(c) {
  if (c.escalation) return c.escalation;
  if (c.resolvedAt || c.events.some(e => ['tms_verified','tms_rejected','post_resolution_request'].includes(e.type))
    || c.addressDraft) return 'review';
  return c.events.some(e => e.type === 'escalated') ? 'requested' : 'legacy';
}

export function suggestions(c, now) {
  const lang = c.language;
  const t = key => say(lang, key);
  const button = (key, text = t(key)) => ({ label: t(key), text });
  if (canResume(c)) return [button('back')];
  if (c.owner || c.operation || c.status !== 'open') return [];
  if (c.proposal) return [button('edit')];
  const dates = availableDates(now, c.schedule?.slot);
  const choices = dates.map(date => ({ label: dayLabel(lang, date, now), text: date }));
  if (c.step === 'schedule' && eligible(c.suggestedDay, now)) {
    const morning = languages[lang].morning;
    return [{ label: dayLabel(lang, c.suggestedDay, now) + ' ' + morning, text: c.suggestedDay + ' ' + morning }, ...choices];
  }
  if (c.step === 'slot' && eligible(c.schedule?.date, now)) {
    const slots = availablePeriods(c.schedule.date, now);
    const options = slots.map(slot => ({ label: languages[lang][slot], text: languages[lang][slot] }));
    return slots.length < periods.length ? [...options, ...choices.filter(item => item.text !== c.schedule.date)] : options;
  }
  if (['date', 'slot', 'schedule'].includes(c.step)) return choices;
  if (c.step === 'clarify') return [button('receive'), button('addressOption'), button('prepaid'), button('sendBack')];
  if (c.step === 'wants' || c.step === 'unrecognized' || (!c.step && c.reason === 'CUSTOMER_REFUSED')) {
    return [button('receive'), button('sendBack')];
  }
  if (c.step === 'address' || (!c.step && c.reason === 'ADDRESS_ISSUE')) {
    if (c.audience === 'sandbox-demo' && c.samplePin) {
      return [button('sample', t('sampleText').replace('560038', c.samplePin))];
    }
    return c.audience === 'practice' ? [button('sample', t('sampleText'))] : [];
  }
  if (c.step === 'payment' || (!c.step && c.reason === 'COD_NOT_READY')) return [button('prepaid'), button('cashOption')];
  const offset = eligible(dayAt(now, 1), now) ? 1 : 2;
  const text = t(offset === 1 ? 'tomorrow' : 'later') + ' ' + languages[lang].morning;
  return [{ label: text, text }, ...choices.filter(choice => choice.text !== dayAt(now, offset)).slice(0, 1)];
}
