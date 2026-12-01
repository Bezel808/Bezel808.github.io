// Keep content separate from rendering. Only same-site photo files are accepted.
export function photoPath(value) {
  if (typeof value !== 'string' || !/^assets\/travel\/[\w./ -]+\.(avif|webp|png|jpe?g)$/i.test(value) || value.includes('..')) return null;
  return value;
}
export function normalizeTravel(data) {
  if (!data || !Array.isArray(data.entries)) throw new Error('Travel entries must be an array');
  return {
    title: typeof data.title === 'string' && !/^travelog(?:ue)?$/i.test(data.title) ? data.title : 'Atlas',
    visits: normalizeVisits(data.visits ?? []),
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

// A visit is a dated, geolocated short note, independent of long-form blog posts.
export function normalizeVisits(visits) {
  if (!Array.isArray(visits) || visits.length > 5000) throw new Error('旅行记录格式不正确。');
  const ids = new Set();
  return visits.map(v => {
    if (!v || !/^[a-zA-Z0-9-]{1,100}$/.test(v.id) || ids.has(v.id)) throw new Error('旅行记录编号重复或无效。');
    ids.add(v.id);
    if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v.date ?? '') || !Number.isFinite(Date.parse(v.date)) || new Date(v.date.slice(0,10)).toISOString().slice(0,10)!==v.date.slice(0,10)) throw new Error('请填写有效的旅行日期。');
    if (!/^[A-Z]{3}$/.test(v.country ?? '') || !/^[\w-]{1,80}$/.test(v.region ?? '')) throw new Error('请选择国家和省级行政区。');
    if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon) || Math.abs(v.lat)>90 || Math.abs(v.lon)>180) throw new Error('请选择有效的地图位置。');
    if (typeof v.comment !== 'string' || v.comment.length > 2000) throw new Error('短评请控制在 2000 字以内。');
    const text = key => typeof v[key]==='string' ? v[key].slice(0,200) : '';
    return {id:v.id,date:v.date,country:v.country,region:v.region,countryName:text('countryName'),regionName:text('regionName'),label:text('label'),lat:v.lat,lon:v.lon,comment:v.comment};
  }).sort((a,b)=>b.date.localeCompare(a.date));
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
