// Interpret delivery preferences on the TMS calendar, independent of the server's time zone.
const dayMs = 86400000;
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});
export const dayAt = (now, offset) =>
  new Date(Date.parse(dateFormat.format(now)) + offset * dayMs).toISOString().slice(0, 10);
export const periods = ['morning', 'afternoon', 'evening'];
const istClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
function minuteOfDay(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}
export function slotLimits(value) {
  const times = value?.split(',').map(s => s.trim()) || [];
  if (times.length !== 3 || !times.every(s => /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(s))
    || !(times[0] < times[1] && times[1] < times[2])) return [720, 1020, 1320];
  return times.map(minuteOfDay);
}
const limits = slotLimits(process.env.SLOT_CUTOFFS_IST);
export function availablePeriods(date, now) {
  if (date !== dayAt(now, 0)) return periods;
  const minute = minuteOfDay(istClock.format(now));
  return periods.filter((_, index) => minute < limits[index]);
}

export function eligible(date, now) {
  if (!date) return false;
  const parsed = new Date(date);
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== date || parsed.getUTCDay() === 0) return false;
  const offset = (+parsed - Date.parse(dateFormat.format(now))) / dayMs;
  return offset >= 0 && offset <= 3 && availablePeriods(date, now).length > 0;
}

export function availableDates(now, slot) {
  return [0, 1, 2, 3].map(offset => dayAt(now, offset))
    .filter(date => eligible(date, now) && (!slot || availablePeriods(date, now).includes(slot)));
}

const days = [
  /\b(?:sun(?:days?)?|ravivar|raviwaar|nyayiru|gnayiru)\b|रविवार|इतवार|ஞாயிறு|ஞாயிற்று/iu,
  /\b(?:mon(?:day)?|somva?r|somwaar|thingal)\b|सोमवार|திங்கள்/iu,
  /\b(?:tue(?:s(?:day)?)?|mangalva?r|mangalwaar|sevvai)\b|मंगलवार|செவ்வாய்/iu,
  /\b(?:wed(?:nesday)?|budhva?r|budhwaar|budhan)\b|बुधवार|புதன்/iu,
  /\b(?:thu(?:rs?(?:day)?)?|guruvar|guruvaar|viyazhan)\b|गुरुवार|बृहस्पतिवार|வியாழன்/iu,
  /\b(?:fri(?:day)?|shukravar|velli)\b|शुक्रवार|வெள்ளி/iu,
  /\b(?:sat(?:urday)?|shanivar|shaniwar|sani)\b|शनिवार|சனி/iu
];

const monthNames = [
  'jan(?:uary)?|जनवरी|ஜனவரி', 'feb(?:ruary)?|फ़?रवरी|பிப்ரவரி', 'mar(?:ch)?|मार्च|மார்ச்',
  'apr(?:il)?|अप्रैल|ஏப்ரல்', 'may|मई|மே', 'jun(?:e)?|जून|ஜூன்', 'jul(?:y)?|जुलाई|ஜூலை',
  'aug(?:ust)?|अगस्त|ஆகஸ்ட்', 'sept?(?:ember)?|सितंबर|सितम्बर|செப்டம்பர்', 'oct(?:ober)?|अक्टूबर|அக்டோபர்',
  'nov(?:ember)?|नवंबर|नवम्बर|நவம்பர்', 'dec(?:ember)?|दिसंबर|दिसम्बर|டிசம்பர்'
].map(name => new RegExp('(?:^|[^\\p{L}])(?:' + name + ')(?![\\p{L}\\p{M}])', 'iu'));

function calendarDate(text, now) {
  // Numeric house identifiers and ordinal street names are common in the pilot.
  // Isolate them before interpreting a bare "25th" or "24/12" as a date.
  text = text.replace(/\b(?:house|flat|door|plot|no\.?|block|unit|h\.?no\.?)\s*#?\s*\d{1,5}[/-]\d{1,5}\b/giu, ' ')
    .replace(/\b\d{1,2}(?:st|nd|rd|th)\s+(?:cross|main|floor|street|st|road|rd|lane|ave(?:nue)?|block|sector|phase|stage|layout|extension|mile|gate)\b/giu, ' ');
  const year = dayAt(now, 0).slice(0, 4);
  const numeric = text.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b(?!\s*(?:am|pm)\b)/iu);
  const month = numeric ? Number(numeric[2]) : monthNames.findIndex(pattern => pattern.test(text)) + 1;
  const ordinal = text.match(/\b(\d{1,2})(?:st|nd|rd|th|वीं?|ஆம்|வது)(?!\p{L})/iu)
    || text.match(/(?:^|\s)(\d{1,2})\s*(?:tarik[h]?|तारीख|தேதி)/iu);
  const day = Number(numeric?.[1] || ordinal?.[1] || (month && text.match(/\b(\d{1,2})\b(?!\s*(?:am|pm|baje|बजे|மணி))/iu)?.[1]));
  if (!day) return undefined;
  if (!month) {
    return [0, 1, 2, 3].map(offset => dayAt(now, offset)).find(date => Number(date.slice(-2)) === day)
      || year + '-' + dayAt(now, 0).slice(5, 7) + '-' + String(day).padStart(2, '0');
  }
  const yyyy = numeric?.[3] || text.match(/\b20\d\d\b/u)?.[0]
    || (dayAt(now, 0).slice(5, 7) === '12' && month === 1 ? Number(year) + 1 : year);
  return [yyyy, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

const relative = [
  [2, /\b(?:day after (?:tomorrow|tmrw)|parso+n?|parsou|na+a?la+i(?:kku)?\s*maruna+l|naalaimaru(?:naal|nal)|(?:in |after )?(?:two|2) days?(?: later)?|do din baad)\b|परसों|परसो|दो दिन बाद|நாளை(?:ய)?\s*மறுநாள்|நாளன்றைக்கு|நாளைமறுதினம்|இரண்டு நாள் கழித்து/iu],
  [3, /\b(?:(?:in |after )?(?:three|3) days?(?: later)?|teen din baad)\b|तीन दिन बाद|மூன்று நாள் கழித்து/iu],
  [1, /\b(?:tom+or+ow|tom+or+o|tomrw|tmrw?|tmr+w|2moro|2mrw|kal|kll?|na+la+i(?:k+u)?|naale|naaleki|nalaiki|naalaikki|naliki|naalaiku|nalaku|nalaiku)\b|कल(?![्ा])|நாளை|நாளைக்கு|நாளக்கி|நாளைக்கி/iu],
  [0, /\b(?:today|tonight|a+j|aajhi|indru|in+ai?k+u|in+iku|in+iki|ippo)\b|आज|अभी|இன்று|இன்றைக்கு|இன்னைக்கு|இப்போ/iu]
];
const slots = {
  morning: /\b(?:morning|morn(?:ing|in)?|mrng|mng|sub+a+h?|subhe?|savere|savera|svere|ka+lai(?:la|yil|le)?|ka+laile|kaala|kala|forenoon)\b|सुबह|सुब्ह|सवेरे|प्रातः|காலை|காலையி|காலையில/iu,
  afternoon: /\b(?:afternoon|after noon|noon|lunch(?:time)?|aftn|dop[ae]?h?[ae]r|dopehar|dupeher|dophar|madh?iyam|math?iyam|madhiyanam|mathiyanam|madhyanam)\b|दोपहर|दोपहेर|मध्यान्ह|மதியம்|மதியத்தி|மதிய|நண்பகல்/iu,
  evening: /\b(?:evening|evng|eve|evn|tonight|sha+a?m|saam|saay?m|ma+lai(?:la|yil|le)?|saayankaalam|sayangalam|saayangalam)\b|शाम|संध्या|मालै|மாலை|சாயங்கால/iu
};
const negativeBefore = /(?:\b(?:not|except|skip|avoid|no longer|can't do|cannot do|unavailable|won't be (?:at )?home|not (?:be )?(?:at )?home|not available|busy|out of town)(?: (?:on|for|in|the|until|till|at))*|नहीं|मत|தவிர)\s*$/iu;
const negativeAfter = /^\s*(?:(?:ko |is |does |will |को |में )?(?:nahi+n?|nhi|nai|mat\b|won't|doesn'?t (?:work|suit)|isn't good|not (?:good|possible|available|okay|ok|fine)|வேண்டா|முடியாது|வேணா|இல்லை|vena+m|venda+m|mudiya(?:thu|du)|नहीं|नही|मत)|(?:ko )?ghar (?:pe |par )?nahi|(?:i )?(?:won't|will not|can't) (?:be|receive)|(?:को )?घर (?:पर )?नहीं|வீட்டில் இல்லை)/iu;

function chooseMatch(text, candidates) {
  // Prefer the longer match in "day after tomorrow", and exclude the rejected
  // part of corrections such as "morning nahi, shaam" before considering a slot.
  const found = candidates.flatMap(([value, pattern]) => {
    const match = text.match(pattern);
    return match ? [{ value, index: match.index, end: match.index + match[0].length }] : [];
  }).sort((a, b) => a.index - b.index || b.end - a.end);
  const items = found.filter((item, i) => !found.slice(0, i).some(other => other.end > item.index));
  const approved = items.filter((item, i) => {
    const before = text.slice(0, item.index);
    const after = text.slice(item.end);
    const previousRejected = i > 0 && negativeAfter.test(text.slice(items[i - 1].end, item.index));
    return (previousRejected || !negativeBefore.test(before)) && !negativeAfter.test(after);
  });
  const correction = approved.length > 1 && /\b(?:instead|actually|rather|sorry|make it|i mean|balki|badle|matlab)\b|की जगह|बल्कि|பதிலாக/iu.test(text);
  const ambiguous = approved.length > 1 && !correction;
  return { value: ambiguous ? undefined : approved.at(-1)?.value, ambiguous, rejected: items.length && !approved.length };
}

function clockTime(text) {
  const range = text.match(/\b(\d{1,2})\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})\s*(am|pm)\b/iu);
  if (range) {
    const start = clockTime(range[1] + (range[2] || range[4]));
    const end = clockTime(range[3] + range[4]);
    return { exact: true, slot: start.slot === end.slot ? start.slot : undefined };
  }
  const match = text.match(/(?:^|[^\p{N}:/-])([01]?\d|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?|baj[eay]|bje|bjy|o['’]?clock|mani(?:k+u)?|बजे|மணி)(?!\p{L})/iu)
    || text.match(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/u)
    || text.match(/(?:\b(?:at|after|before|around|by|post|sharp)\s+)([1-9]|1\d|2[0-3])(?![\d/-]|\s*days?)/iu);
  if (!match) return {};
  const hour = Number(match[1]);
  const period = match[3]?.[0].toLowerCase();
  if ((period === 'p' || period === 'a') && (hour < 1 || hour > 12)) return { exact: true };
  const h = period === 'p' ? hour % 12 + 12 : period === 'a' ? hour % 12
    : hour > 12 || hour === 0 || (match[2] && match[1].startsWith('0')) ? hour : undefined;
  return { exact: true, minute: h === undefined ? undefined : h * 60 + Number(match[2] || 0),
    slot: h === undefined || h < 6 || h >= 22 ? undefined
    : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening' };
}

export function readSchedule(text, now) {
  // People often explain the last attempt before giving a new preference.
  // A past-tense explanation must not block or supply the next time window.
  text = text.replace(/^.*(?:yesterday|last night|was (?:busy|away|not (?:at )?home)|(?:घर (?:पर|पे) नहीं|व्यस्त) था|ghar (?:par|pe) (?:nahi|nhi) tha|நேற்று|வீட்டில் இல்லை)(?=.*(?:tomorrow|today|on (?:mon|tue|wed|thu|fri|sat)|kal\b|parso|कल|परसों|आज|நாளை|இன்று))/iu, '');
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/u)?.[0];
  const weekdayChoice = chooseMatch(text, days.map((pattern, i) => [i, pattern]));
  const weekday = weekdayChoice.value ?? -1;
  const relativeDay = chooseMatch(text, relative);
  const period = chooseMatch(text, Object.entries(slots));
  const time = clockTime(text);
  let date = explicit || calendarDate(text, now);
  if (!date && relativeDay.value !== undefined) date = dayAt(now, relativeDay.value);
  else if (!date && weekday !== -1) date = dayAt(now, (weekday - new Date(dayAt(now, 0)).getUTCDay() + 7) % 7);
  const conflict = Boolean(date && ((weekday !== -1 && new Date(date).getUTCDay() !== weekday)
    || (relativeDay.value !== undefined && dayAt(now, relativeDay.value) !== date)));
  const unsupported = /\b(?:next (?:week|month)|yesterday|last night|ag[la]e? hafte|(?:[4-9]|\d{2,}|four|five|six|seven) days)\b|अगले हफ़्ते|अगले हफ्ते|कल रात थी|அடுத்த வாரம்|நேற்று/iu.test(text);
  const unavailable = /\b(?:(?:will not|cannot|can't|won't|unable to) (?:make it|accept|receive|take|be there)|not (?:be )?(?:at home|available)|won't be (?:at )?home|busy|away|at work|working (?:today|tomorrow))\b|(?:घर (?:पे|पर) नहीं|नहीं ले पाऊँगा)|(?:வீட்டில் இருக்க மாட்டேன்|வாங்க முடியாது)/iu.test(text)
    && !/\b(?:was|were) (?:busy|away|not (?:available|(?:at )?home)|at work)\b|घर (?:पे|पर) नहीं था/iu.test(text)
    && !/\b(?:instead|rather|but|please (?:send|deliver|come)|so (?:come|send)|phir|lekin)\b|लेकिन|बदले|பதிலாக/iu.test(text);
  const ambiguousDay = Boolean(unavailable || weekdayChoice.ambiguous || relativeDay.ambiguous || conflict || unsupported || (date && !eligible(date, now))
    || (!date && (relativeDay.rejected || weekdayChoice.rejected)) || /\b(?:not|except|skip)\s+\d{4}-/iu.test(text));
  const ambiguousSlot = Boolean(unavailable || period.ambiguous || period.rejected || (time.exact && !time.slot && !period.value)
    || (time.slot && period.value && time.slot !== period.value));
  return { date, slot: period.value || time.slot, ambiguousDay, ambiguousSlot, exact: Boolean(time.exact),
    unavailable, earlierTime: time.minute !== undefined && time.minute < minuteOfDay(istClock.format(now)) };
}

export function schedule(text, now) {
  const { date, slot } = readSchedule(text, now);
  return { date, slot };
}
