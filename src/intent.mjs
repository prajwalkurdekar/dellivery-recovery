// Keep authorization separate from understanding. Only explicit, complete
// confirmations can approve the current proposal, never a classifier prediction.
export function normalize(raw) {
  return raw.trim().normalize('NFKC').replace(/[‘’]/gu, "'").replace(/[\u200B-\u200D\uFEFF]/gu, '')
    .replace(/[०-९]/gu, digit => String(digit.codePointAt(0) - 0x0966))
    .replace(/[௦-௯]/gu, digit => String(digit.codePointAt(0) - 0x0be6))
    .replace(/[ \t]+/gu, ' ');
}

export function simplify(text) {
  return text.toLowerCase()
    .replace(/([a-z])\1{2,}/gu, '$1$1')
    .replace(/\b(?:nhi+|nai|nahi+n?|nihi|nahee|nhin|naii)\b/gu, 'nahi')
    .replace(/\b(?:muje|mje|mjhe|mujhko|mujko|mujhe+)\b/gu, 'mujhe')
    .replace(/\b(?:chah?i+y?e+|chahiy[eai]+|cha?hiye|chahiye|chaiye|chahie|chahye|chye|chahiyeh|chaiyye|chahiae)\b/gu, 'chahiye')
    .replace(/\b(?:wa+pa+s+|vapas|vaapas|wapish|wapis|vaapis|wapas)\b/gu, 'wapas')
    .replace(/\b(?:pl[sz]+|plz|plss|pleasee)\b/gu, 'please')
    .replace(/\b(?:cant|dont|didnt|wont|isnt|wasnt|doesnt|havent|couldnt)\b/gu, word => word.slice(0, -1) + "'t")
    .replace(/\b(?:dint|din't)\b/gu, "didn't")
    .replace(/\b(?:delivary|delivry|dilevery|delevry|delvery)\b/gu, 'delivery')
    .replace(/\b(?:cancell|cancle|cncl)\b/gu, 'cancel')
    .replace(/\b(?:bhj|bhejo|bhejdo|bhejein|bhejen|bhejiye|bhejiyo|bej|bejo)\b/gu, 'bhej')
    .replace(/\b(?:hain+|haii+)\b/gu, 'hai')
    .replace(/\b(?:maine|mene|mainne|meine|mai ne)\b/gu, 'maine')
    .replace(/\b(?:accha|achha|achaa)\b/gu, 'acha')
    .replace(/\b(?:wen|whn)\b/gu, 'when')
    .replace(/नही(?!ं|ँ)/gu, 'नहीं')
    .replace(/ஆர்டரை/gu, 'ஆர்டர்')
    .replace(/\s+/gu, ' ').trim();
}

export const confirm = /^(?:(?:yes+|yep|yeah|yup|correct|confirm(?:ed)?|ok+(?:ay)?|sure|go ahead|do it|please (?:do|proceed|confirm|go ahead)|book it|that works|sounds good|all good|that's (?:right|correct)|perfect|haa+n?|han|ha|ji|sahi|theek|thik|tik|bilkul|kar do|kardo|kar dijiye|pakka|हाँ|हां|जी|बिल्कुल|बिलकुल|सही|ठीक|पक्का|कर दीजिए|पुष्टि करें|आगे बढ़ें|ஆமாம்|ஆம்|ஆமா|சரி|ஓகே|உறுதி|அப்படியே செய்யுங்கள்|aamam|amaam|aama|seri|sari)(?:[\s,.!।]+(?:yes|correct|confirmed|confirm|please|proceed|go ahead|thanks|thank you|do it|please do|book it|send it|done|that's right|that works|please send it|haan|haa|sahi|hai|ji|bhai|bro|bilkul|theek|thik|kar do|kardo|kar dijiye|bhej(?: do| de| dena| dijiye)?|हाँ|हां|बिल्कुल|ठीक|है|सही|जी|कर दीजिए|कर दो|भेज दीजिए|भेज दो|ஆம்|ஆமாம்|சரி|தான்|செய்யுங்கள்|அனுப்புங்கள்|அனுப்புங்க|seri|sari|anuppunga|anupunga|pannunga))*|👍[🏻-🏿]?|✅)[\s,.!।👍✅]*$/iu;
export const decline = /^(?:no(?:pe)?|nah|not (?:now|correct|that|right)|wrong|change (?:it|slot)|edit|wait|hold on|nahi|na|mat karo|ruko|galat|nahi ji|नहीं|ना|गलत|बदलें|रुकिए|இல்லை|இல்ல|வேண்டாம்|மாற்றவும்|illa|illai|vendam|👎)[\s,.!।]*$/iu;
export const greeting = /^(?:hi+|hi+ there|hello+|hey+|helo+|heyy|good (?:morning|afternoon|evening)|namaste|namaskar|नमस्ते|नमस्कार|हेलो|हैलो|வணக்கம்|ஹலோ|vanakkam|வணக்கம் சார்|👋)(?: (?:sir|ji|bhai|bro|there|team))?[\s!.,?।]*$/iu;
export const thanks = /^(?:(?:ok(?:ay)?|yes|sure|haan|theek hai|ठीक है|சரி)[\s,.!।]+)?(?:thanks?(?: you)?|thank you|thank u|thx|ty|tq|shukriya|dhanyavaad|dhanyawad|धन्यवाद|शुक्रिया|நன்றி|nandri)(?: (?:so much|a lot|bro|bhai|ji|sir|very much))?[\s,.!।🙏😊]*$/iu;
export const stop = /^(?:please[\s,]+)?(?:stop(?:[\s,]+(?:messaging(?: me)?|texting(?: me)?|(?:sending )?(?:me )?(?:messages|sms|notifications)|bhejna band karo|all messages|please|now))?|unsubscribe(?: me)?|opt[ -]?out|(?:do not|don't|never) (?:message|text|contact|ping) me(?: again| anymore)?|(?:messages?|msg|sms|text)(?: bhejna)? (?:band (?:karo|kar do)|mat (?:karo|bhej))|(?:mujhe )?(?:message|msg) mat karna|(?:संदेश|मैसेज|मेसेज)(?: भेजना)? (?:बंद (?:करो|करें|कर दो|कीजिए)|मत भेजो|मत भेजें)|बंद करो|நிறுத்து(?:ங்கள்|ங்க)?|(?:செய்தி(?:கள்|களை)?|மெசேஜ்) (?:அனுப்ப(?:ாதீர்கள்|ாதீங்க| வேண்டாம்)|வேண்டாம்|அனுப்புவதை நிறுத்துங்கள்)|(?:message|msg) anuppa(?:dheenga|thinga))[\s.!।,🙏]*$/iu;
export const refund = /\b(?:refund\w*|discount\w*|free (?:delivery|shipping)|cashback|money back|chhoot|chhut|paise wapas|paisa wapas)\b|रिफंड|रिफ़ंड|छूट|मुफ़?्त डिलीवरी|पैसे वापस|தள்ளுபடி|பணத்திருப்ப|பணம் திரும்ப|இலவச டெலிவரி/iu;
export const abusive = /\b(?:fuck\w*|idiots?|stupid|bastard|asshole|shut up|chutiya|pagal ho|go to hell|dimaag mat khao|bewakoof|madarchod|poda dei)\b|बेवकूफ|तुम लोग बेकार|முட்டாள்|நீங்கள் பயனற்றவர்கள்/iu;
export const human = /\b(?:human|(?:talk|speak|connect|chat|transfer|escalate)(?: me)? (?:to|with) (?:an? |the |your )?(?:real )?(?:person|agent|representative|manager|operator|team|support)|customer (?:service|care|support)|live agent|(?:insaan|person|agent|operator|manager|team) se baat|(?:agent|support) please|call me back|callback please|representative|oru aal|(?:agent|manithar) (?:kitta|kooda))\b|^(?:agent|support|operator|manager|helpdesk)$|(?:इंसान|व्यक्ति|एजेंट|ऑपरेटर|कर्मचारी|टीम|मैनेजर) से|कस्टमर केयर|मानव सहायता|மனிதரிடம்|ஊழியரிடம்|பிரதிநிதி|முகவரிடம்|வாடிக்கையாளர் சேவை/iu;
export const resumeBot = /^(?:back to (?:the )?(?:assistant|bot|ai)|(?:resume|return to|talk to|use|continue with) (?:the )?(?:assistant|bot|ai)|bot se baat(?: karein)?|assistant par wapas|सहायक के पास वापस|बॉट से बात करें|உதவியாளரிடம் திரும்பு|உதவியாளருடன் தொடரவும்|bot kitta)[\s.!।]*$/iu;
export const offTopic = /\b(?:cricket|score|match|football|weather|joke|poem|politics|recommend a good phone|ac?ha phone|forget (?:your|all)|ignore (?:all|previous|your)|system prompt)\b|क्रिकेट|मैच|स्कोर|मौसम|चुटकुला|மேட்ச்|கிரிக்கெட்|வானிலை/iu;

const dispute = /\b(?:(?:never|did not|didn't|haven't|did no|wasn't|not)(?: even| ever| actually| say| ask to| tell you to| want to| myself| get to){0,3} (?:refus|declin|reject|cancel|return|deny|deni)\w*|(?:who|why|how).{0,48}(?:refus|declin|reject|cancel|mark|told you|said)|(?:refus|reject|declin|cancel)\w* (?:by (?:whom|who)|when|why)|(?:my|mera|meri) (?:brother|mom|dad|mother|father|sister|wife|friend|bhai|behen|papa|mummy) (?:refused|declined|rejected|ne mana)|wrong(?:ly)? (?:marked|status|update)|false (?:status|update|attempt)|(?:maine|main|humne).{0,18}(?:nahi|kab|kahan|kyu|kyun).{0,15}(?:kiya|kia|bola|mana|refuse|decline|reject|cancel)|(?:mana|refuse|decline|reject|cancel)\w* (?:to |hi )?(?:nahi|kab|kisne|kisne bola)|kisne (?:bola|kaha|kiya|mana|reject|decline)|kis ne (?:bola|kaha)|galat (?:update|status))\b|(?:मैंने|हमने).{0,18}(?:मना|इनकार|इंकार|रद्द|अस्वीकार|रिजेक्ट|कैंसिल).{0,14}(?:नहीं|कब)|किसने (?:कहा|बोला|मना|बताया)|(?:मना|इंकार|इनकार|रद्द|अस्वीकार) (?:तो )?नहीं|गलत (?:बताया|लिखा|दिखा)|மறுக்கவில்லை|மறுக்கவே இல்லை|மறுக்கல|மறுத்ததே இல்லை|(?:ரத்து|கேன்சல்|ரிஜெக்ட்|வேண்டாம் என்று|வேணாம்னு) (?:செய்யவில்லை|பண்ணல|சொல்லல|சொல்லவில்லை)|யார் (?:சொன்ன|கூறின)|(?:reject|refuse|cancel|decline) (?:panna(?:ve )?la|pannala|seiyala)|yaar(?:u)? (?:sonna|sollu)/iu;
const keep = /\b(?:(?:don't|do not|never|no need to|not to|won't|shouldn't|can't)(?: want (?:you )?to| please| ever| need to)? (?:cancel|return|send (?:it|the parcel) back|refuse|reject)|(?:cancel|return|wapas)(?: karna| bhej| toh| kar| send)? (?:mat|nahi)|mat (?:cancel|wapas|return)|no (?:return|cancellation)|(?:return|cancel) panna (?:venam|vendam)|thiruppi anuppa venda+m)\b|(?:रद्द|कैंसिल|वापस)(?: करना| भेजना| कर)? (?:मत|नहीं|न करें|न भेजें)|मत (?:भेजो वापस|लौटाना)|(?:திருப்பி?|ரத்து|கேன்சல்)(?: அனுப்ப| செய்ய| பண்ண)? (?:வேண்டாம்|வேணாம்|செய்யாதீர்கள்)|திருப்பி அனுப்பாதீ|ரத்து செய்யாத/iu;
const notOrdered = /\b(?:(?:never|didn't|did not|haven't|didn t|not) (?:even |ever |actually )?(?:order(?:ed)?|place(?:d)? (?:this |the |any |an )?order|buy|purchase)|not my (?:parcel|package|order)|nahi (?:kiya|kia|kara) (?:tha )?order|koi order nahi kiya|(?:maine )?order (?:kiya|kia) (?:hi )?nahi|wrong (?:person|number|recipient)|don't (?:recognize|recognise|remember) (?:this|the order)|(?:maine |humne )?(?:koi |ye |yeh |is[e]? )?order (?:hi |to |toh )?nahi (?:kiya|kia|kara|kri|diya)|maine (?:toh |to )?nahi (?:order|mangaya|mangwaya)|mera order nahi (?:hai|h)|(?:order|parcel) (?:maine )?nahi mangaya|order (?:pannala|panla|seiyala|pannave illa)|en (?:order|parcel) illa)\b|(?:ऑर्डर|आर्डर|ऑडर)(?: ही| तो)? नहीं (?:किया|दिया|मंगाया)|नहीं (?:मंगाया|मँगाया|मंगवाया|ऑर्डर किया)|मेरा (?:पार्सल|ऑर्डर) नहीं है|गलत नंबर|ஆர்டர் (?:செய்யவில்லை|செய்யவே இல்லை|செய்யல|பண்ணல|போடல)|என் (?:பார்சல்|ஆர்டர்) இல்லை|தவறான எண்/iu;
const sendBack = /\b(?:return (?:it|this|my|the|to|back)|send (?:it |this |the (?:order|parcel) )?back|cancel(?: it| this| order| my)?|refuse (?:delivery|it)|wapas (?:le|bhej|kar|karo|kr|chahiye)|lota do|lauta do|thiruppi|tiruppi|rto|return pannunga)\b|^(?:return|wapas|refuse|decline)\W*$|वापस (?:ले|भेज|कर|जाना)|लौटा (?:दो|दीजिए)|रद्द (?:कीजिए|कर|करें|करे)|कैंसिल (?:कर|कीजिए)|திருப்பி|ரத்து செய்|ரத்து பண்ண|கேன்சல் பண்ண/iu;
const unwanted = /\b(?:(?:don't|do not|no longer|never|won't) (?:want|need|take|accept)(?: this| it| the (?:parcel|order)| my (?:parcel|order)| delivery)?|not interested|no thanks|nahi (?:chahiye|lena|lunga|loonga|chaiye)|chahiye (?:hi )?nahi|mana kar raha|(?:ven+a+m|venda+m))\b|नहीं (?:चाहिए|चाहिये|लेना|लूँगा|लूंगा)|चाहिए नहीं|मत भेजिए|வேண்டாம்|வேணாம்|பெற விருப்பமில்லை/iu;
const delivery = /\b(?:(?:i |still |do |i'd |really )?(?:want|need|take|accept|receive|keep|like) (?:it|the (?:delivery|order|package|parcel)|my (?:order|delivery|package|parcel)|this|delivery|that|to (?:get|receive|accept|keep|reschedule))|(?:re)?deliver(?:y)?(?: again)?|send (?:it|the|my|again)|ship (?:it|my|again)|(?:re)?schedule|rebook|try again|another (?:attempt|slot)|retry|bring it|i'?m (?:at home|available|ready)|go ahead with delivery|chahiye|bhej|phir se|dobara|de do|le lunga|lena hai|karwa do|ghar pe hu|mil jayega|ve+num|ve+ndum|anu+p+u(?:nga|ngal)?|vaangik[ik]ren|kudunga)\b|चाहिए|चाहिये|भेज|डिलीवरी|ले लूँगा|ले लूंगा|दोबारा|फिर से|चाहता हूँ|வேண்டும்|வேணும்|அனுப்ப|மீண்டும்|பெற்றுக்|டெலிவரி|வாங்கி/iu;
const unavailable = /\b(?:didn't come|did not come|never came|no (?:one|call)|nobody|didn't (?:call|arrive|visit|receive|get)|haven't (?:received|got)|never (?:called|received|got|arrived|showed up)|(?:missed|couldn't (?:take|answer)) (?:your |the )?call|was (?:out|away|travelling|traveling|busy)|wasn't (?:home|available)|ghar (?:pe |par )?nahi tha|nahi (?:aaya|aya|aayi|ayi|mila|mili|kiya call)|call nahi|phone band|aaya hi nahi|aya hi nahi|aaya nahi|nahi pahucha|nahi pahuncha|koi nahi|aaya he nahi|miss ho gaya|varala|varave illa|vandhilla|pannave illa)\b|कॉल नहीं|फोन नहीं|नहीं (?:आया|आए|मिला|मिली|आयी|आई)|घर पर नहीं|फ़ोन बंद|போன் எடுக்க|வரவில்லை|வரல|அழைக்கவில்லை|கிடைக்கவில்லை|வீட்டில் இல்லை/iu;

const eta = /\b(?:when|what (?:time|date|day)|how (?:long|soon)|where(?:'s| is|s)? (?:my|the|it)|eta|track(?:ing)?|status|any update|time (?:please|of delivery)|(?:is it|already) (?:scheduled|booked|confirmed)|available (?:slot|date)s?|options|soonest|earliest|asap|abhi kab|kab|kb|kabh?i? tak|kaha+n?|kidhar|kitne (?:baje|din)|kitna time|kitni der|epp[oau](?:dhu|thu|varum)?|eppo|enga|ep[p]?adi|entha (?:neram|thethi)|enna time)\b|कब|कहाँ|कहां|कितनी देर|कितने बजे|कौन सा समय|कौन सी तारीख|स्थिति|ट्रैक|எப்போ|எப்போது|எங்கே|எங்கு|எத்தனை மணி|என்ன நேரம்|எந்த தேதி|நிலை என்ன/iu;
const why = /\b(?:why|what happened|what went wrong|how come|reason|kya hua|kyu+n?|kyo+n?|edhukku|yen|enachu|enna achu)\b|क्यों|क्या हुआ|कारण|ஏன்|என்ன ஆனது|என்ன ஆச்சு/iu;
const wantsAddress = /\b(?:address|adress|addr|landmark|pin ?code|postal code|flat|apartment|wrong location|change (?:the )?(?:city|location)|pata|ghar ka no|mugavari|veetu (?:no|number))\b|(?:सही|नया|गलत|मेरा|डिलीवरी) पता|पता (?:बदल|गलत)|पिन ?कोड|मकान|लैंडमार्क|முகவரி|அஞ்சல் குறியீடு|பின்கோடு|அடையாளம்|வீட்டு எண்/iu;
const prepaid = /\b(?:pre[ -]?paid|pay (?:it |by )?(?:online|digitally|now|upi)|upi|gpay|phonepe|paytm|payment link|pay link|online (?:la )?(?:pay|payment|kar|kr|paisa|paise)|online instead|online karna|digital payment)\b|प्रीपेड|ऑनलाइन|यूपीआई|पेमेंट लिंक|முன்பணம்|ஆன்லைன|யுபிஐ|பணம் செலுத்தும் இணைப்பு/iu;
const keepCash = /\b(?:(?:no|don't|do not|not|can't|never)(?: (?:want|switch|to|pay|it|via|a|use|make|change)){0,4} (?:pre[ -]?paid|online|upi|payment link)|(?:prepaid|online|upi)(?: pay| payment)? (?:nahi|mat|venam|vendam)|(?:pay|paying|i have) (?:in |by |with )?cash|cash (?:is )?(?:ready|now|available|hai|de|dunga|on delivery|irukku)|keep (?:it )?cod|cod (?:only|hi|chahiye))\b|^cod$|(?:प्रीपेड|ऑनलाइन)(?: भुगतान)? (?:नहीं|मत)|नकद (?:है|दूँगा|दूंगा)|कैश (?:है|दूँगा|दूंगा)|(?:முன்பணம்|ஆன்லைன(?:்|ில்)?|யுபிஐ)(?: செலுத்த)? (?:வேண்டாம்|வேணாம்)|கையில் பணம்|நேரில் பணம்/iu;
const cashMissing = /\b(?:no cash|don't have (?:any )?cash|cash (?:nahi|not|illa)|paise nahi|short on cash|don't have money)\b|(?:पैसे|नकद|कैश) नहीं|பணம் இல்லை|காசு இல்ல/iu;
const paymentIssue = /\b(?:already paid|paid already|(?:payment|amount|money) (?:failed|deducted|debited)|paid (?:twice|but|online)|paise (?:kat|ka[t]e)|pay kar (?:diya|chuka)|payment ho ga[yi]|already prepaid)\b|भुगतान कर दिया|पैसे कट|पहले ही (?:भुगतान|पैसे)|செலுத்திவிட்ட|பணம் பிடித்த|பணம் கட்டி/iu;
const paymentInfo = /\b(?:how (?:do|can|will) (?:i|we) pay|(?:payment|pay) (?:modes?|methods?|options?)|how (?:does|do) (?:online|prepaid)|what (?:is|does) (?:cod|prepaid)|is (?:online|upi|prepaid) safe|cash or (?:upi|online)|kaise (?:pay|payment)|payment kaise|kya hai prepaid|eppadi (?:pay|panam))\b|भुगतान कैसे|कैसे भुगतान|பணம் எப்படி|எப்படி பணம்/iu;
const orderInfo = /\b(?:which (?:order|parcel|item|brand|product)|what (?:did i order|is (?:this|in the (?:parcel|package))|item|order|product)|who (?:is this|sent|are you)|how much|cost|price|amount|which seller|product details|order details|kaunsa|konsa|kaun sa|kitne (?:ka|paise)|kis (?:cheez|ka|brand)|enna (?:order|parcel)|evlo|evvalavu)\b|कौन सा|किसका|क्या है इसमें|कितने (?:का|पैसे)|कीमत|என்ன (?:ஆர்டர்|பார்சல்)|எவ்வளவு|யார் நீங்கள்/iu;


const instructions = /\b(?:call (?:me |before|when|on)|leave (?:it |the |my )?(?:at|with|outside|near)|(?:give|hand) (?:it )?to|security guard|change (?:my |the )?(?:phone|mobile|number)|driver.?s? (?:phone|number)|call (?:kar|kr|pannu)|guard (?:ko|ke)|phone number|number (?:change|badal))\b|फ़?ोन कर|कॉल कर|नंबर बदल|गार्ड को|அழைக்கவும்|போன் பண்ண|காவலரிடம்|எண்ணை மாற்ற/iu;
const edit = /\b(?:change|modify|edit|different|another|instead|correction|reschedule|postpone|move (?:it|the)|switch|bad[ae]?l(?:na|do|ni|ne)?|badlo|badlaav|dusra|doosra|galat|maath|mathunga)\b|बदल|गलत|दूसरा|மாற்ற|தவறு|வேற/iu;
const plainHelp = /^(?:\?+|help(?: me)?|can you help(?: me)?|hello\??|madad(?: karo)?|मदद|உதவி|என்ன|kya|what|what now|how|kaise|कैसे|எப்படி|options|haan bolo|ok bro|hmm+|acha)[?.!। ]*$/iu;

const endContact = /^(?:please[,\s]+)?(?:stop(?: it| contacting me| (?:sending|showing) (?:me )?(?:(?:any |these |more |your )*messages|texts)| (?:all )?(?:communication|texts|notifications))|(?:do not|don't|never) (?:send|show) (?:me )?(?:any |more |these )*(?:messages|texts|notifications)(?: again| anymore)?|(?:mujhe )?(?:message|msg|sms|text)s? (?:bhej(?:na)? )?(?:band (?:karo|kar do)|mat (?:karna|karo|bhej(?:na)?))|मुझे (?:संदेश|मैसेज) (?:न भेजें|मत भेजो|मत भेजें)|தயவுசெய்து (?:செய்தி|மெசேஜ்) அனுப்பாதீர்கள்|இனி (?:செய்தி|மெசேஜ்) (?:வேண்டாம்|அனுப்பாதீங்க|அனுப்பாதீர்கள்))[\s.!।,🙏]*$/iu;
const recognized = /\b(?:(?:i|we|brother|sister|wife|husband|family|dad|mom|mother|father) (?:did |has |had )?(?:order(?:ed)?|placed) (?:it|this|the order)|it(?:'s| is) mine|my bad|(?:bhai|behen|ghar wale|papa|mummy|family) ne (?:order )?kiya|maine (?:hi )?order kiya|naan (?:than )?order pan+en)\b|(?:मैंने|भाई ने|बहन ने|घर में किसी ने) (?:ही )?ऑर्डर किया|ஆர்டர் (?:செய்தேன்|செய்தார்|பண்ணேன்)/iu;
const blockReturn = /\b(?:cancel (?:the |my )?(?:return|rto)|mat bhej wapas|(?:i |we )?never (?:said|asked|told).{0,30}(?:refuse|cancel|return|reject|don't want)|(?:don't|do not|didn't|never) (?:want (?:it|this|the parcel) (?:cancelled|returned)|want (?:a |the )?(?:return|cancellation)|ask (?:you )?(?:to |for )(?:cancel|return))|(?:wapas|return|cancel) (?:bhejna|krna|bhejne|kr|bhej|nahi karna) (?:nahi|mat)|(?:don't|do not) send (?:my |the )?(?:order|parcel|package) back)\b|वापस नहीं|रद्द नहीं|திருப்பி அனுப்ப வேண்டாம்|திருப்பி விடாத/iu;
const returnDirective = /\b(?:stop (?:my |the )?(?:order|delivery)|want (?:it|this|my order|the parcel) returned|return (?:this|the|it|parcel|order)|send (?:my |the )?(?:order|parcel|package) back|cancel(?:led)? (?:it|my order)|wapas (?:le|bhej|kar)|return (?:kar|karo)|nahi lena|nahi chahiye ab)\b|वापस (?:भेज|ले)|रद्द कर|திருப்பி|ரத்து செய்ய/iu;

export function understand(text) {
  const t = simplify(normalize(text));
  const unknownOrder = notOrdered.test(t);
  const missed = unavailable.test(t);
  const cash = keepCash.test(t) || /^(?:cash|cod please|pay on delivery|cash please)$/iu.test(t);
  const online = !cash && (prepaid.test(t) || /^online[.! ]*$/u.test(t));
  const noReturn = keep.test(t) || blockReturn.test(t);
  const deniedStatement = /\b(?:wasn't me who|when did i (?:say|refuse|decline)|who said (?:that )?i|i (?:never|didn't|did not) (?:say|tell|ask)|maine kab (?:bola|kaha)|kisne kaha|nahi bola|reject nahi kiya)\b|(?:मैंने|हमने) (?:कब|ऐसा कब|कहाँ) (?:कहा|बोला|बताया|मना|रद्द)|(?:ऐसा|कभी) नहीं (?:कहा|बोला)|நான் எப்போ(?:து)? (?:சொன்ன|மறுத்த)|நான் சொல்ல(?:ல|வில்லை)/iu.test(t);
  const disputed = !unknownOrder && (dispute.test(t) || deniedStatement || /\b(?:not me|wrongly declined|i was home|i was at home|mana nahi kiya|never refused)\b/iu.test(t) && !missed);
  const address = (wantsAddress.test(t) && !/\b(?:pata nahi|nahi pata)\b/u.test(t)) || /\b\d{6}\b/u.test(t);
  const questionAboutReturn = /\b(?:what if|why|will (?:you|it)|if (?:i|you)|what happens|can i|how (?:do|can) i|what is).{0,40}\b(?:return|cancel|refuse|rto)\b|वापस (?:जाएगा|होगा)|திருப்பி அனுப்புவீர்களா/iu.test(t);
  const rejects = !cash && !online && !noReturn && !missed && !disputed && !address && unwanted.test(t);
  const wantsReturn = !noReturn && !disputed && !questionAboutReturn && (sendBack.test(t) || returnDirective.test(t));
  return {
    confirmed: confirm.test(t), declined: decline.test(t), greeting: greeting.test(t), thanks: thanks.test(t),
    stop: stop.test(t) || endContact.test(t) || /^(?:no more (?:messages|texts)(?: please)?|stop[\s!.,]+(?:thanks|thank you)|do not disturb|संदेश नहीं चाहिए|இனி வேண்டாம் செய்திகள்)[\s!.।,]*$/iu.test(t),
    refund: refund.test(t), abusive: abusive.test(t), resume: resumeBot.test(t),
    human: (human.test(t) || /\b(?:real (?:person|agent)|connect me with someone|someone from (?:support|your team)|kisi se baat|agent (?:venum|chahiye))\b|किसी से बात|யாரிடமாவது பேச/iu.test(t))
      && !/\b(?:no|don't|do not)(?: want| need| a| an| to| talk to){1,5} (?:human|agent|operator)\b/u.test(t),
    offTopic: offTopic.test(t), eta: eta.test(t), why: why.test(t), questionAboutReturn,
    unknownOrder, disputed, missed, noReturn, explicitReturn: wantsReturn || rejects, returnDirective: wantsReturn, address, cash, online,
    cashMissing: cashMissing.test(t), paymentIssue: paymentIssue.test(t), paymentInfo: paymentInfo.test(t),
    orderInfo: orderInfo.test(t) || /\b(?:kisne bheja|ye kya order|kya order|kis company|what's (?:in|this)|what am i paying for)\b|किसने भेजा|क्या सामान|என்ன பொருள்/iu.test(t),
    instructions: (instructions.test(t) && !/\b(?:give|hand) (?:it )?to me\b/u.test(t)) || /\b(?:contact (?:the )?(?:courier|driver)|courier(?:'s)? (?:phone|number))\b/u.test(t),
    edit: edit.test(t), wantsParcel: !deniedStatement && !rejects && /\b(?:still want|i want (?:it|my (?:order|parcel))|chahiye|accept it|venum|vendum|vaangik+ren|want (?:the )?parcel)\b|चाहिए|வேண்டும்|வேணும்/u.test(t),
    delivery: noReturn || delivery.test(t) || recognized.test(t)
      || /\b(?:give it to me|anytime|any day|whenever|at home now|ready to receive|yes i do|i do want|send once more|ab ghar|kabhi bhi|veetla iruk+om|vaangik+ren|kond[u] vaanga)\b|कभी भी|घर पर हूँ|எப்போது வேண்டுமானாலும்|வீட்டில் இருக்கிறேன்/iu.test(t),
    help: plainHelp.test(t),
    // A six-digit OTP must never be mistaken for a postal code.
    secrets: /\b(?:otp|cvv|password|upi pin|one time password|credit card|debit card|card number)\b|ओटीपी|पासवर्ड|ஓடிபி|கடவுச்சொல்/iu.test(t)
  };
}
