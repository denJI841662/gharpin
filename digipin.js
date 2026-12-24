/**
 * Official India Post DIGIPIN Engine
 * ---------------------------------------------------------------------------
 * Implements the open-source Digital Postal Index Number (DIGIPIN) grid
 * specification developed by the Department of Posts (Government of India)
 * in collaboration with IIT Hyderabad and NRSC / ISRO.
 *
 * Source spec: https://github.com/INDIAPOST-gov/digipin
 * Bounding Box: Latitude 2.5°N – 38.5°N, Longitude 63.5°E – 99.5°E
 * Grid: 4×4 recursive subdivision × 10 levels (~3.8 m × 3.8 m at level 10)
 * Alphabet: 2, 3, 4, 5, 6, 7, 8, 9, C, F, J, K, L, M, P, T
 *
 * 100% client-side — coordinates never leave the user's device.
 */

(function (global) {
  'use strict';

  const DIGIPIN_GRID = [
    ['F', 'C', '9', '8'],
    ['J', '3', '2', '7'],
    ['K', '4', '5', '6'],
    ['L', 'M', 'P', 'T']
  ];

  const BOUNDS = {
    minLat: 2.5,
    maxLat: 38.5,
    minLon: 63.5,
    maxLon: 99.5
  };

  const VALID_CHARS = new Set([
    '2', '3', '4', '5', '6', '7', '8', '9',
    'C', 'F', 'J', 'K', 'L', 'M', 'P', 'T'
  ]);

  /**
   * Remove spaces/hyphens and uppercase a DIGIPIN input string.
   */
  function normalizeDigiPin(input) {
    if (typeof input !== 'string') return '';
    return input.toUpperCase().replace(/[\s\-_]+/g, '');
  }

  /**
   * Format a 10-char DIGIPIN into readable grouped form (e.g. 39J-49L-L8T4).
   */
  function formatDigiPin(input, separator = '-') {
    const clean = normalizeDigiPin(input);
    if (clean.length !== 10) return clean;
    return `${clean.slice(0, 3)}${separator}${clean.slice(3, 6)}${separator}${clean.slice(6, 10)}`;
  }

  /**
   * Validate a DIGIPIN string.
   */
  function isValidDigiPin(input) {
    const clean = normalizeDigiPin(input);
    if (clean.length !== 10) return false;
    for (let i = 0; i < 10; i++) {
      if (!VALID_CHARS.has(clean[i])) return false;
    }
    return true;
  }

  /**
   * Check whether coordinates fall within India's official DIGIPIN bounding box.
   */
  function isWithinBounds(lat, lon) {
    return (
      typeof lat === 'number' &&
      typeof lon === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= BOUNDS.minLat &&
      lat <= BOUNDS.maxLat &&
      lon >= BOUNDS.minLon &&
      lon <= BOUNDS.maxLon
    );
  }

  /**
   * Encode latitude & longitude into an official 10-character DIGIPIN.
   * Returns canonical formatted string "XXX-XXX-XXXX" (or raw if formatted=false).
   */
  function getDigiPin(lat, lon, formatted = true) {
    const latNum = Number(lat);
    const lonNum = Number(lon);

    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
      throw new Error('Please provide valid numeric latitude and longitude.');
    }
    if (latNum < BOUNDS.minLat || latNum > BOUNDS.maxLat) {
      throw new Error('Latitude is outside India’s DIGIPIN coverage (2.5°N to 38.5°N).');
    }
    if (lonNum < BOUNDS.minLon || lonNum > BOUNDS.maxLon) {
      throw new Error('Longitude is outside India’s DIGIPIN coverage (63.5°E to 99.5°E).');
    }

    let minLat = BOUNDS.minLat;
    let maxLat = BOUNDS.maxLat;
    let minLon = BOUNDS.minLon;
    let maxLon = BOUNDS.maxLon;

    let digiPin = '';

    for (let level = 1; level <= 10; level++) {
      const latDiv = (maxLat - minLat) / 4;
      const lonDiv = (maxLon - minLon) / 4;

      let row = 3 - Math.floor((latNum - minLat) / latDiv);
      let col = Math.floor((lonNum - minLon) / lonDiv);

      row = Math.max(0, Math.min(row, 3));
      col = Math.max(0, Math.min(col, 3));

      digiPin += DIGIPIN_GRID[row][col];

      // Update bounds for the next subdivision
      maxLat = minLat + latDiv * (4 - row);
      minLat = minLat + latDiv * (3 - row);
      minLon = minLon + lonDiv * col;
      maxLon = minLon + lonDiv;
    }

    return formatted ? formatDigiPin(digiPin, '-') : digiPin;
  }

  /**
   * Decode a 10-character DIGIPIN back to its center coordinates and exact
   * bounding cell polygon (~3.8 m × 3.8 m).
   */
  function getLatLngFromDigiPin(input) {
    const pin = normalizeDigiPin(input);
    if (pin.length !== 10) {
      throw new Error('A DIGIPIN must be exactly 10 characters (for example: 39J-49L-L8T4).');
    }

    let minLat = BOUNDS.minLat;
    let maxLat = BOUNDS.maxLat;
    let minLon = BOUNDS.minLon;
    let maxLon = BOUNDS.maxLon;

    for (let i = 0; i < 10; i++) {
      const char = pin[i];
      let ri = -1;
      let ci = -1;

      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (DIGIPIN_GRID[r][c] === char) {
            ri = r;
            ci = c;
            break;
          }
        }
        if (ri !== -1) break;
      }

      if (ri === -1) {
        throw new Error(
          `Invalid character "${char}" in DIGIPIN. Allowed characters: 2-9 and C, F, J, K, L, M, P, T.`
        );
      }

      const latDiv = (maxLat - minLat) / 4;
      const lonDiv = (maxLon - minLon) / 4;

      const lat1 = maxLat - latDiv * (ri + 1);
      const lat2 = maxLat - latDiv * ri;
      const lon1 = minLon + lonDiv * ci;
      const lon2 = minLon + lonDiv * (ci + 1);

      minLat = lat1;
      maxLat = lat2;
      minLon = lon1;
      maxLon = lon2;
    }

    const lat = (minLat + maxLat) / 2;
    const lon = (minLon + maxLon) / 2;

    // Approximate physical cell dimensions in meters
    const metersPerDegLat = 111320;
    const metersPerDegLon = metersPerDegLat * Math.cos((lat * Math.PI) / 180);
    const heightMeters = (maxLat - minLat) * metersPerDegLat;
    const widthMeters = (maxLon - minLon) * metersPerDegLon;

    return {
      digiPin: formatDigiPin(pin, '-'),
      raw: pin,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lon.toFixed(6)),
      bounds: { minLat, maxLat, minLon, maxLon },
      cellSizeMeters: {
        width: Number(widthMeters.toFixed(2)),
        height: Number(heightMeters.toFixed(2))
      }
    };
  }

  /**
   * Extract coordinates from common Google Maps URLs or "lat, lon" strings.
   */
  function parseLocationInput(text) {
    if (!text || typeof text !== 'string') return null;
    const trimmed = text.trim();

    // 1. Check if it's a valid DIGIPIN directly
    if (isValidDigiPin(trimmed)) {
      const decoded = getLatLngFromDigiPin(trimmed);
      return { type: 'digipin', lat: decoded.latitude, lon: decoded.longitude, digiPin: decoded.digiPin };
    }

    // 2. Check Google Maps @lat,lon pattern
    const atMatch = trimmed.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
    if (atMatch) {
      return { type: 'coords', lat: parseFloat(atMatch[1]), lon: parseFloat(atMatch[2]) };
    }

    // 3. Check ?q=lat,lon or ?ll=lat,lon or /place/lat,lon
    const qMatch = trimmed.match(/[?&/](?:q|ll|query|destination|place)[=/](-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
    if (qMatch) {
      return { type: 'coords', lat: parseFloat(qMatch[1]), lon: parseFloat(qMatch[2]) };
    }

    // 4. Check !3dlat!4dlon Google Maps embed/place URL
    const dMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    if (dMatch) {
      return { type: 'coords', lat: parseFloat(dMatch[1]), lon: parseFloat(dMatch[2]) };
    }

    // 5. Plain "lat, lon" or "lat lon"
    const plainMatch = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (plainMatch) {
      return { type: 'coords', lat: parseFloat(plainMatch[1]), lon: parseFloat(plainMatch[2]) };
    }

    return null;
  }

  /**
   * Generate a Google Open Location Code (Plus Code) fallback is optional;
   * here we provide a clean DIGIPIN + Google Maps direct link helper.
   */
  function getGoogleMapsUrl(lat, lon) {
    return `https://www.google.com/maps/search/?api=1&query=${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}`;
  }

  function getGoogleMapsDirectionsUrl(lat, lon) {
    return `https://www.google.com/maps/dir/?api=1&destination=${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}`;
  }

  const DigiPinEngine = {
    DIGIPIN_GRID,
    BOUNDS,
    VALID_CHARS: Array.from(VALID_CHARS),
    normalizeDigiPin,
    formatDigiPin,
    isValidDigiPin,
    isWithinBounds,
    getDigiPin,
    getLatLngFromDigiPin,
    parseLocationInput,
    getGoogleMapsUrl,
    getGoogleMapsDirectionsUrl
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DigiPinEngine;
  } else {
    global.DigiPinEngine = DigiPinEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
