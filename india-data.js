/**
 * GharPin Built-in India Map Gazetteer & Live Data Services
 * ---------------------------------------------------------------------------
 * 1. Offline India States, UTs, Major Cities & Landmarks (instant search even offline)
 * 2. Official India Post PIN Code Lookup (api.postalpincode.in)
 * 3. Nearby Landmarks Finder (OpenStreetMap Overpass API)
 */
(function (global) {
  'use strict';

  // Format: [name, state/UT, lat, lon, samplePin, type]
  const INDIA_PLACES = [
    // Major metros & capitals
    ['New Delhi (Dak Bhawan)', 'Delhi', 28.622788, 77.213033, '110001', 'HQ'],
    ['Connaught Place', 'Delhi', 28.631451, 77.216667, '110001', 'City'],
    ['Noida', 'Uttar Pradesh', 28.535516, 77.391026, '201301', 'City'],
    ['Gurugram', 'Haryana', 28.459497, 77.026638, '122001', 'City'],
    ['Faridabad', 'Haryana', 28.408912, 77.317789, '121001', 'City'],
    ['Ghaziabad', 'Uttar Pradesh', 28.669157, 77.453758, '201001', 'City'],
    ['Mumbai (Gateway of India)', 'Maharashtra', 18.922000, 72.834654, '400001', 'Metro'],
    ['Thane', 'Maharashtra', 19.218331, 72.978090, '400601', 'City'],
    ['Navi Mumbai', 'Maharashtra', 19.033049, 73.029662, '400703', 'City'],
    ['Pune', 'Maharashtra', 18.520430, 73.856744, '411001', 'Metro'],
    ['Nagpur', 'Maharashtra', 21.145800, 79.088155, '440001', 'City'],
    ['Nashik', 'Maharashtra', 19.997453, 73.789802, '422001', 'City'],
    ['Chhatrapati Sambhajinagar', 'Maharashtra', 19.876165, 75.343314, '431001', 'City'],
    ['Bengaluru (MG Road)', 'Karnataka', 12.971599, 77.594566, '560001', 'Metro'],
    ['Mysuru', 'Karnataka', 12.295810, 76.639381, '570001', 'City'],
    ['Mangaluru', 'Karnataka', 12.914142, 74.855957, '575001', 'City'],
    ['Hubballi', 'Karnataka', 15.364708, 75.123955, '580020', 'City'],
    ['Belagavi', 'Karnataka', 15.849695, 74.497674, '590001', 'City'],
    ['Chennai', 'Tamil Nadu', 13.082680, 80.270718, '600001', 'Metro'],
    ['Coimbatore', 'Tamil Nadu', 11.016844, 76.955832, '641001', 'City'],
    ['Madurai', 'Tamil Nadu', 9.925201, 78.119775, '625001', 'City'],
    ['Tiruchirappalli', 'Tamil Nadu', 10.790483, 78.704673, '620001', 'City'],
    ['Salem', 'Tamil Nadu', 11.664325, 78.146014, '636001', 'City'],
    ['Hyderabad (Charminar)', 'Telangana', 17.361564, 78.474665, '500002', 'Metro'],
    ['Warangal', 'Telangana', 17.968901, 79.594054, '506002', 'City'],
    ['Nizamabad', 'Telangana', 18.672505, 78.094089, '503001', 'City'],
    ['Visakhapatnam', 'Andhra Pradesh', 17.686816, 83.218482, '530001', 'City'],
    ['Vijayawada', 'Andhra Pradesh', 16.506174, 80.648015, '520001', 'City'],
    ['Tirupati', 'Andhra Pradesh', 13.628756, 79.419179, '517501', 'City'],
    ['Amaravati', 'Andhra Pradesh', 16.513099, 80.516452, '522020', 'Capital'],
    ['Guntur', 'Andhra Pradesh', 16.306652, 80.436540, '522002', 'City'],
    ['Kochi (Ernakulam)', 'Kerala', 9.931233, 76.267304, '682011', 'City'],
    ['Thiruvananthapuram', 'Kerala', 8.524139, 76.936638, '695001', 'Capital'],
    ['Kozhikode', 'Kerala', 11.258753, 75.780410, '673001', 'City'],
    ['Thrissur', 'Kerala', 10.527642, 76.214435, '680001', 'City'],
    ['Kollam', 'Kerala', 8.893212, 76.614140, '691001', 'City'],
    ['Kannur', 'Kerala', 11.874477, 75.370366, '670001', 'City'],
    ['Kottayam', 'Kerala', 9.591567, 76.522153, '686001', 'City'],
    ['Kolkata', 'West Bengal', 22.572646, 88.363895, '700001', 'Metro'],
    ['Howrah', 'West Bengal', 22.595770, 88.263639, '711101', 'City'],
    ['Siliguri', 'West Bengal', 26.727101, 88.395286, '734001', 'City'],
    ['Durgapur', 'West Bengal', 23.520444, 87.311923, '713201', 'City'],
    ['Darjeeling', 'West Bengal', 27.036007, 88.262675, '734101', 'Town'],
    ['Ahmedabad', 'Gujarat', 23.022505, 72.571362, '380001', 'Metro'],
    ['Surat', 'Gujarat', 21.170240, 72.831061, '395003', 'City'],
    ['Vadodara', 'Gujarat', 22.307159, 73.181219, '390001', 'City'],
    ['Rajkot', 'Gujarat', 22.303894, 70.802160, '360001', 'City'],
    ['Gandhinagar', 'Gujarat', 23.215635, 72.636941, '382010', 'Capital'],
    ['Jaipur', 'Rajasthan', 26.912434, 75.787271, '302001', 'Capital'],
    ['Jodhpur', 'Rajasthan', 26.238947, 73.024309, '342001', 'City'],
    ['Udaipur', 'Rajasthan', 24.585445, 73.712479, '313001', 'City'],
    ['Kota', 'Rajasthan', 25.213816, 75.864753, '324001', 'City'],
    ['Ajmer', 'Rajasthan', 26.449895, 74.639916, '305001', 'City'],
    ['Bikaner', 'Rajasthan', 28.022935, 73.311916, '334001', 'City'],
    ['Lucknow', 'Uttar Pradesh', 26.846694, 80.946166, '226001', 'Capital'],
    ['Kanpur', 'Uttar Pradesh', 26.449923, 80.331874, '208001', 'City'],
    ['Varanasi', 'Uttar Pradesh', 25.317645, 82.973914, '221001', 'City'],
    ['Agra (Taj Mahal)', 'Uttar Pradesh', 27.175145, 78.042142, '282001', 'Landmark'],
    ['Prayagraj', 'Uttar Pradesh', 25.435801, 81.846311, '211001', 'City'],
    ['Meerut', 'Uttar Pradesh', 28.984462, 77.706414, '250001', 'City'],
    ['Gorakhpur', 'Uttar Pradesh', 26.760555, 83.373168, '273001', 'City'],
    ['Ayodhya', 'Uttar Pradesh', 26.792161, 82.199795, '224123', 'Town'],
    ['Bhopal', 'Madhya Pradesh', 23.259933, 77.412615, '462001', 'Capital'],
    ['Indore', 'Madhya Pradesh', 22.719569, 75.857726, '452001', 'City'],
    ['Jabalpur', 'Madhya Pradesh', 23.181467, 79.986407, '482001', 'City'],
    ['Gwalior', 'Madhya Pradesh', 26.218287, 78.182831, '474001', 'City'],
    ['Ujjain', 'Madhya Pradesh', 23.176467, 75.788516, '456001', 'City'],
    ['Patna', 'Bihar', 25.594095, 85.137565, '800001', 'Capital'],
    ['Gaya', 'Bihar', 24.791396, 85.000234, '823001', 'City'],
    ['Darbhanga', 'Bihar', 26.154204, 85.891845, '846004', 'City'],
    ['Muzaffarpur', 'Bihar', 26.119661, 85.390982, '842001', 'City'],
    ['Ranchi', 'Jharkhand', 23.344100, 85.309562, '834001', 'Capital'],
    ['Jamshedpur', 'Jharkhand', 22.804566, 86.202875, '831001', 'City'],
    ['Dhanbad', 'Jharkhand', 23.795653, 86.430386, '826001', 'City'],
    ['Bhubaneswar', 'Odisha', 20.296059, 85.824540, '751001', 'Capital'],
    ['Cuttack', 'Odisha', 20.462521, 85.882989, '753001', 'City'],
    ['Puri', 'Odisha', 19.813482, 85.831236, '752001', 'Town'],
    ['Raipur', 'Chhattisgarh', 21.251384, 81.629641, '492001', 'Capital'],
    ['Bilaspur', 'Chhattisgarh', 22.079655, 82.140915, '495001', 'City'],
    ['Chandigarh', 'Chandigarh', 30.733315, 76.779418, '160017', 'UT'],
    ['Amritsar', 'Punjab', 31.633979, 74.872264, '143001', 'City'],
    ['Ludhiana', 'Punjab', 30.900965, 75.857276, '141001', 'City'],
    ['Jalandhar', 'Punjab', 31.326015, 75.576183, '144001', 'City'],
    ['Shimla', 'Himachal Pradesh', 31.104814, 77.173403, '171001', 'Capital'],
    ['Dharamshala', 'Himachal Pradesh', 32.219042, 76.323404, '176215', 'Town'],
    ['Dehradun', 'Uttarakhand', 30.316495, 78.032192, '248001', 'Capital'],
    ['Haridwar', 'Uttarakhand', 29.945690, 78.164248, '249401', 'City'],
    ['Srinagar', 'Jammu & Kashmir', 34.083671, 74.797282, '190001', 'Capital'],
    ['Jammu', 'Jammu & Kashmir', 32.726602, 74.857026, '180001', 'Capital'],
    ['Leh', 'Ladakh', 34.152586, 77.577050, '194101', 'UT'],
    ['Panaji', 'Goa', 15.490930, 73.827850, '403001', 'Capital'],
    ['Margao', 'Goa', 15.283219, 73.986191, '403601', 'Town'],
    ['Guwahati', 'Assam', 26.144517, 91.736237, '781001', 'City'],
    ['Dispur', 'Assam', 26.143316, 91.789795, '781005', 'Capital'],
    ['Shillong', 'Meghalaya', 25.578773, 91.893254, '793001', 'Capital'],
    ['Imphal', 'Manipur', 24.817011, 93.936844, '795001', 'Capital'],
    ['Aizawl', 'Mizoram', 23.727107, 92.717639, '796001', 'Capital'],
    ['Kohima', 'Nagaland', 25.675096, 94.108610, '797001', 'Capital'],
    ['Agartala', 'Tripura', 23.831457, 91.286778, '799001', 'Capital'],
    ['Itanagar', 'Arunachal Pradesh', 27.084368, 93.605316, '791111', 'Capital'],
    ['Gangtok', 'Sikkim', 27.338936, 88.606504, '737101', 'Capital'],
    ['Puducherry', 'Puducherry', 11.941591, 79.808313, '605001', 'UT'],
    ['Port Blair (Sri Vijaya Puram)', 'Andaman & Nicobar', 11.623377, 92.726483, '744101', 'UT'],
    ['Kavaratti', 'Lakshadweep', 10.559320, 72.635813, '682555', 'UT'],
    ['Daman', 'Dadra & Nagar Haveli and Daman & Diu', 20.397374, 72.832800, '396210', 'UT'],
    ['Silvassa', 'Dadra & Nagar Haveli and Daman & Diu', 20.273923, 72.996365, '396230', 'UT']
  ];

  // Simplified outline of India's approximate land extent for reference overlay
  function searchOfflinePlaces(query) {
    if (!query) return [];
    const q = query.trim().toLowerCase();
    return INDIA_PLACES.filter(([name, state, , , pin]) =>
      name.toLowerCase().includes(q) ||
      state.toLowerCase().includes(q) ||
      pin.startsWith(q)
    ).slice(0, 8).map(([name, state, lat, lon, pin, type]) => ({
      name,
      state,
      lat,
      lon,
      pin,
      type,
      displayName: `${name}, ${state} (${pin})`
    }));
  }

  /**
   * Look up official India Post post-office names for any 6-digit PIN code.
   */
  async function lookupIndianPinCode(pin) {
    const clean = String(pin || '').replace(/\D/g, '');
    if (clean.length !== 6) return null;
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data) || !data[0] || data[0].Status !== 'Success') return null;
      return data[0].PostOffice || [];
    } catch {
      return null;
    }
  }

  /**
   * Fetch nearby real landmarks around (lat, lon) using fast direct OSM v0.6 API.
   * (Replaces overloaded Overpass mirrors that frequently return 502/504.)
   */
  async function fetchNearbyLandmarks(lat, lon, radiusMeters = 350) {
    const dLat = Math.min(radiusMeters / 111320, 0.004);
    const dLon = Math.min(radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180)), 0.004);
    const bbox = `${(lon - dLon).toFixed(6)},${(lat - dLat).toFixed(6)},${(lon + dLon).toFixed(6)},${(lat + dLat).toFixed(6)}`;

    const iconMap = {
      place_of_worship: '🛕',
      school: '🏫',
      college: '🎓',
      hospital: '🏥',
      clinic: '🏥',
      pharmacy: '💊',
      post_office: '📮',
      bank: '🏦',
      atm: '🏧',
      fuel: '⛽',
      bus_station: '🚌',
      bus: '🚌',
      train: '🚉',
      police: '👮',
      restaurant: '🍽️'
    };

    try {
      const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        const nodes = json.elements || [];
        const landmarks = [];
        for (const el of nodes) {
          if (el.type !== 'node' || !el.tags) continue;
          const t = el.tags;
          const kind = t.amenity || (t.railway === 'station' ? 'train' : (t.highway === 'bus_stop' ? 'bus' : null));
          if (!kind || !iconMap[kind]) continue;
          landmarks.push({
            id: el.id,
            name: t.name || t['name:en'] || kind.replace(/_/g, ' '),
            kind: kind.replace(/_/g, ' '),
            icon: iconMap[kind] || '📍',
            lat: el.lat,
            lon: el.lon
          });
          if (landmarks.length >= 40) break;
        }
        return landmarks;
      }
    } catch {
      // fall through
    }
    return [];
  }

  /**
   * Ray-casting point-in-polygon check for matching a pin to its exact building footprint.
   */
  function pointInPolygon(lat, lon, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /**
   * Compute approximate polygon area in square meters using local equirectangular projection.
   */
  function polygonAreaSqMeters(ring) {
    if (!ring || ring.length < 3) return 0;
    const refLat = ring[0][0];
    const mLat = 111320;
    const mLon = 111320 * Math.cos((refLat * Math.PI) / 180);
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const [lat1, lon1] = ring[i];
      const [lat2, lon2] = ring[(i + 1) % ring.length];
      const x1 = lon1 * mLon, y1 = lat1 * mLat;
      const x2 = lon2 * mLon, y2 = lat2 * mLat;
      area += (x1 * y2 - x2 * y1);
    }
    return Math.abs(area) / 2;
  }

  /**
   * Fetch real building footprint outlines around (lat, lon) using fast direct
   * OpenStreetMap v0.6 map.json API (reliable HTTP 200, avoids Overpass 502/504).
   * Returns { matched: building|null, nearby: building[] } with exact shape & area.
   */
  async function fetchHouseFootprints(lat, lon, radiusMeters = 100) {
    const dLat = radiusMeters / 111320;
    const dLon = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
    const bbox = `${(lon - dLon).toFixed(6)},${(lat - dLat).toFixed(6)},${(lon + dLon).toFixed(6)},${(lat + dLat).toFixed(6)}`;

    try {
      const res = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const json = await res.json();
        const elements = json.elements || [];

        // Index all nodes by ID for fast polygon reconstruction
        const nodeMap = new Map();
        for (const el of elements) {
          if (el.type === 'node') {
            nodeMap.set(el.id, [el.lat, el.lon]);
          }
        }

        const buildings = [];
        for (const el of elements) {
          if (el.type !== 'way' || !el.tags || !el.tags.building || !Array.isArray(el.nodes)) continue;
          const coords = [];
          for (const nid of el.nodes) {
            const pt = nodeMap.get(nid);
            if (pt) coords.push(pt);
          }
          if (coords.length < 3) continue;

          // Remove duplicate closing point for clean area calc if present
          const first = coords[0];
          const last = coords[coords.length - 1];
          const ring = (first[0] === last[0] && first[1] === last[1]) ? coords.slice(0, -1) : coords;
          if (ring.length < 3) continue;

          const areaSqM = Math.round(polygonAreaSqMeters(ring));
          const areaSqFt = Math.round(areaSqM * 10.7639);
          const name = el.tags.name || el.tags['addr:housename'] || el.tags['addr:housenumber'] || '';
          const cLat = ring.reduce((s, p) => s + p[0], 0) / ring.length;
          const cLon = ring.reduce((s, p) => s + p[1], 0) / ring.length;
          const dy = (cLat - lat) * 111320;
          const dx = (cLon - lon) * 111320 * Math.cos((lat * Math.PI) / 180);
          buildings.push({
            id: el.id,
            name,
            buildingType: el.tags.building || 'house',
            coords: ring,
            areaSqM,
            areaSqFt,
            center: [cLat, cLon],
            distM: Math.sqrt(dx * dx + dy * dy)
          });
        }

        // Exact point-in-polygon match first, then closest within 24 meters
        let matched = buildings.find((b) => pointInPolygon(lat, lon, b.coords)) || null;
        if (!matched && buildings.length) {
          const sorted = buildings.slice().sort((a, b) => a.distM - b.distM);
          if (sorted[0].distM <= 24) matched = sorted[0];
        }
        return { matched, nearby: buildings };
      }
    } catch {
      // fall through
    }
    return { matched: null, nearby: [] };
  }

  global.IndiaMapData = {
    INDIA_PLACES,
    searchOfflinePlaces,
    lookupIndianPinCode,
    fetchNearbyLandmarks,
    fetchHouseFootprints,
    pointInPolygon,
    polygonAreaSqMeters
  };
})(typeof window !== 'undefined' ? window : globalThis);
