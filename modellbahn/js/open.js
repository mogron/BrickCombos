// Version 2 sets the layout in open country; the attic of the photos is still there as an option.
export const OPEN = (() => { try { return new URLSearchParams(location.search).get('world') !== 'attic' && localStorage.getItem('mb-attic') !== '1'; } catch { return true; } })();
