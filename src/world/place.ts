/** Which world is loaded: ?world=snow in the address opens the mountains. Workers have no page address, so they are told. */
export let SNOW = typeof document !== 'undefined' && new URLSearchParams(location.search).get('world') === 'snow';
export const setSnow = (on: boolean) => { SNOW = on; };
