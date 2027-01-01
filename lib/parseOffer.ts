import type { OfferScan } from './types';

const MERCHANTS = [
  'Chipotle Mexican Grill',
  'Chipotle',
  'Walmart',
  'Panera Bread',
  "McDonald's",
  'McDonalds',
  'Starbucks',
  'Chick-fil-A',
  'Panda Express',
  'Taco Bell',
  "Wendy's",
  'Subway',
  'Target',
  "Domino's",
  'Dunkin',
  'Burger King',
  'KFC',
  'Popeyes',
];

function firstMatch(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return '';
}

export function parseOfferText(rawText: string, imageUri: string): OfferScan {
  const text = rawText.replace(/\s+/g, ' ').trim();
  const merchant =
    MERCHANTS.find((name) => text.toLowerCase().includes(name.toLowerCase().replace("'", ''))) ??
    firstMatch(text, [/merchant[:\s]+([A-Za-z0-9'&.\- ]{3,40})/i, /pickup[:\s]+([A-Za-z0-9'&.\- ]{3,40})/i]);

  const pay =
    firstMatch(text, [
      /(?:guaranteed|total|pay|earn(?:ings)?)[^$0-9]{0,12}\$?\s*([0-9]+(?:\.[0-9]{2})?)/i,
      /\$\s*([0-9]+(?:\.[0-9]{2})?)/,
    ]) || '';

  const miles = firstMatch(text, [/([0-9]+(?:\.[0-9]+)?)\s*(?:mi|miles)\b/i]);
  const minutes = firstMatch(text, [/([0-9]+)\s*(?:min|mins|minutes)\b/i]);
  const pickup = firstMatch(text, [
    /pickup[:\s]+(.{3,60}?)(?=\s(?:dropoff|drop-off|deliver|customer)|$)/i,
    /from[:\s]+(.{3,60}?)(?=\s(?:to|dropoff)|$)/i,
  ]);
  const dropoff = firstMatch(text, [
    /(?:dropoff|drop-off|deliver(?:y)? to|customer)[:\s]+(.{3,60})$/i,
    /to[:\s]+(.{3,60})$/i,
  ]);

  return {
    merchant: merchant === 'McDonalds' ? "McDonald's" : merchant,
    pay,
    miles,
    minutes,
    pickup,
    dropoff,
    rawText,
    imageUri,
  };
}
