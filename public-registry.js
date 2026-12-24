/**
 * GharPin Public House Directory Client
 * ---------------------------------------------------------------------------
 * Enables 100% automated, zero-login publishing and nationwide search of
 * tagged houses (House Name + Official DIGIPIN + Gate Coordinates).
 *
 * - When a Supabase Project URL + Anon Key are configured (either below or in
 *   the in-app Registry Settings panel), all data syncs live across EVERY user
 *   and phone worldwide.
 * - Until configured, it falls back cleanly to a local preview registry
 *   (`localStorage`) so publishing, searching by House Name/DIGIPIN, updating,
 *   and deleting can all be tested right away with zero errors.
 */
(function (global) {
  'use strict';

  // Pre-connected live Supabase project (Mumbai / ap-south-1) — publishable key only, safe for client apps
  const DEFAULT_SUPABASE_URL = 'https://pmsjrckssmmvuuhojdix.supabase.co';
  const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_pcXIEvZ0vpWKRVYq71v_iQ_LnFX6IGd';

  const CONFIG_KEY = 'gharpin_registry_config_v1';
  const TOKENS_KEY = 'gharpin_device_edit_tokens_v1';
  const LOCAL_REGISTRY_KEY = 'gharpin_local_public_registry_v1';

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
      return {
        url: (saved.url || DEFAULT_SUPABASE_URL || '').trim().replace(/\/+$/, ''),
        anonKey: (saved.anonKey || DEFAULT_SUPABASE_ANON_KEY || '').trim()
      };
    } catch {
      return { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_ANON_KEY };
    }
  }

  function saveConfig(url, anonKey) {
    const clean = {
      url: String(url || '').trim().replace(/\/+$/, ''),
      anonKey: String(anonKey || '').trim()
    };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
    return clean;
  }

  function isCloudConfigured() {
    const cfg = loadConfig();
    return Boolean(cfg.url && cfg.anonKey && /^https:\/\//i.test(cfg.url));
  }

  // Silent per-house edit token (so users never need to log in or sign up!)
  function getOrCreateEditToken(rawDigiPin) {
    let tokens = {};
    try {
      tokens = JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}');
    } catch {
      tokens = {};
    }
    if (!tokens[rawDigiPin]) {
      const arr = new Uint8Array(24);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(arr);
      } else {
        for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
      }
      tokens[rawDigiPin] = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
    }
    return tokens[rawDigiPin];
  }

  function hasOwnEditToken(rawDigiPin) {
    try {
      const tokens = JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}');
      return Boolean(tokens[rawDigiPin]);
    } catch {
      return false;
    }
  }

  function loadLocalRegistry() {
    try {
      const arr = JSON.parse(localStorage.getItem(LOCAL_REGISTRY_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveLocalRegistry(arr) {
    localStorage.setItem(LOCAL_REGISTRY_KEY, JSON.stringify(arr));
  }

  function supabaseHeaders(apiKey) {
    const headers = {
      'Content-Type': 'application/json',
      apikey: apiKey
    };
    // Only legacy JWT anon keys go in Authorization; modern sb_publishable_* keys use apikey only
    if (apiKey && !apiKey.startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    return headers;
  }

  /**
   * Automatically publish (or update) a house to the Public Directory — NO login required!
   */
  async function publishHouse(house) {
    const raw = DigiPinEngine.normalizeDigiPin(house.digiPin);
    if (!DigiPinEngine.isValidDigiPin(raw)) {
      throw new Error('Invalid DIGIPIN. Please select a valid gate location first.');
    }
    if (!house.houseName || house.houseName.trim().length < 2) {
      throw new Error('Please enter a House Name (at least 2 characters) before publishing.');
    }

    const editToken = getOrCreateEditToken(raw);
    const payload = {
      p_digipin: raw,
      p_digipin_formatted: DigiPinEngine.formatDigiPin(raw, '-'),
      p_house_name: house.houseName.trim(),
      p_door_no: (house.doorNo || '').trim(),
      p_street: (house.street || '').trim(),
      p_city: (house.city || '').trim(),
      p_pincode: (house.pincode || '').trim(),
      p_note: (house.note || '').trim(),
      p_lat: Number(house.lat),
      p_lon: Number(house.lon),
      p_edit_token: editToken
    };

    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const res = await fetch(`${cfg.url}/rest/v1/rpc/publish_house`, {
        method: 'POST',
        headers: supabaseHeaders(cfg.anonKey),
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      if (!res.ok) {
        let msg = 'Could not publish to cloud registry.';
        try {
          const parsed = JSON.parse(text);
          msg = parsed.message || parsed.error || msg;
        } catch {
          if (text) msg = text;
        }
        throw new Error(msg);
      }
      const data = JSON.parse(text);
      return { mode: 'cloud', action: data.action || 'published', house: data.house };
    }

    // Local preview fallback (same behavior, ready for Supabase connection)
    const list = loadLocalRegistry();
    const record = {
      digipin: raw,
      digipin_formatted: payload.p_digipin_formatted,
      house_name: payload.p_house_name,
      door_no: payload.p_door_no,
      street: payload.p_street,
      city: payload.p_city,
      pincode: payload.p_pincode,
      note: payload.p_note,
      lat: payload.p_lat,
      lon: payload.p_lon,
      updated_at: new Date().toISOString()
    };
    const idx = list.findIndex((item) => item.digipin === raw);
    let action = 'published';
    if (idx >= 0) {
      list[idx] = record;
      action = 'updated';
    } else {
      list.unshift(record);
    }
    saveLocalRegistry(list);
    return { mode: 'local', action, house: record };
  }

  /**
   * Look up a single house by DIGIPIN from the Public Directory.
   */
  async function findByDigiPin(inputPin) {
    const raw = DigiPinEngine.normalizeDigiPin(inputPin);
    if (!DigiPinEngine.isValidDigiPin(raw)) return null;

    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const url = `${cfg.url}/rest/v1/public_houses_view?digipin=eq.${encodeURIComponent(raw)}&limit=1`;
      const res = await fetch(url, { headers: supabaseHeaders(cfg.anonKey) });
      if (!res.ok) return null;
      const rows = await res.json();
      return Array.isArray(rows) && rows.length ? rows[0] : null;
    }

    return loadLocalRegistry().find((h) => h.digipin === raw) || null;
  }

  /**
   * Search the Public Directory by House Name, City, Street, PIN code, or DIGIPIN.
   */
  async function searchPublicHouses(query) {
    const q = String(query || '').trim();
    if (!q) return { mode: isCloudConfigured() ? 'cloud' : 'local', results: [] };

    const maybePin = DigiPinEngine.normalizeDigiPin(q);
    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const safe = encodeURIComponent(q.replace(/[,()*%]/g, ''));
      const safePin = encodeURIComponent(maybePin.replace(/[^0-9A-Z]/g, ''));
      const filters = [
        `house_name.ilike.*${safe}*`,
        `city.ilike.*${safe}*`,
        `street.ilike.*${safe}*`,
        /^\d{6}$/.test(q) ? `pincode.eq.${safe}` : null,
        safePin.length >= 3 ? `digipin.ilike.*${safePin}*` : null
      ].filter(Boolean).join(',');

      const url = `${cfg.url}/rest/v1/public_houses_view?or=(${filters})&order=updated_at.desc&limit=20`;
      const res = await fetch(url, { headers: supabaseHeaders(cfg.anonKey) });
      if (!res.ok) throw new Error('Could not search public directory.');
      const rows = await res.json();
      return { mode: 'cloud', results: Array.isArray(rows) ? rows : [] };
    }

    const ql = q.toLowerCase();
    const results = loadLocalRegistry().filter((h) =>
      (h.house_name || '').toLowerCase().includes(ql) ||
      (h.city || '').toLowerCase().includes(ql) ||
      (h.street || '').toLowerCase().includes(ql) ||
      (h.pincode || '').includes(ql) ||
      (h.digipin || '').toLowerCase().includes(maybePin.toLowerCase())
    );
    return { mode: 'local', results };
  }

  /**
   * Remove a house published from this device (uses silent device edit token).
   */
  async function deleteHouse(inputPin) {
    const raw = DigiPinEngine.normalizeDigiPin(inputPin);
    if (!hasOwnEditToken(raw)) {
      throw new Error('Only the device that originally published this house can remove it.');
    }
    const token = getOrCreateEditToken(raw);

    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const res = await fetch(`${cfg.url}/rest/v1/rpc/delete_house`, {
        method: 'POST',
        headers: supabaseHeaders(cfg.anonKey),
        body: JSON.stringify({ p_digipin: raw, p_edit_token: token })
      });
      if (!res.ok) throw new Error('Could not remove house from public registry.');
      return await res.json();
    }

    saveLocalRegistry(loadLocalRegistry().filter((h) => h.digipin !== raw));
    return true;
  }

  /**
   * Neighbor Verification: confirm a published house pin is accurate (1 vote per device).
   */
  async function verifyHouse(inputPin) {
    const raw = DigiPinEngine.normalizeDigiPin(inputPin);
    if (!DigiPinEngine.isValidDigiPin(raw)) throw new Error('Invalid DIGIPIN.');
    const token = getOrCreateEditToken(`verify_${raw}`);
    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const res = await fetch(`${cfg.url}/rest/v1/rpc/verify_house`, {
        method: 'POST',
        headers: supabaseHeaders(cfg.anonKey),
        body: JSON.stringify({ p_digipin: raw, p_verifier_token: token })
      });
      if (!res.ok) throw new Error('Could not verify house right now.');
      return await res.json();
    }
    return { verified: true, already_verified: false, verification_count: 1 };
  }

  /**
   * Report a wrong or spam pin (1 report per device).
   */
  async function reportHouse(inputPin, reason = 'Incorrect pin') {
    const raw = DigiPinEngine.normalizeDigiPin(inputPin);
    if (!DigiPinEngine.isValidDigiPin(raw)) throw new Error('Invalid DIGIPIN.');
    const token = getOrCreateEditToken(`report_${raw}`);
    if (isCloudConfigured()) {
      const cfg = loadConfig();
      const res = await fetch(`${cfg.url}/rest/v1/rpc/report_house`, {
        method: 'POST',
        headers: supabaseHeaders(cfg.anonKey),
        body: JSON.stringify({ p_digipin: raw, p_reporter_token: token, p_reason: String(reason || 'Incorrect pin').slice(0, 120) })
      });
      if (!res.ok) throw new Error('Could not report house right now.');
      return await res.json();
    }
    return { reported: true, already_reported: false, report_count: 1 };
  }

  async function testConnection() {
    if (!isCloudConfigured()) {
      throw new Error('Enter a valid HTTPS Supabase Project URL and anon key first.');
    }
    const cfg = loadConfig();
    const res = await fetch(`${cfg.url}/rest/v1/public_houses_view?select=digipin&limit=1`, {
      headers: supabaseHeaders(cfg.anonKey)
    });
    if (!res.ok) {
      throw new Error(`Connection failed (HTTP ${res.status}). Make sure you ran backend/supabase_schema.sql.`);
    }
    return true;
  }

  global.GharPinRegistry = {
    loadConfig,
    saveConfig,
    isCloudConfigured,
    hasOwnEditToken,
    publishHouse,
    findByDigiPin,
    searchPublicHouses,
    deleteHouse,
    verifyHouse,
    reportHouse,
    testConnection
  };
})(typeof window !== 'undefined' ? window : globalThis);
