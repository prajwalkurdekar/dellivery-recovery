export function addressFrom(text, city, existing = {}, field) {
  const pinLabel = /(?:\b(?:pin(?:\s*code)?|postal code)\b|पिनकोड|पिन कोड|பின்கோடு|அஞ்சல் குறியீடு)\s*(?:is|hai|है)?\s*[:=-]?\s*(\d{3,8})(?!\d)/iu;
  const standalonePin = /(?:^|[,\s])\s*\b(\d{5,7})\b(?=\s*(?:[,.!।]|$|hai\b|है|ஆகும்))/iu;
  const postal = text.match(pinLabel) || text.match(standalonePin) || text.match(/^(\d{4,8})$/u);
  const pincode = postal?.[1] || existing.pincode;
  const tail = postal ? text.slice(postal.index + postal[0].length) : '';
  const startsAddress = /(?:\b(?:flat|house|plot|unit|door|block|landmark|near|beside|opposite|ke paas)\b|फ्लैट|मकान|के पास|வீடு|அருகில்|\d{1,4}\s+\p{L})/iu;
  const beforePin = postal ? [text.slice(0, postal.index), startsAddress.test(tail) ? tail : ''].filter(Boolean).join(',') : text;
  const streetStart = /(?:^|[.!।:]\s*)(?:(?:it is|(?:the |new |correct |full )?address(?: is)?|सही पता|முகவரி)[:\s]*)?(?=(?:(?:flat|house|plot|unit|door|floor|block|sector|no\.?)\s+|[a-z]{1,3}-)\d|\d{1,5}\s+\p{L})/iu;
  const structure = streetStart.exec(beforePin)
    || /(?:(?:to|at|is|hai|है|पता|முகவரி)\s+)(?=(?:flat|house|plot|unit|door|floor|block|sector|no\.?)\s+\d|[a-z]{1,3}-\d)/iu.exec(beforePin);
  const rawAddress = structure ? beforePin.slice(structure.index + structure[0].length)
    : beforePin.replace(/^(?:my |the )?(?:new address|correct address|address|सही पता|मेरा पता|முகவரி)\s*(?:is|hai|है)?\s*:?\s*/iu, '');
  const pieces = rawAddress
    .replace(/\s+(?=(?:near|opposite|beside|landmark)\s+)(?<![,]\s)/iu, ', ')
    .replace(/[,.\s]+$/u, '')
    .split(/,\s*|\n/u);
  const landmarkIndex = pieces.findIndex(piece => /\b(?:near|landmark|opposite|beside|ke paas)\b|पास|नज़दीक|लैंडमार्क|அருகில்|அடையாளம்/iu.test(piece));
  let landmark = landmarkIndex >= 0 ? pieces.splice(landmarkIndex, 1)[0]
    .replace(/^\s*(?:near|landmark(?: is)?|opposite|beside|नज़दीक|लैंडमार्क|அருகில்|அடையாளம்)[:\s]+/iu, '')
    .replace(/\s+(?:ke paas|के पास|पास में|அருகில்)\s*$/iu, '').trim() : existing.landmark;
  const street = pieces.filter(piece => piece.trim() && piece.trim().toLowerCase() !== city?.toLowerCase()).join(', ').trim();
  const hasStreet = /(?:^|[\s-])\d{1,5}(?!\d)|\b(?:street|road|lane|avenue|apartment|building)\b|मार्ग|गली|தெரு|சாலை/iu.test(street);
  if (field === 'landmark' && !postal && !hasStreet && landmarkIndex < 0 && street.length >= 2 && street.length <= 100) {
    landmark = street;
  }
  const line1 = hasStreet && street.length >= 3 ? street : existing.line1;
  return { line1, landmark: landmark || '', city, pincode };
}
