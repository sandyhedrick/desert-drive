export type Place = 'beach' | 'snow' | 'forest';
const asked = typeof document !== 'undefined' ? new URLSearchParams(location.search).get('world') : null;
/** Which world is loaded: ?world=snow in the address opens the mountains, ?world=forest the forest. Workers have no page address, so they are told. */
export let PLACE: Place = asked === 'snow' || asked === 'forest' ? asked : 'beach';
export let SNOW = PLACE === 'snow', FOREST = PLACE === 'forest';
export const setPlace = (p: Place) => { PLACE = p; SNOW = p === 'snow'; FOREST = p === 'forest'; };
