// The four ER places a rota's legend can name. On its own so that both the names (sites.js) and the pictures (places.js) can use it.
export const PLACES = [['UPO', /upper\s*office/i], ['LPO', /lower\s*office/i], ['UPV', /upper\s*village/i], ['LPV', /lower\s*village/i]];
/** "Upper Village" → "UPV"; anything that is not one of the four places → ''. */
export const placeId = (site) => PLACES.find(([, re]) => re.test(String(site || '')))?.[0] || '';
