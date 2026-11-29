// Keep content separate from rendering. Only same-site photo files are accepted.
export function photoPath(value) {
  if (typeof value !== 'string' || !/^assets\/travel\/[\w./ -]+\.(avif|webp|png|jpe?g)$/i.test(value) || value.includes('..')) return null;
  return value;
}
export function normalizeTravel(data) {
  if (!data || !Array.isArray(data.entries)) throw new Error('Travel entries must be an array');
  return {
    title: typeof data.title === 'string' ? data.title : 'Travelog',
    map: normalizeMap(data.map),
    entries: data.entries.map((entry) => {
      if (!entry || typeof entry.title !== 'string') throw new Error('Each trip needs a title');
      return {
        title: entry.title,
        date: typeof entry.date === 'string' ? entry.date : '',
        location: typeof entry.location === 'string' ? entry.location : '',
        paragraphs: Array.isArray(entry.paragraphs) ? entry.paragraphs.filter(p => typeof p === 'string') : [],
        photos: (Array.isArray(entry.photos) ? entry.photos : []).filter(p => p && photoPath(p.src)).map(p => ({
          src: photoPath(p.src), caption: typeof p.caption === 'string' ? p.caption : '',
          alt: typeof p.alt === 'string' && p.alt ? p.alt : (p.caption || entry.title),
        })),
      };
    }),
  };
}

export function normalizeMap(map) {
  const ids = new Set();
  const pins = (Array.isArray(map?.pins) ? map.pins : []).filter(p => {
    if (!p || typeof p.id !== 'string' || ids.has(p.id) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat)>90 || Math.abs(p.lon)>180) return false;
    ids.add(p.id); return true;
  }).map(p => ({id:p.id, label:typeof p.label==='string'?p.label:'Place', lat:p.lat, lon:p.lon}));
  const routes = (Array.isArray(map?.routes)?map.routes:[]).filter(r=>r && Array.isArray(r.pins)).map((r,i)=>({
    id:typeof r.id==='string'?r.id:`route-${i}`,title:typeof r.title==='string'?r.title:'Journey',pins:r.pins.filter(id=>ids.has(id)),
  }));
  return {pins,routes};
}
