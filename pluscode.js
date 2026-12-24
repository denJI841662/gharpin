/**
 * Open Location Code (Google Plus Codes) Encoder
 * Based on the official Apache 2.0 specification by Google:
 * https://github.com/google/open-location-code
 *
 * Produces exact Plus Codes matching Google Maps (e.g. 7J3RJ79G+CQ9 / short: J79G+CQ9).
 * 100% offline, client-side, zero dependencies.
 */
(function (global) {
  'use strict';

  const CODE_ALPHABET = '23456789CFGHJMPQRVWX';
  const SEPARATOR = '+';
  const SEPARATOR_POSITION = 8;
  const PADDING_CHARACTER = '0';
  const PAIR_CODE_LENGTH = 10;
  const GRID_SIZE_DEGREES = 0.000125; // 1/8000 degree for 10-char pair code
  const GRID_ROWS = 5;
  const GRID_COLUMNS = 4;
  const ENCODING_BASE = 20;

  function clipLatitude(lat) {
    return Math.min(90, Math.max(-90, Number(lat)));
  }

  function normalizeLongitude(lon) {
    let l = Number(lon);
    while (l < -180) l += 360;
    while (l >= 180) l -= 360;
    return l;
  }

  /**
   * Encode (lat, lon) to an official Plus Code of length 11 (e.g. "7J3RJ79G+CQ9").
   * Length 11 matches Google Maps (~2.8 m × 3.5 m precision).
   */
  function encode(latitude, longitude, codeLength = 11) {
    let lat = clipLatitude(latitude);
    const lon = normalizeLongitude(longitude);

    // Adjust latitude if at North Pole
    if (lat === 90) {
      lat -= GRID_SIZE_DEGREES / Math.pow(GRID_ROWS, Math.max(codeLength - PAIR_CODE_LENGTH, 0));
    }

    // Exact official integer grid algorithm (Open Location Code v1)
    //   lat precision for length 11: 1 / (8000 * 5) = 1 / 40000 deg
    //   lon precision for length 11: 1 / (8000 * 4) = 1 / 32000 deg
    const latRes = 8000 * (codeLength >= 11 ? GRID_ROWS : 1);
    const lonRes = 8000 * (codeLength >= 11 ? GRID_COLUMNS : 1);

    let latInt = Math.floor((lat + 90) * latRes + 1e-9);
    let lonInt = Math.floor((lon + 180) * lonRes + 1e-9);
    if (latInt >= 180 * latRes) latInt = 180 * latRes - 1;
    if (lonInt >= 360 * lonRes) lonInt = 0;

    let code = '';

    // 1 grid refinement step (11th char)
    if (codeLength >= 11) {
      const latDigit = latInt % GRID_ROWS;
      const lonDigit = lonInt % GRID_COLUMNS;
      const ndx = latDigit * GRID_COLUMNS + lonDigit;
      code = CODE_ALPHABET.charAt(ndx) + code;
      latInt = Math.floor(latInt / GRID_ROWS);
      lonInt = Math.floor(lonInt / GRID_COLUMNS);
    }

    // 5 pair steps (chars 1..10)
    for (let i = 0; i < PAIR_CODE_LENGTH / 2; i++) {
      const lonDigit = lonInt % ENCODING_BASE;
      const latDigit = latInt % ENCODING_BASE;
      code = CODE_ALPHABET.charAt(latDigit) + CODE_ALPHABET.charAt(lonDigit) + code;
      latInt = Math.floor(latInt / ENCODING_BASE);
      lonInt = Math.floor(lonInt / ENCODING_BASE);
      if (i === 0) {
        code = SEPARATOR + code;
      }
    }

    return code;
  }

  /**
   * Short code matching Google Maps display (drops first 4 area characters).
   * e.g. "7J3RJ79G+CQ9" -> "J79G+CQ9"
   */
  function toShortCode(fullCode) {
    if (!fullCode || typeof fullCode !== 'string') return '';
    return fullCode.length > 4 ? fullCode.slice(4) : fullCode;
  }

  /**
   * Format a house's Google-Maps-style Plus Code address: "J79G+CQ9 Nenmeni, Kerala"
   */
  function formatPlusAddress(lat, lon, localityText) {
    const full = encode(lat, lon, 11);
    const short = toShortCode(full);
    const place = String(localityText || '').trim();
    return {
      full,
      short,
      display: place ? `${short} ${place}` : full
    };
  }

  global.PlusCodeEngine = {
    encode,
    toShortCode,
    formatPlusAddress
  };
})(typeof window !== 'undefined' ? window : globalThis);
