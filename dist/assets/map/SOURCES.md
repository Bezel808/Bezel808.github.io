# Travelog map sources

- Natural Earth country boundaries: `ne_50m_admin_0_countries.geojson`, repository revision `ca96624a56bd078437bca8184e78163e5039ad19`.
  https://github.com/nvkelso/natural-earth-vector
- Natural Earth first-level administrative boundaries: `ne_10m_admin_1_states_provinces`, version **5.1.1**.
  https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_1_states_provinces.zip
- Both datasets are public domain: https://www.naturalearthdata.com/about/terms-of-use/
- Province identifiers retain Natural Earth's stable `ne_id` with an `ne-` prefix. Boundaries reflect the source release, not live administrative changes.
- D3 Geo 3.1.1 / D3 Array / InternMap render projections; ISC licenses accompany the bundled code in `dist/travel-atlas.LICENSE.txt`.
- Mapshaper 0.6.113 simplifies shared boundaries while retaining small shapes. It runs only when preparing map data, never in visitors' browsers.

## Rebuild data

Download the country GeoJSON into `.writer/map-source/countries.geojson`; unzip the province shapefile into `.writer/map-source/provinces/`. These raw sources are private build caches, not deployed.

```
npx --yes mapshaper@0.6.113 .writer/map-source/countries.geojson -simplify 15% keep-shapes -o .writer/map-source/world-small.geojson format=geojson precision=0.001
npx --yes mapshaper@0.6.113 .writer/map-source/provinces/ne_10m_admin_1_states_provinces.shp -simplify 5% keep-shapes -o .writer/map-source/adm1-small.geojson format=geojson precision=0.001
node scripts/prepare-map.mjs
npm run build:map
```

The preparation script strips unused attributes, rounds coordinates, adapts winding for D3, and splits provinces by country. Only `world.geojson` loads initially; selecting a country fetches its ADM1 file once. Antarctica is omitted from the travel selector. Areas without province data display an explicit message; no administrative boundaries are invented.
