/**
 * GharPin — Official DIGIPIN + House Name Tagging App
 * Zero-backend, privacy-first client-side application.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'gharpin_saved_houses_v1';
  const DEFAULT_LOCATION = { lat: 28.622788, lon: 77.213033 }; // Dak Bhawan, New Delhi

  // Rich Map Tile Layers — calibrated maxNativeZoom so high zoom NEVER shows "Map data not yet available"
  const TILE_GOOGLE_HYBRID = 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
  const TILE_SATELLITE_ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const TILE_ROADS_OVERLAY = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}';
  const TILE_PLACES_OVERLAY = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
  const TILE_STREET_OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const TILE_TOPO = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
  const ATTR_GOOGLE = 'Map data &copy; Google';
  const ATTR_SAT = 'Imagery &copy; Esri, Maxar, Earthstar Geographics';
  const ATTR_STREET = '&copy; OpenStreetMap contributors';
  const ATTR_TOPO = '&copy; OpenTopoMap (CC-BY-SA)';

  // App State
  const state = {
    activeTab: 'tag',
    step: 1,
    lat: DEFAULT_LOCATION.lat,
    lon: DEFAULT_LOCATION.lon,
    digiPin: DigiPinEngine.getDigiPin(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon),
    bounds: null,
    editingId: null,
    isLockedExisting: false,
    userEditedStreet: false,
    userEditedCity: false,
    userEditedPincode: false,
    footprintSqM: 0,
    footprintSqFt: 0,
    customOutline: [],
    drawingRoof: false,
    houseName: '',
    doorNo: '',
    familyName: '',
    street: '',
    city: '',
    pincode: '',
    note: '',
    photoDataUrl: '',
    qrMode: 'maps', // 'maps' | 'card'
    plaqueTheme: 'navy', // 'navy' | 'brass' | 'minimal'
    sharedMode: false
  };

  // Map References
  let pickerMap = null;
  let pickerMarker = null;
  let pickerBox = null;
  let pickerAccuracyCircle = null;
  let pickerLayers = null;
  let landmarkLayerGroup = null;
  let footprintLayerGroup = null;
  let landmarksVisible = false;
  let footprintTimer = null;

  let lookupMap = null;
  let lookupMarker = null;
  let lookupBox = null;
  let lookupLayers = null;
  let currentLookupResult = null;

  // Neighborhood Dark-Navy Street-Number Grid State
  const GRID_CUSTOM_KEY = 'gharpin_grid_manual_blocks_v1';
  const GRID_STREET_KEY = 'gharpin_grid_street_name_v1';
  const GRID_CUSTOM_NUMS_KEY = 'gharpin_grid_custom_nums_v1';
  let gridMap = null;
  let gridLayerGroup = null;
  let gridBaseLayers = null;
  let gridBuildings = [];
  let gridCustomBlocks = [];
  let gridCustomNums = {}; // { rawDigiPinOrId: "14A" }
  let gridStreetName = '';
  let gridLabelMode = 'seq'; // 'seq' (1,2,3...) | 'number' (PCA even/odd) | 'digipin' | 'name'
  let gridAddMode = false;
  let gridSelectedId = null;
  let gridSelectedHouse = null;
  let gridRegistryByPin = new Map();

  let toastTimer = null;
  let reverseGeoTimer = null;

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function setStep1Status(type, htmlMessage) {
    const banner = $('step1Status');
    banner.className = `status-banner status-${type}`;
    banner.innerHTML = htmlMessage;
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg || 'Copied!');
    } catch {
      showToast('Could not copy automatically — please copy manually.');
    }
  }

  function createHouseMarkerIcon() {
    return L.divIcon({
      className: '',
      html: '<div class="ghar-marker-pin"><span>🏠</span></div>',
      iconSize: [38, 38],
      iconAnchor: [19, 38],
      popupAnchor: [0, -34]
    });
  }

  // ==================== STORAGE ====================
  function loadSavedHouses() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHousesList(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      updateSavedBadge();
      return true;
    } catch (err) {
      showToast('Storage full! Try removing the gate photo or old entries.');
      return false;
    }
  }

  function updateSavedBadge() {
    $('savedCountBadge').textContent = String(loadSavedHouses().length);
  }

  function getCurrentHouseObject() {
    return {
      id: state.editingId || `hp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      houseName: state.houseName.trim(),
      doorNo: state.doorNo.trim(),
      familyName: state.familyName.trim(),
      street: state.street.trim(),
      city: state.city.trim(),
      pincode: state.pincode.trim(),
      note: state.note.trim(),
      photoDataUrl: state.photoDataUrl || '',
      digiPin: state.digiPin,
      lat: Number(state.lat.toFixed(6)),
      lon: Number(state.lon.toFixed(6)),
      customOutline: Array.isArray(state.customOutline) ? state.customOutline : [],
      footprintSqM: state.footprintSqM || 0,
      footprintSqFt: state.footprintSqFt || 0,
      updatedAt: new Date().toISOString()
    };
  }

  const PUBLIC_SHARE_BASE_URL = 'https://denji841662.github.io/gharpin/';

  function buildShareUrl(house) {
    const isLocalHost = window.location.hostname === 'appassets.androidplatform.net' ||
      window.location.protocol === 'file:' ||
      !window.location.hostname;
    const base = isLocalHost
      ? PUBLIC_SHARE_BASE_URL
      : window.location.href.split('?')[0].split('#')[0];
    const params = new URLSearchParams();
    params.set('d', DigiPinEngine.normalizeDigiPin(house.digiPin));
    if (house.houseName) params.set('name', house.houseName);
    if (house.doorNo) params.set('door', house.doorNo);
    if (house.familyName) params.set('fam', house.familyName);
    if (house.street) params.set('st', house.street);
    if (house.city) params.set('city', house.city);
    if (house.pincode) params.set('pin', house.pincode);
    if (house.note) params.set('note', house.note);
    return `${base}?${params.toString()}`;
  }

  function formatFullAddressText(house) {
    const lines = [];
    if (house.houseName) lines.push(house.houseName);
    if (house.familyName) lines.push(house.familyName);
    const streetParts = [];
    if (house.doorNo) streetParts.push(house.doorNo);
    if (house.street) streetParts.push(house.street);
    if (streetParts.length) lines.push(streetParts.join(', '));
    const cityParts = [];
    if (house.city) cityParts.push(house.city);
    if (house.pincode) cityParts.push(house.pincode);
    if (cityParts.length) lines.push(cityParts.join(' - '));
    lines.push(`DIGIPIN: ${house.digiPin}`);
    if (house.note) lines.push(`Gate Note: ${house.note}`);
    lines.push(`Map: ${DigiPinEngine.getGoogleMapsUrl(house.lat, house.lon)}`);
    return lines.join('\n');
  }

  // ==================== TABS & STEPS ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    ['tag', 'grid', 'find', 'saved'].forEach((name) => {
      const sec = $(`tab-${name}`);
      if (sec) sec.classList.toggle('hidden', name !== tabName);
      const navBtn = document.querySelector(`.nav-btn[data-tab="${name}"]`);
      if (navBtn) navBtn.classList.toggle('active', name === tabName);
    });

    if (tabName === 'tag' && state.step === 1 && pickerMap) {
      setTimeout(() => pickerMap.invalidateSize(), 60);
    }
    if (tabName === 'grid') {
      initGridMap();
      setTimeout(() => {
        if (gridMap) {
          gridMap.invalidateSize();
          if (!gridBuildings.length) scanNeighborhoodGrid();
        }
      }, 80);
    }
    if (tabName === 'find') {
      initLookupMap();
      setTimeout(() => lookupMap && lookupMap.invalidateSize(), 60);
    }
    if (tabName === 'saved') {
      renderSavedList();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goToStep(stepNum) {
    if (state.isLockedExisting && stepNum === 1) {
      showToast('🔒 House number is locked. Tap "+ New House" to tag a different house.');
      return;
    }
    if (stepNum === 3 && !validateStep2()) return;

    state.step = stepNum;
    [1, 2, 3].forEach((n) => {
      const panel = $(`step-${n}`);
      if (panel) panel.classList.toggle('hidden', n !== stepNum);
      const el = $(`stepper${n}`);
      if (el) {
        el.classList.toggle('active', n === stepNum);
        el.classList.toggle('completed', n < stepNum);
      }
    });

    if (stepNum === 1 && pickerMap) {
      setTimeout(() => pickerMap.invalidateSize(), 60);
    }
    if (stepNum === 2) {
      syncFormFromState();
      updateLiveCardPreview();
      const lockBanner = $('houseLockBanner');
      if (lockBanner) lockBanner.classList.toggle('hidden', !state.isLockedExisting);
      const backBtn = $('btnBackToStep1');
      if (backBtn) backBtn.classList.toggle('hidden', state.isLockedExisting);
      const nextBtn = $('btnToStep3');
      if (nextBtn) {
        nextBtn.textContent = state.isLockedExisting
          ? 'Save House Name Change ✓'
          : tr('btnToStep3', 'Create My House Card ✓');
      }
    }
    if (stepNum === 3) {
      syncStateFromForm();
      renderFinalCard();
      renderPlaqueCanvas();
      // Completely automated: save locally AND register in live Supabase Public Directory (zero login!)
      autoSaveAndPublishHouse();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function createMapLayerBundle() {
    // 1. Hybrid (default): High-res satellite + road/village/landmark labels up to zoom 20 (upscales cleanly to 21)
    const hybrid = L.tileLayer(TILE_GOOGLE_HYBRID, {
      attribution: ATTR_GOOGLE,
      subdomains: ['0', '1', '2', '3'],
      maxNativeZoom: 20,
      maxZoom: 21
    });

    // 2. Street: Full OpenStreetMap roads, buildings, temples & village names (replaces sparse Carto tiles)
    const street = L.tileLayer(TILE_STREET_OSM, {
      attribution: ATTR_STREET,
      maxNativeZoom: 19,
      maxZoom: 21
    });

    // 3. Satellite (Esri): capped at maxNativeZoom 17 so Esri upscales smoothly instead of showing "Map data not yet available"
    const satBase = L.tileLayer(TILE_SATELLITE_ESRI, {
      attribution: ATTR_SAT,
      maxNativeZoom: 17,
      maxZoom: 21
    });
    const satRoads = L.tileLayer(TILE_ROADS_OVERLAY, { maxNativeZoom: 17, maxZoom: 21, opacity: 0.85 });
    const satPlaces = L.tileLayer(TILE_PLACES_OVERLAY, { maxNativeZoom: 17, maxZoom: 21, opacity: 0.9 });
    const satellite = L.layerGroup([satBase, satRoads, satPlaces]);

    // 4. Topo: OpenTopoMap elevation/terrain contours for rural & hilly areas
    const topo = L.tileLayer(TILE_TOPO, {
      attribution: ATTR_TOPO,
      maxNativeZoom: 17,
      maxZoom: 21
    });

    return { hybrid, street, satellite, topo };
  }

  function applyLayerMode(map, bundle, mode) {
    if (!map || !bundle) return;
    ['hybrid', 'street', 'satellite', 'topo'].forEach((k) => {
      if (bundle[k] && map.hasLayer(bundle[k])) map.removeLayer(bundle[k]);
    });
    if (bundle[mode]) bundle[mode].addTo(map);
  }

  // ==================== PICKER MAP (STEP 1) ====================
  function initPickerMap() {
    if (typeof L === 'undefined') {
      setStep1Status(
        'warn',
        '<span>⚠️</span><span>Map library could not load. You can still enter coordinates or paste a Google Maps link / DIGIPIN above!</span>'
      );
      return;
    }

    pickerMap = L.map('pickerMap', {
      zoomControl: true,
      maxZoom: 21
    }).setView([state.lat, state.lon], 17);

    L.control.scale({ imperial: false, maxWidth: 110 }).addTo(pickerMap);
    pickerLayers = createMapLayerBundle();
    applyLayerMode(pickerMap, pickerLayers, 'hybrid');

    landmarkLayerGroup = L.layerGroup().addTo(pickerMap);
    footprintLayerGroup = L.layerGroup().addTo(pickerMap);

    pickerMarker = L.marker([state.lat, state.lon], {
      draggable: true,
      icon: createHouseMarkerIcon()
    }).addTo(pickerMap);

    pickerMarker.on('dragend', () => {
      if (pickerAccuracyCircle) { pickerMap.removeLayer(pickerAccuracyCircle); pickerAccuracyCircle = null; }
      const pos = pickerMarker.getLatLng();
      updatePickedLocation(pos.lat, pos.lng, { pan: false, reverseGeocode: true });
    });

    pickerMap.on('click', (e) => {
      if (state.drawingRoof) {
        addRoofCorner(e.latlng.lat, e.latlng.lng);
        return;
      }
      if (state.isLockedExisting) return;
      if (pickerAccuracyCircle) { pickerMap.removeLayer(pickerAccuracyCircle); pickerAccuracyCircle = null; }
      updatePickedLocation(e.latlng.lat, e.latlng.lng, { pan: false, reverseGeocode: true });
    });

    updatePickedLocation(state.lat, state.lon, { pan: false, reverseGeocode: true });
  }

  function updatePickedLocation(lat, lon, opts = {}) {
    const { pan = true, zoom = null, reverseGeocode = false } = opts;
    if (!DigiPinEngine.isWithinBounds(lat, lon)) {
      setStep1Status(
        'error',
        '<span>⚠️</span><span>That spot is outside India’s official DIGIPIN coverage (2.5°N–38.5°N, 63.5°E–99.5°E). Please pick a spot inside India.</span>'
      );
      return false;
    }

    state.lat = Number(lat);
    state.lon = Number(lon);
    state.digiPin = DigiPinEngine.getDigiPin(state.lat, state.lon);
    const decoded = DigiPinEngine.getLatLngFromDigiPin(state.digiPin);
    state.bounds = decoded.bounds;

    // Update Google-style Plus Code + Town immediately
    if (window.PlusCodeEngine) {
      const pc = window.PlusCodeEngine.formatPlusAddress(state.lat, state.lon, state.city);
      state.plusCode = pc.full;
      state.plusCodeShort = pc.short;
      if ($('livePlusCode')) $('livePlusCode').textContent = pc.display;
    }

    if (pickerMarker) {
      pickerMarker.setLatLng([state.lat, state.lon]);
    }

    if (pickerMap && decoded.bounds) {
      const rectBounds = [
        [decoded.bounds.minLat, decoded.bounds.minLon],
        [decoded.bounds.maxLat, decoded.bounds.maxLon]
      ];
      if (pickerBox) {
        pickerBox.setBounds(rectBounds);
      } else {
        pickerBox = L.rectangle(rectBounds, {
          color: '#ff9933',
          weight: 2.5,
          fillColor: '#ff9933',
          fillOpacity: 0.24
        }).addTo(pickerMap);
      }

      if (pan) {
        pickerMap.setView([state.lat, state.lon], zoom || Math.min(Math.max(pickerMap.getZoom(), 17), 18));
      }
    }

    $('liveDigiPin').textContent = `DIGIPIN: ${state.digiPin}`;
    $('liveCoordsMeta').textContent =
      `${state.lat.toFixed(6)}, ${state.lon.toFixed(6)} · ~${decoded.cellSizeMeters.width}m × ${decoded.cellSizeMeters.height}m`;

    if (reverseGeocode) {
      scheduleReverseGeocode(state.lat, state.lon);
    }
    scheduleHouseFootprint(state.lat, state.lon);
    return true;
  }

  function renderCustomRoofOutline() {
    if (!footprintLayerGroup || !Array.isArray(state.customOutline) || !state.customOutline.length) return;
    footprintLayerGroup.clearLayers();
    state.customOutline.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 5,
        color: '#ffffff',
        weight: 2,
        fillColor: '#00e5ff',
        fillOpacity: 1
      }).addTo(footprintLayerGroup);
    });
    if (state.customOutline.length >= 2) {
      L.polygon(state.customOutline, {
        color: '#00e5ff',
        weight: 3,
        fillColor: '#00e5ff',
        fillOpacity: state.customOutline.length >= 3 ? 0.28 : 0.08
      }).addTo(footprintLayerGroup);
    }
    const fpEl = $('liveFootprintMeta');
    if (state.customOutline.length >= 3 && window.IndiaMapData) {
      const sqm = Math.round(window.IndiaMapData.polygonAreaSqMeters(state.customOutline));
      const sqft = Math.round(sqm * 10.7639);
      state.footprintSqM = sqm;
      state.footprintSqFt = sqft;
      if (fpEl) fpEl.textContent = `🏡 Custom house outline: ~${sqm} m² (~${sqft.toLocaleString()} sq ft)`;
      if ($('roofDrawHint')) $('roofDrawHint').textContent = `${state.customOutline.length} corners · ~${sqm} m² (~${sqft.toLocaleString()} sq ft)`;
    } else if ($('roofDrawHint')) {
      $('roofDrawHint').textContent = `${state.customOutline.length} corner(s) — tap at least ${3 - state.customOutline.length} more`;
    }
  }

  function addRoofCorner(lat, lon) {
    state.customOutline.push([Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
    renderCustomRoofOutline();
  }

  function toggleRoofDrawing(forceOff) {
    const btn = $('btnDrawRoof');
    const bar = $('roofDrawBar');
    state.drawingRoof = forceOff === true ? false : !state.drawingRoof;
    if (btn) btn.classList.toggle('active', state.drawingRoof);
    if (bar) bar.classList.toggle('hidden', !state.drawingRoof);
    if (state.drawingRoof) {
      if (pickerMap) pickerMap.getContainer().style.cursor = 'crosshair';
      showToast('Tap each corner of your house roof, then tap Done ✓');
      if (state.customOutline.length) renderCustomRoofOutline();
    } else {
      if (pickerMap) pickerMap.getContainer().style.cursor = '';
      if (state.customOutline.length >= 3) {
        renderCustomRoofOutline();
      } else {
        scheduleHouseFootprint(state.lat, state.lon);
      }
    }
  }

  function scheduleHouseFootprint(lat, lon) {
    // Preserve custom user-drawn roof polygon if present!
    if (Array.isArray(state.customOutline) && state.customOutline.length >= 3) {
      renderCustomRoofOutline();
      return;
    }
    const fpEl = $('liveFootprintMeta');
    if (fpEl) fpEl.textContent = '🏡 Checking house shape & size…';
    clearTimeout(footprintTimer);
    footprintTimer = setTimeout(async () => {
      if (!window.IndiaMapData || !window.IndiaMapData.fetchHouseFootprints || !pickerMap || !footprintLayerGroup) return;
      try {
        const { matched, nearby } = await window.IndiaMapData.fetchHouseFootprints(lat, lon, 100);
        footprintLayerGroup.clearLayers();

        nearby.forEach((b) => {
          if (matched && b.id === matched.id) return;
          const poly = L.polygon(b.coords, {
            color: '#ffffff',
            weight: 1.4,
            dashArray: '4 4',
            fillColor: '#ffffff',
            fillOpacity: 0.1
          }).addTo(footprintLayerGroup);
          poly.on('click', (ev) => {
            if (state.drawingRoof) { addRoofCorner(ev.latlng.lat, ev.latlng.lng); return; }
            if (state.isLockedExisting) return;
            updatePickedLocation(ev.latlng.lat, ev.latlng.lng, { pan: false, reverseGeocode: true });
          });
        });

        if (matched) {
          state.footprintSqM = matched.areaSqM;
          state.footprintSqFt = matched.areaSqFt;
          const matchPoly = L.polygon(matched.coords, {
            color: '#00e5ff',
            weight: 3,
            fillColor: '#00e5ff',
            fillOpacity: 0.28
          }).addTo(footprintLayerGroup);
          matchPoly.bindTooltip(
            `${matched.name ? `${matched.name} · ` : ''}~${matched.areaSqM} m² (${matched.areaSqFt.toLocaleString()} sq ft)`,
            { sticky: true }
          );
          if (fpEl) {
            fpEl.textContent = `🏡 House shape outlined: ~${matched.areaSqM} m² (~${matched.areaSqFt.toLocaleString()} sq ft)`;
          }
          if (matched.name && !state.houseName && !state.isLockedExisting && !/^\d+$/.test(matched.name)) {
            state.houseName = matched.name;
          }
        } else {
          state.footprintSqM = 0;
          state.footprintSqFt = 0;
          if (fpEl) fpEl.textContent = '🏡 Roof not mapped yet — tap "✏️ Outline Roof" to trace it';
        }
      } catch {
        if (fpEl) fpEl.textContent = '🏡 Tap "✏️ Outline Roof" to trace your exact house shape';
      }
    }, 450);
  }

  function updatePlusCodeDisplays() {
    if (!window.PlusCodeEngine) return;
    const locality = state.city || '';
    const pc = window.PlusCodeEngine.formatPlusAddress(state.lat, state.lon, locality);
    state.plusCode = pc.full;
    state.plusCodeShort = pc.short;
    if ($('livePlusCode')) $('livePlusCode').textContent = pc.display;
    if ($('finalPlusCode')) $('finalPlusCode').textContent = pc.display;
    if ($('previewPin')) $('previewPin').textContent = `${pc.short}  •  ${state.digiPin}`;
  }

  function switchPickerLayer(mode) {
    applyLayerMode(pickerMap, pickerLayers, mode);
    document.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.layer === mode);
    });
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  async function toggleNearbyLandmarks() {
    const btn = $('btnToggleLandmarks');
    if (!pickerMap || !landmarkLayerGroup || !window.IndiaMapData) return;

    if (landmarksVisible) {
      landmarkLayerGroup.clearLayers();
      landmarksVisible = false;
      btn.classList.remove('active');
      btn.textContent = '🏪 Nearby Landmarks';
      return;
    }

    btn.disabled = true;
    btn.textContent = '⏳ Loading…';
    try {
      const items = await window.IndiaMapData.fetchNearbyLandmarks(state.lat, state.lon, 800);
      landmarkLayerGroup.clearLayers();
      if (!items.length) {
        showToast('No mapped landmarks found within 800 m — try Street view.');
        landmarksVisible = false;
        btn.classList.remove('active');
        btn.textContent = '🏪 Nearby Landmarks';
      } else {
        items.forEach((lm) => {
          const dist = distanceMeters(state.lat, state.lon, lm.lat, lm.lon);
          const icon = L.divIcon({
            className: '',
            html: `<div class="landmark-pin" title="${escapeHtml(lm.name)}">${lm.icon}</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });
          const marker = L.marker([lm.lat, lm.lon], { icon }).addTo(landmarkLayerGroup);
          marker.bindPopup(
            `<strong>${lm.icon} ${escapeHtml(lm.name)}</strong><br/>` +
            `<span style="font-size:0.8em;color:#526273;">${escapeHtml(lm.kind)} · ~${dist} m away</span>`
          );
        });
        landmarksVisible = true;
        btn.classList.add('active');
        btn.textContent = `✓ ${items.length} Landmarks`;
        showToast(`Loaded ${items.length} nearby landmarks on the map!`);
      }
    } catch {
      showToast('Could not load landmarks right now (check internet).');
      btn.textContent = '🏪 Nearby Landmarks';
    } finally {
      btn.disabled = false;
    }
  }

  // ==================== GPS & SEARCH (Native Android Satellite GPS + Web fallback) ====================
  function applyIncomingGpsFix(latitude, longitude, accuracy, providerLabel, isFinal) {
    const btn = $('btnUseGps');
    if (isFinal) {
      btn.disabled = false;
      btn.textContent = '📡 Find Me';
    } else {
      btn.disabled = true;
      btn.textContent = `🛰️ Finding (±${Math.round(accuracy)}m)…`;
    }

    let smartZoom = 18;
    if (Number.isFinite(accuracy)) {
      if (accuracy > 300) smartZoom = 15;
      else if (accuracy > 100) smartZoom = 16;
      else if (accuracy > 30) smartZoom = 17;
    }

    const ok = updatePickedLocation(latitude, longitude, { pan: true, zoom: smartZoom, reverseGeocode: isFinal });
    if (!ok) return;

    if (pickerMap && Number.isFinite(accuracy) && accuracy > 12) {
      if (pickerAccuracyCircle) pickerMap.removeLayer(pickerAccuracyCircle);
      pickerAccuracyCircle = L.circle([latitude, longitude], {
        radius: Math.min(accuracy, 1500),
        color: isFinal ? '#0f766e' : '#2563eb',
        weight: 1.5,
        fillColor: isFinal ? '#0f766e' : '#2563eb',
        fillOpacity: 0.12
      }).addTo(pickerMap);
    } else if (pickerMap && pickerAccuracyCircle) {
      pickerMap.removeLayer(pickerAccuracyCircle);
      pickerAccuracyCircle = null;
    }

    const accText = Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : '';
    const srcTag = providerLabel ? ` · ${providerLabel.toUpperCase()}` : '';
    if (!isFinal) {
      setStep1Status(
        'info',
        `<span>🛰️</span><span>Locking onto satellites… current accuracy <strong>${escapeHtml(accText)}</strong>${escapeHtml(srcTag)}.</span>`
      );
    } else if (Number.isFinite(accuracy) && accuracy > 150) {
      setStep1Status(
        'warn',
        `<span>📍</span><span>Rough location found (<strong>${escapeHtml(accText)}</strong>${escapeHtml(srcTag)}). Zoom in and drag the red pin right onto your gate!</span>`
      );
    } else {
      setStep1Status(
        'success',
        `<span>✅</span><span>Exact location locked (<strong>${escapeHtml(accText)}</strong>${escapeHtml(srcTag)})! Drag the red pin onto your main gate if needed.</span>`
      );
    }
  }

  window.onNativeGpsUpdate = function (lat, lon, accuracy, provider, isFinal) {
    applyIncomingGpsFix(Number(lat), Number(lon), Number(accuracy), provider || 'gps', Boolean(isFinal));
  };

  window.onNativeGpsError = function (code, message) {
    const btn = $('btnUseGps');
    btn.disabled = false;
    btn.textContent = '📡 Use My Current Location';
    setStep1Status('warn', `<span>⚠️</span><span>${escapeHtml(message || 'Could not acquire GPS signal.')}</span>`);
  };

  function handleUseGps(opts = {}) {
    const { isStartup = false } = opts;

    // Prefer native Android dual-provider LocationManager GPS (sharper & faster than WebView geolocation)
    if (window.AndroidBridge && typeof window.AndroidBridge.requestNativeGps === 'function') {
      const btn = $('btnUseGps');
      btn.disabled = true;
      btn.textContent = '🛰️ Locking satellites…';
      setStep1Status(
        'info',
        isStartup
          ? '<span>🛰️</span><span>Locking onto your exact phone satellite GPS automatically…</span>'
          : '<span>🛰️</span><span>Acquiring high-accuracy satellite GPS…</span>'
      );
      window.AndroidBridge.requestNativeGps();
      return;
    }

    if (!navigator.geolocation) {
      if (!isStartup) {
        setStep1Status(
          'error',
          '<span>⚠️</span><span>Your browser does not support GPS location. Please search your area or tap your house on the map.</span>'
        );
      }
      return;
    }

    const btn = $('btnUseGps');
    btn.disabled = true;
    btn.textContent = '⏳ Finding exact GPS...';
    setStep1Status(
      'info',
      isStartup
        ? '<span>📡</span><span>Locking onto your exact phone GPS automatically…</span>'
        : '<span>📡</span><span>Getting your exact phone location… please tap <strong>Allow</strong> if asked.</span>'
    );

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyIncomingGpsFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, 'gps', true);
      },
      (err) => {
        btn.disabled = false;
        btn.textContent = '📡 Use My Current Location';
        let msg = 'Could not read your GPS location. ';
        if (err.code === 1) msg += 'Location permission was blocked — please allow Location for GharPin.';
        else if (err.code === 2) msg += 'GPS signal unavailable — turn on phone Location (High Accuracy) and retry.';
        else msg += 'Timed out — step near an open sky and tap Use My Current Location to retry.';
        setStep1Status('warn', `<span>⚠️</span><span>${escapeHtml(msg)}</span>`);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function handlePlaceSearch() {
    const query = $('placeSearchInput').value.trim();
    const resultsBox = $('searchResults');
    if (!query) {
      resultsBox.classList.add('hidden');
      return;
    }

    // 1. Direct DIGIPIN / Google Maps URL / lat,lon detection
    if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(query)) {
      resultsBox.classList.add('hidden');
      setStep1Status(
        'warn',
        '<span>💡</span><span>Short <code>maps.app.goo.gl</code> links cannot be expanded inside the browser. Open the link once, copy the full URL from the address bar (or right-click the pin to copy coordinates), and paste it here.</span>'
      );
      return;
    }

    const parsed = DigiPinEngine.parseLocationInput(query);
    if (parsed) {
      resultsBox.classList.add('hidden');
      if (parsed.type === 'digipin') {
        const ok = updatePickedLocation(parsed.lat, parsed.lon, { pan: true, zoom: 19, reverseGeocode: true });
        if (ok) setStep1Status('success', `<span>✅</span><span>Jumped directly to DIGIPIN <strong>${escapeHtml(parsed.digiPin)}</strong>.</span>`);
      } else {
        const ok = updatePickedLocation(parsed.lat, parsed.lon, { pan: true, zoom: 19, reverseGeocode: true });
        if (ok) setStep1Status('success', '<span>✅</span><span>Coordinates loaded! Adjust the pin right onto your front gate.</span>');
      }
      return;
    }

    // 2. Gather instant offline India cities/states + India Post PIN code + live OSM Nominatim
    const btn = $('btnSearchPlace');
    btn.disabled = true;
    btn.textContent = '...';
    const combinedResults = [];

    // 2a. Offline built-in gazetteer (works instantaneously even with no internet!)
    if (window.IndiaMapData) {
      window.IndiaMapData.searchOfflinePlaces(query).forEach((p) => {
        combinedResults.push({
          title: `${p.name} (${p.pin})`,
          sub: `${p.state} · Built-in India map data`,
          lat: p.lat,
          lon: p.lon,
          city: `${p.name.replace(/\s*\(.*?\)/g, '')}, ${p.state}`,
          pin: p.pin,
          zoom: 16
        });
      });
    }

    // 2b. Official India Post PIN Code lookup when user enters 6 digits
    const isPin = /^\d{6}$/.test(query);
    if (isPin && window.IndiaMapData) {
      const offices = await window.IndiaMapData.lookupIndianPinCode(query);
      if (offices && offices.length) {
        const first = offices[0];
        const summary = offices.slice(0, 3).map((o) => o.Name).join(', ');
        setStep1Status(
          'success',
          `<span>📮</span><span>PIN <strong>${escapeHtml(query)}</strong>: ${escapeHtml(summary)} — ${escapeHtml(first.District)}, ${escapeHtml(first.State)}.</span>`
        );
        if (!state.pincode) state.pincode = query;
        if (!state.city) state.city = `${first.District}, ${first.State}`;
      }
    }

    // 2c. Live OpenStreetMap Nominatim search for exact streets, colonies, villages & buildings
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=6&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const items = await res.json();
        items.forEach((item) => {
          const addr = item.address || {};
          const cityVal = addr.city || addr.town || addr.village || addr.county || addr.state_district || '';
          const stateVal = addr.state || '';
          const pc = addr.postcode && /^\d{6}$/.test(addr.postcode.trim()) ? addr.postcode.trim() : '';
          combinedResults.push({
            title: item.name || (item.display_name || '').split(',')[0],
            sub: item.display_name || '',
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            city: [cityVal, stateVal].filter(Boolean).join(', '),
            pin: pc,
            zoom: 18
          });
        });
      }
    } catch {
      // Keep offline results if online search fails
    } finally {
      btn.disabled = false;
      btn.textContent = 'Search';
    }

    if (!combinedResults.length) {
      resultsBox.innerHTML = '<div class="search-result-item"><span class="search-result-name">No matching place found</span><span class="search-result-sub">Try a city, nearby landmark, village name, or 6-digit PIN code.</span></div>';
      resultsBox.classList.remove('hidden');
      return;
    }

    resultsBox.innerHTML = combinedResults.slice(0, 10).map((item, idx) =>
      `<button type="button" class="search-result-item" data-idx="${idx}">
        <span class="search-result-name">${escapeHtml(item.title)}</span>
        <span class="search-result-sub">${escapeHtml(item.sub)}</span>
      </button>`
    ).join('');
    resultsBox.classList.remove('hidden');

    resultsBox.querySelectorAll('.search-result-item[data-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const picked = combinedResults[Number(el.dataset.idx)];
        resultsBox.classList.add('hidden');
        $('placeSearchInput').value = picked.title;
        if (!state.city && picked.city) state.city = picked.city;
        if (!state.pincode && picked.pin) state.pincode = picked.pin;
        updatePickedLocation(picked.lat, picked.lon, { pan: true, zoom: picked.zoom || 18, reverseGeocode: true });
        setStep1Status('success', '<span>✅</span><span>Area found! Zoom in on Hybrid view and drag the red pin right onto your gate.</span>');
      });
    });
  }

  function scheduleReverseGeocode(lat, lon) {
    const addrEl = $('liveAddressMeta');
    if (addrEl) addrEl.textContent = '📍 Finding place & nearby city…';
    clearTimeout(reverseGeoTimer);
    reverseGeoTimer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
          { headers: { Accept: 'application/json' } }
        );
        if (!res.ok) throw new Error('Reverse geocode failed');
        const data = await res.json();
        const addr = data.address || {};

        // Place / Village / Locality / Road
        const road = addr.road || '';
        const place = addr.neighbourhood || addr.suburb || addr.hamlet || addr.village || addr.residential || '';
        const placeLine = [road, place].filter(Boolean).join(', ');

        // Nearby City / Town / District / State
        const city = addr.city || addr.town || addr.municipality || addr.county || addr.state_district || '';
        const stateName = addr.state || '';
        const cityLine = [city, stateName].filter(Boolean).join(', ');
        const pc = addr.postcode && /^\d{6}$/.test(addr.postcode.trim()) ? addr.postcode.trim() : '';

        if (addrEl) {
          const line = [placeLine, cityLine, pc].filter(Boolean).join(' · ');
          addrEl.textContent = line ? `📍 ${line}` : '📍 Pin placed (add place/city in Step 2)';
        }

        // Automatically keep place, nearby city, and PIN synced with the pin location
        // unless the user manually typed custom overrides for this house!
        if (!state.isLockedExisting) {
          if (!state.userEditedStreet && placeLine) {
            state.street = placeLine;
          }
          if (!state.userEditedCity && cityLine) {
            state.city = cityLine;
          }
          if (!state.userEditedPincode && pc) {
            state.pincode = pc;
          }
          updatePlusCodeDisplays();
          if (state.step === 2) {
            syncFormFromState();
            updateLiveCardPreview();
          }
        } else {
          updatePlusCodeDisplays();
        }
      } catch {
        if (addrEl) addrEl.textContent = '📍 Pin placed (offline mode — DIGIPIN is exact)';
      }
    }, 500);
  }

  // ==================== STEP 2: FORM & PREVIEW ====================
  function syncFormFromState() {
    $('inputHouseName').value = state.houseName;
    $('inputDoorNo').value = state.doorNo;
    $('inputFamilyName').value = state.familyName;
    $('inputStreet').value = state.street;
    $('inputCity').value = state.city;
    $('inputPincode').value = state.pincode;
    $('inputNote').value = state.note;

    if (state.photoDataUrl) {
      $('photoPreviewImg').src = state.photoDataUrl;
      $('photoPreviewImg').classList.remove('hidden');
      $('btnRemovePhoto').classList.remove('hidden');
    } else {
      $('photoPreviewImg').classList.add('hidden');
      $('btnRemovePhoto').classList.add('hidden');
    }
  }

  function syncStateFromForm() {
    state.houseName = $('inputHouseName').value.trim();
    state.doorNo = $('inputDoorNo').value.trim();
    state.familyName = $('inputFamilyName').value.trim();
    state.street = $('inputStreet').value.trim();
    state.city = $('inputCity').value.trim();
    state.pincode = $('inputPincode').value.replace(/\D/g, '').slice(0, 6);
    $('inputPincode').value = state.pincode;
    state.note = $('inputNote').value.trim();
  }

  function tr(key, fallback) {
    return (window.GharPinI18n && window.GharPinI18n.t) ? window.GharPinI18n.t(key) : (fallback || key);
  }

  function validateStep2() {
    syncStateFromForm();
    const errEl = $('step2Error');
    if (!state.houseName) {
      errEl.textContent = tr('errHouseName', 'Please enter your House Name (for example: Shanti Niwas or Lakshmi Villa).');
      errEl.classList.remove('hidden');
      $('inputHouseName').focus();
      return false;
    }
    if (state.pincode && state.pincode.length !== 6) {
      errEl.textContent = tr('errPincode', 'Postal PIN Code should be exactly 6 digits (or leave it blank).');
      errEl.classList.remove('hidden');
      $('inputPincode').focus();
      return false;
    }
    errEl.classList.add('hidden');
    return true;
  }

  function renderDetailsHtml(house) {
    const rows = [];
    if (house.doorNo || house.street) {
      const txt = [house.doorNo, house.street].filter(Boolean).join(', ');
      rows.push(`<div class="detail-line"><span class="detail-icon">🏘️</span><span>${escapeHtml(txt)}</span></div>`);
    }
    if (house.city || house.pincode) {
      const txt = [house.city, house.pincode].filter(Boolean).join(' – ');
      rows.push(`<div class="detail-line"><span class="detail-icon">📮</span><span><strong>${escapeHtml(txt)}</strong></span></div>`);
    }
    if (house.note) {
      rows.push(`<div class="detail-line"><span class="detail-icon">🚪</span><span>${escapeHtml(house.note)}</span></div>`);
    }
    if (!rows.length) {
      rows.push('<div class="detail-line" style="color:var(--ink-light);"><span class="detail-icon">ℹ️</span><span>Optional street, PIN code, and gate notes will appear here.</span></div>');
    }
    if (house.photoDataUrl) {
      rows.push(`<img src="${house.photoDataUrl}" alt="Gate photo for ${escapeHtml(house.houseName)}" class="house-card-photo" />`);
    }
    return rows.join('');
  }

  function updateLiveCardPreview() {
    syncStateFromForm();
    const house = getCurrentHouseObject();
    $('previewName').textContent = house.houseName || 'Your House Name';
    $('previewFamily').textContent = house.familyName;
    $('previewFamily').classList.toggle('hidden', !house.familyName);
    $('previewPin').textContent = house.digiPin;
    $('previewDetails').innerHTML = renderDetailsHtml(house);
    $('previewCoords').textContent = `${house.lat.toFixed(5)}, ${house.lon.toFixed(5)}`;
  }

  function handlePhotoUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        state.photoDataUrl = canvas.toDataURL('image/jpeg', 0.78);
        $('photoPreviewImg').src = state.photoDataUrl;
        $('photoPreviewImg').classList.remove('hidden');
        $('btnRemovePhoto').classList.remove('hidden');
        updateLiveCardPreview();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ==================== STEP 3: FINAL CARD, QR, NAMEPLATE ====================
  function createQrCanvas(text, sizePx = 240) {
    if (typeof window.qrcode === 'undefined') return null;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const moduleCount = qr.getModuleCount();
      const canvas = document.createElement('canvas');
      canvas.width = sizePx;
      canvas.height = sizePx;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sizePx, sizePx);
      const margin = 12;
      const cell = (sizePx - margin * 2) / moduleCount;
      ctx.fillStyle = '#0f2942';
      for (let r = 0; r < moduleCount; r++) {
        for (let c = 0; c < moduleCount; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(
              Math.floor(margin + c * cell),
              Math.floor(margin + r * cell),
              Math.ceil(cell),
              Math.ceil(cell)
            );
          }
        }
      }
      return canvas;
    } catch {
      return null;
    }
  }

  function createQrDataUrl(text, sizePx = 240) {
    const canvas = createQrCanvas(text, sizePx);
    return canvas ? canvas.toDataURL('image/png') : null;
  }

  function getQrTargetUrl(house) {
    return state.qrMode === 'card'
      ? buildShareUrl(house)
      : DigiPinEngine.getGoogleMapsUrl(house.lat, house.lon);
  }

  function renderFinalCard() {
    const house = getCurrentHouseObject();
    $('finalName').textContent = house.houseName || 'House Name';
    $('finalFamily').textContent = house.familyName;
    $('finalFamily').classList.toggle('hidden', !house.familyName);
    $('finalPin').textContent = house.digiPin;
    updatePlusCodeDisplays();
    $('finalDetails').innerHTML = renderDetailsHtml(house);
    $('finalCoords').textContent = `GPS: ${house.lat.toFixed(6)}, ${house.lon.toFixed(6)}`;
    $('btnOpenGmaps').href = DigiPinEngine.getGoogleMapsDirectionsUrl(house.lat, house.lon);

    const qrUrl = getQrTargetUrl(house);
    const qrData = createQrDataUrl(qrUrl, 240);
    const qrContainer = $('finalQrContainer');
    if (qrData) {
      qrContainer.innerHTML = `<img src="${qrData}" alt="QR Code for ${escapeHtml(house.houseName)}" />`;
    } else {
      qrContainer.innerHTML = '<div style="font-size:0.72rem;color:#64748b;padding:24px 6px;">QR requires internet once to load library</div>';
    }
    $('finalQrCaption').textContent =
      state.qrMode === 'card'
        ? tr('qrCardCap', 'Scan to open House Card')
        : tr('qrMapsCap', 'Scan to open in Google Maps');

    // Update QR toggle active styles
    const mapsBtn = $('qrModeMaps');
    const cardBtn = $('qrModeCard');
    mapsBtn.style.background = state.qrMode === 'maps' ? 'var(--navy)' : '';
    mapsBtn.style.color = state.qrMode === 'maps' ? '#fff' : '';
    mapsBtn.style.borderColor = state.qrMode === 'maps' ? 'var(--navy)' : '';
    cardBtn.style.background = state.qrMode === 'card' ? 'var(--navy)' : '';
    cardBtn.style.color = state.qrMode === 'card' ? '#fff' : '';
    cardBtn.style.borderColor = state.qrMode === 'card' ? 'var(--navy)' : '';
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function renderPlaqueCanvas() {
    const canvas = $('plaqueCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const house = getCurrentHouseObject();

    const themes = {
      navy: {
        bg1: '#0b2239',
        bg2: '#153a5e',
        border: '#e5b96a',
        title: '#ffffff',
        sub: '#cbd8e8',
        label: '#f4c76e',
        pinBg: 'rgba(255,255,255,0.1)',
        pinText: '#ffd166',
        divider: 'rgba(229,185,106,0.45)',
        qrBg: '#ffffff'
      },
      brass: {
        bg1: '#2e1f0e',
        bg2: '#4d3519',
        border: '#e7c178',
        title: '#fff3d4',
        sub: '#e2cba0',
        label: '#f0cb7e',
        pinBg: 'rgba(231,193,120,0.14)',
        pinText: '#ffe29c',
        divider: 'rgba(231,193,120,0.5)',
        qrBg: '#fff8ea'
      },
      minimal: {
        bg1: '#ffffff',
        bg2: '#f4f6f9',
        border: '#0f2942',
        title: '#0f2942',
        sub: '#475569',
        label: '#cf3420',
        pinBg: '#eef2f6',
        pinText: '#0f2942',
        divider: '#cbd5e1',
        qrBg: '#ffffff'
      }
    };

    const t = themes[state.plaqueTheme] || themes.navy;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, t.bg1);
    grad.addColorStop(1, t.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Outer frame border
    ctx.strokeStyle = t.border;
    ctx.lineWidth = 10;
    drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 26);
    ctx.stroke();

    // Inner hairline border
    ctx.strokeStyle = t.divider;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 18);
    ctx.stroke();

    // Corner mounting dots
    ctx.fillStyle = t.border;
    [
      [68, 68], [W - 68, 68], [68, H - 68], [W - 68, H - 68]
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Top tag (always crisp & courier-readable)
    ctx.fillStyle = t.label;
    ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tr('plaqueHeader', 'INDIA DIGITAL HOUSE ADDRESS  •  DIGIPIN'), 96, 118);

    // House Name (auto-shrink to fit nicely)
    const houseTitle = house.houseName || 'HOUSE NAME';
    let fontSize = 86;
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    while (ctx.measureText(houseTitle).width > 740 && fontSize > 42) {
      fontSize -= 4;
      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    }
    ctx.fillStyle = t.title;
    ctx.fillText(houseTitle, 96, 224);

    // Family / Door subtitle
    const subParts = [];
    if (house.doorNo) subParts.push(house.doorNo);
    if (house.familyName) subParts.push(house.familyName);
    if (subParts.length) {
      ctx.fillStyle = t.sub;
      ctx.font = '600 30px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillText(subParts.join('  •  ').slice(0, 48), 96, 276);
    }

    // Divider line
    ctx.strokeStyle = t.divider;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 318);
    ctx.lineTo(820, 318);
    ctx.stroke();

    // Big DIGIPIN box
    ctx.fillStyle = t.pinBg;
    drawRoundedRect(ctx, 96, 354, 720, 148, 20);
    ctx.fill();

    // Also draw Plus Code + DIGIPIN on the downloadable Gate Nameplate!
    const plusDisplay = window.PlusCodeEngine
      ? window.PlusCodeEngine.formatPlusAddress(house.lat, house.lon, house.city).display
      : '';
    ctx.fillStyle = t.label;
    ctx.font = '800 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(plusDisplay ? `PLUS CODE: ${plusDisplay}` : tr('plaquePinLabel', 'OFFICIAL DIGIPIN NUMBER'), 128, 398);

    ctx.fillStyle = t.pinText;
    ctx.font = '800 72px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(house.digiPin, 128, 472);

    // Bottom address lines
    ctx.fillStyle = t.sub;
    ctx.font = '600 26px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    if (house.street) {
      ctx.fillText(house.street.slice(0, 52), 96, 560);
    }
    const cityPin = [house.city, house.pincode].filter(Boolean).join(' – ');
    if (cityPin) {
      ctx.font = '700 28px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.fillStyle = t.title;
      ctx.fillText(cityPin, 96, house.street ? 604 : 570);
    }

    // Bottom coordinates micro-line
    ctx.fillStyle = t.sub;
    ctx.font = '600 18px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${house.lat.toFixed(5)}°N, ${house.lon.toFixed(5)}°E`, 96, 650);

    // QR Code panel on right
    const qrX = 876;
    const qrY = 230;
    const qrSize = 236;
    ctx.fillStyle = t.qrBg;
    drawRoundedRect(ctx, qrX - 16, qrY - 16, qrSize + 32, qrSize + 80, 22);
    ctx.fill();

    const qrCanvas = createQrCanvas(getQrTargetUrl(house), 300);
    if (qrCanvas) {
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QR loads online', qrX + qrSize / 2, qrY + qrSize / 2);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#0f2942';
    ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tr('plaqueScan', 'SCAN FOR DIRECTIONS'), qrX + qrSize / 2, qrY + qrSize + 36);
    ctx.textAlign = 'left';
  }

  function downloadPlaquePng() {
    const house = getCurrentHouseObject();
    const safeName = (house.houseName || 'house').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const link = document.createElement('a');
    link.download = `${safeName || 'gharpin'}-${DigiPinEngine.normalizeDigiPin(house.digiPin)}.png`;
    link.href = $('plaqueCanvas').toDataURL('image/png');
    link.click();
    showToast('Nameplate PNG downloaded!');
  }

  function saveCurrentHouseToLocal(opts = {}) {
    const { silent = false, alsoPublish = false } = opts;
    const house = getCurrentHouseObject();
    if (!house.houseName) {
      if (!silent) showToast('Please add a House Name first.');
      return null;
    }
    const list = loadSavedHouses();
    const normPin = DigiPinEngine.normalizeDigiPin(house.digiPin);
    // Match by editingId OR same DIGIPIN so re-saving updates cleanly instead of duplicating
    let idx = list.findIndex((h) => h.id === house.id);
    if (idx < 0) idx = list.findIndex((h) => DigiPinEngine.normalizeDigiPin(h.digiPin) === normPin);

    if (idx >= 0) {
      house.id = list[idx].id;
      list[idx] = { ...list[idx], ...house };
    } else {
      list.unshift(house);
    }

    if (saveHousesList(list)) {
      state.editingId = house.id;
      if (!silent) showToast(`Saved "${house.houseName}" to My Saved Houses!`);
      if (alsoPublish) {
        autoPublishInBackground(house);
      }
      return house;
    }
    return null;
  }

  let lastAutoPublishedKey = '';
  async function autoPublishInBackground(house) {
    if (!window.GharPinRegistry || !house || !house.houseName) return;
    const key = [
      DigiPinEngine.normalizeDigiPin(house.digiPin),
      house.houseName, house.doorNo, house.street, house.city, house.pincode, house.note
    ].join('|');
    if (key === lastAutoPublishedKey) return;

    const msg = $('publishStatusMsg');
    if (msg) {
      msg.className = 'status-banner status-info span-2';
      msg.innerHTML = '<span>⏳</span><span>Auto-saving &amp; registering <strong>' + escapeHtml(house.houseName) + '</strong> in the Public Directory…</span>';
      msg.classList.remove('hidden');
    }

    try {
      const res = await window.GharPinRegistry.publishHouse(house);
      lastAutoPublishedKey = key;
      const isLive = res.mode === 'cloud';

      // Mark published status inside local Saved Houses record
      const list = loadSavedHouses();
      const norm = DigiPinEngine.normalizeDigiPin(house.digiPin);
      const found = list.find((h) => h.id === house.id || DigiPinEngine.normalizeDigiPin(h.digiPin) === norm);
      if (found) {
        found.isPublished = isLive;
        saveHousesList(list);
      }

      if (msg) {
        msg.className = `status-banner ${isLive ? 'status-success' : 'status-warn'} span-2`;
        msg.innerHTML = isLive
          ? `<span>✅</span><span><strong>Auto-saved &amp; registered live!</strong> Anyone can now search <strong>"${escapeHtml(house.houseName)}"</strong> or <strong>${escapeHtml(house.digiPin)}</strong> in Find House — zero login required.</span>`
          : `<span>💾</span><span>Saved locally on this phone. Connect Supabase in Find House → Registry Settings to sync live worldwide.</span>`;
        msg.classList.remove('hidden');
      }
      showToast(isLive ? `Auto-registered "${house.houseName}" live!` : `Saved "${house.houseName}"!`);
    } catch (e) {
      if (msg) {
        msg.className = 'status-banner status-warn span-2';
        msg.innerHTML = `<span>💾</span><span>Saved on this phone (could not reach cloud registry: ${escapeHtml(e.message || 'offline')}).</span>`;
        msg.classList.remove('hidden');
      }
    }
  }

  function autoSaveAndPublishHouse() {
    const saved = saveCurrentHouseToLocal({ silent: true, alsoPublish: true });
    if (saved) {
      updateSavedBadge();
    }
  }

  function buildGoogleMapsSubmissionPack(house) {
    const streetLine = [house.doorNo, house.street].filter(Boolean).join(', ');
    const cityPinLine = [house.city, house.pincode].filter(Boolean).join(' - ');
    return [
      `House Name: ${house.houseName || ''}`,
      streetLine ? `Street / Landmark: ${streetLine}` : '',
      cityPinLine ? `City / PIN: ${cityPinLine}` : '',
      `Official DIGIPIN: ${house.digiPin}`,
      `Coordinates: ${house.lat.toFixed(6)}, ${house.lon.toFixed(6)}`,
      house.note ? `Gate Note: ${house.note}` : ''
    ].filter(Boolean).join('\n');
  }

  function openGmapsPublishModal() {
    const house = getCurrentHouseObject();
    const streetLine = [house.doorNo, house.street].filter(Boolean).join(', ');
    const cityPinLine = [house.city, house.pincode].filter(Boolean).join(' - ');
    const coordsText = `${house.lat.toFixed(6)}, ${house.lon.toFixed(6)}`;

    const rows = [
      { label: 'House Name', value: house.houseName || 'My House' },
      streetLine ? { label: 'Street / Landmark', value: streetLine } : null,
      cityPinLine ? { label: 'City & PIN Code', value: cityPinLine } : null,
      { label: 'Official DIGIPIN', value: house.digiPin },
      { label: 'Exact Gate Coordinates', value: coordsText }
    ].filter(Boolean);

    const container = $('gmapsCopyFields');
    container.innerHTML = rows.map((row, idx) =>
      `<div class="gmaps-copy-row">
        <div style="min-width:0; flex:1;">
          <span class="gmaps-copy-label">${escapeHtml(row.label)}</span>
          <div class="gmaps-copy-text">${escapeHtml(row.value)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-gcopy="${idx}">Copy</button>
      </div>`
    ).join('');

    container.querySelectorAll('button[data-gcopy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = rows[Number(btn.dataset.gcopy)];
        if (item) copyText(item.value, `Copied ${item.label}!`);
      });
    });

    $('btnLaunchGmapsPin').href = DigiPinEngine.getGoogleMapsUrl(house.lat, house.lon);
    $('btnLaunchOsmEdit').href = `https://www.openstreetmap.org/edit#map=19/${house.lat.toFixed(6)}/${house.lon.toFixed(6)}`;
    $('gmapsPublishModal').classList.remove('hidden');
  }

  function closeGmapsPublishModal() {
    $('gmapsPublishModal').classList.add('hidden');
  }

  function shareOnWhatsapp() {
    const house = getCurrentHouseObject();
    const shareUrl = buildShareUrl(house);
    const plusText = window.PlusCodeEngine
      ? window.PlusCodeEngine.formatPlusAddress(house.lat, house.lon, house.city).display
      : '';
    const text =
      `🏠 *${house.houseName}*\n` +
      (plusText ? `📍 *Plus Code:* ${plusText}\n` : '') +
      `📮 *India Post DIGIPIN:* ${house.digiPin}\n` +
      (house.doorNo || house.street ? `${[house.doorNo, house.street].filter(Boolean).join(', ')}\n` : '') +
      (house.city || house.pincode ? `${[house.city, house.pincode].filter(Boolean).join(' - ')}\n` : '') +
      (house.note ? `🚪 ${house.note}\n` : '') +
      `\n🧭 *Navigate:* ${DigiPinEngine.getGoogleMapsUrl(house.lat, house.lon)}\n` +
      `🪪 *House Card:* ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  function resetForNewHouse() {
    state.editingId = null;
    state.isLockedExisting = false;
    state.userEditedStreet = false;
    state.userEditedCity = false;
    state.userEditedPincode = false;
    state.footprintSqM = 0;
    state.footprintSqFt = 0;
    state.customOutline = [];
    state.drawingRoof = false;
    state.houseName = '';
    state.doorNo = '';
    state.familyName = '';
    state.street = '';
    state.city = '';
    state.pincode = '';
    state.note = '';
    state.photoDataUrl = '';
    state.sharedMode = false;
    lastAutoPublishedKey = '';
    $('inputPhoto').value = '';
    $('sharedBanner').classList.add('hidden');
    syncFormFromState();
    switchTab('tag');
    goToStep(1);
  }

  // ==================== NEIGHBORHOOD DARK-NAVY STREET-NUMBER GRID ====================
  const TILE_GOOGLE_ROADS = 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

  function loadCustomGridBlocks() {
    try {
      const arr = JSON.parse(localStorage.getItem(GRID_CUSTOM_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveCustomGridBlocks(arr) {
    try { localStorage.setItem(GRID_CUSTOM_KEY, JSON.stringify(arr)); } catch { /* ignore */ }
  }

  function makeBoxPolygon(lat, lon, halfM = 5.5) {
    const dLat = halfM / 111320;
    const dLon = halfM / (111320 * Math.cos((lat * Math.PI) / 180));
    return [
      [lat - dLat, lon - dLon],
      [lat - dLat, lon + dLon],
      [lat + dLat, lon + dLon],
      [lat + dLat, lon - dLon]
    ];
  }

  function loadCustomGridNums() {
    try { return JSON.parse(localStorage.getItem(GRID_CUSTOM_NUMS_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveCustomGridNums(obj) {
    try { localStorage.setItem(GRID_CUSTOM_NUMS_KEY, JSON.stringify(obj)); } catch { /* ignore */ }
  }
  function loadGridStreetName() {
    try { return localStorage.getItem(GRID_STREET_KEY) || ''; } catch { return ''; }
  }
  function saveGridStreetName(val) {
    gridStreetName = String(val || '').trim();
    try { localStorage.setItem(GRID_STREET_KEY, gridStreetName); } catch { /* ignore */ }
  }

  function initGridMap() {
    if (gridMap || typeof L === 'undefined') return;
    gridCustomBlocks = loadCustomGridBlocks();
    gridCustomNums = loadCustomGridNums();
    gridStreetName = loadGridStreetName() || state.street || '';
    if ($('gridStreetNameInput')) $('gridStreetNameInput').value = gridStreetName;
    gridMap = L.map('gridMap', { zoomControl: true, maxZoom: 21 }).setView([state.lat, state.lon], 19);

    // 3 rich backgrounds inside Grid: Google Dark Roads (default!), Google Satellite, and OSM Dark
    const gdark = L.tileLayer(TILE_GOOGLE_ROADS, {
      attribution: ATTR_GOOGLE,
      subdomains: ['0', '1', '2', '3'],
      maxNativeZoom: 20,
      maxZoom: 21,
      className: 'grid-dark-tiles'
    });
    const gsat = L.tileLayer(TILE_GOOGLE_HYBRID, {
      attribution: ATTR_GOOGLE,
      subdomains: ['0', '1', '2', '3'],
      maxNativeZoom: 20,
      maxZoom: 21
    });
    const osmdark = L.tileLayer(TILE_STREET_OSM, {
      attribution: ATTR_STREET,
      maxNativeZoom: 19,
      maxZoom: 21,
      className: 'grid-dark-tiles'
    });

    gridBaseLayers = { gdark, gsat, osmdark };
    gdark.addTo(gridMap);
    gridLayerGroup = L.layerGroup().addTo(gridMap);

    // Tap anywhere when "+ Roof" mode is ON to drop a shaded blue numbered house block —
    // blocks accidental double-taps / overlapping stacks within 8 meters!
    gridMap.on('click', (e) => {
      if (!gridAddMode) return;
      const lat = Number(e.latlng.lat.toFixed(6));
      const lon = Number(e.latlng.lng.toFixed(6));

      // Check if user tapped an existing box (< 8m away) -> select it instead of stacking duplicates!
      const tooClose = gridBuildings.find((b) => distanceMeters(lat, lon, b.center[0], b.center[1]) < 8);
      if (tooClose) {
        const reg = gridRegistryByPin.get(tooClose.rawPin) || null;
        openGridHouseSheet(tooClose, reg);
        showToast('Selected existing house block (no duplicate added).');
        return;
      }

      const coords = makeBoxPolygon(lat, lon, 5.5);
      const block = {
        id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        buildingType: 'house',
        coords,
        areaSqM: 121,
        areaSqFt: 1302,
        center: [lat, lon],
        isManual: true
      };
      gridCustomBlocks.push(block);
      saveCustomGridBlocks(gridCustomBlocks);
      gridBuildings = [...gridBuildings.filter((b) => !b.isManual), ...gridCustomBlocks];
      renderNeighborhoodGrid();
      const status = $('gridStatusText');
      if (status) status.textContent = `Added house block! ${gridBuildings.length} blocks numbered on map.`;
    });
  }

  function switchGridBaseLayer(mode) {
    if (!gridMap || !gridBaseLayers) return;
    Object.values(gridBaseLayers).forEach((layer) => {
      if (gridMap.hasLayer(layer)) gridMap.removeLayer(layer);
    });
    if (gridBaseLayers[mode]) gridBaseLayers[mode].addTo(gridMap);
    document.querySelectorAll('[data-grid-base]').forEach((b) => {
      b.classList.toggle('active', b.dataset.gridBase === mode);
    });
  }

  function handleGridGeoJsonImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        const features = Array.isArray(data.features) ? data.features : [];
        const imported = [];
        for (let i = 0; i < features.length && imported.length < 400; i++) {
          const f = features[i];
          if (!f || !f.geometry) continue;
          let ring = null;
          if (f.geometry.type === 'Polygon' && Array.isArray(f.geometry.coordinates[0])) {
            ring = f.geometry.coordinates[0];
          } else if (f.geometry.type === 'MultiPolygon' && f.geometry.coordinates[0] && f.geometry.coordinates[0][0]) {
            ring = f.geometry.coordinates[0][0];
          }
          if (!ring || ring.length < 3) continue;
          const coords = ring.map(([lon, lat]) => [lat, lon]);
          const areaSqM = window.IndiaMapData ? Math.round(window.IndiaMapData.polygonAreaSqMeters(coords)) : 0;
          const cLat = coords.reduce((s, p) => s + p[0], 0) / coords.length;
          const cLon = coords.reduce((s, p) => s + p[1], 0) / coords.length;
          if (!DigiPinEngine.isWithinBounds(cLat, cLon)) continue;
          const props = f.properties || {};
          imported.push({
            id: `geo_${Date.now()}_${i}`,
            name: props.house_name || props.name || '',
            buildingType: 'house',
            coords,
            areaSqM,
            areaSqFt: Math.round(areaSqM * 10.7639),
            center: [cLat, cLon],
            isImported: true
          });
        }
        if (!imported.length) {
          showToast('No building polygons found inside India in that GeoJSON file.');
          return;
        }
        initGridMap();
        gridBuildings = imported;
        renderNeighborhoodGrid();
        gridMap.setView(imported[0].center, 18);
        const status = $('gridStatusText');
        if (status) status.textContent = `Imported ${imported.length} real building polygons & auto-numbered!`;
        showToast(`Loaded ${imported.length} building polygons!`);
      } catch {
        showToast('Could not read GeoJSON file — select a valid .geojson file.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  /**
   * Smart road-aware numbering engine:
   * - In `seq` mode (default): Strictly ordered 1, 2, 3, 4, 5… along the real
   *   street line (never jumps around!).
   * - In `number` (Even/Odd) mode: Uses true 2D PCA to find the ACTUAL angle
   *   of diagonal roads (like Madakkara - Cheeral Rd), splitting houses into
   *   left side (Even: 2, 4, 6…) and right side (Odd: 1, 3, 5…). If all houses
   *   lie on ONE single side of the road (< 14m perpendicular spread), keeps
   *   them cleanly sequential instead of breaking them in half!
   */
  function assignSequentialStreetNumbers(buildings, baseStart) {
    if (!buildings.length) return [];
    const start = Math.max(0, Math.floor(Number(baseStart) || 1));

    // Convert centroids to local meters (x = east, y = north)
    const meanLat = buildings.reduce((s, b) => s + b.center[0], 0) / buildings.length;
    const meanLon = buildings.reduce((s, b) => s + b.center[1], 0) / buildings.length;
    const mLat = 111320;
    const mLon = 111320 * Math.cos((meanLat * Math.PI) / 180);

    const pts = buildings.map((b) => ({
      b,
      x: (b.center[1] - meanLon) * mLon,
      y: (b.center[0] - meanLat) * mLat
    }));

    // 2D covariance matrix -> true principal street direction vector (ux, uy)
    let cxx = 0, cxy = 0, cyy = 0;
    pts.forEach((p) => { cxx += p.x * p.x; cxy += p.x * p.y; cyy += p.y * p.y; });
    const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    let ux = Math.cos(theta);
    let uy = Math.sin(theta);

    // Keep direction consistent (generally pointing left->right / south->north)
    if (ux < -0.01 || (Math.abs(ux) <= 0.01 && uy < 0)) {
      ux = -ux;
      uy = -uy;
    }

    // Perpendicular unit vector (vx, vy) pointing to the left side of the road
    const vx = -uy;
    const vy = ux;

    pts.forEach((p) => {
      p.along = p.x * ux + p.y * uy; // position along the street
      p.across = p.x * vx + p.y * vy; // distance left (+) / right (-) of road centerline
    });

    const acrossVals = pts.map((p) => p.across);
    const perpSpread = acrossVals.length > 1 ? Math.max(...acrossVals) - Math.min(...acrossVals) : 0;

    if (gridLabelMode === 'seq' || perpSpread < 14) {
      // Strictly clean ordered sequence along the street line: start, start+1, start+2...
      const ordered = pts.slice().sort((a, b) => a.along - b.along);
      ordered.forEach((p, idx) => {
        p.b.streetNum = start + idx;
        p.b.streetSide = 'row';
      });
    } else {
      // Real two-sided street: Left side = Even, Right side = Odd (sorted along road!)
      const evenBase = start % 2 === 0 ? start : start + 1;
      const oddBase = start % 2 === 1 ? start : start + 1;
      const leftSide = pts.filter((p) => p.across >= 0).sort((a, b) => a.along - b.along);
      const rightSide = pts.filter((p) => p.across < 0).sort((a, b) => a.along - b.along);
      leftSide.forEach((p, i) => { p.b.streetNum = evenBase + i * 2; p.b.streetSide = 'even'; });
      rightSide.forEach((p, i) => { p.b.streetNum = oddBase + i * 2; p.b.streetSide = 'odd'; });
    }

    // Attach official DIGIPIN + Plus Code to every house block
    return buildings.map((b) => {
      const digi = DigiPinEngine.getDigiPin(b.center[0], b.center[1]);
      const rawPin = DigiPinEngine.normalizeDigiPin(digi);
      const plus = window.PlusCodeEngine ? window.PlusCodeEngine.formatPlusAddress(b.center[0], b.center[1], state.city) : { full: '', short: '', display: '' };
      return { ...b, digiPin: digi, rawPin, plusCode: plus.full, plusShort: plus.short, plusDisplay: plus.display };
    });
  }

  async function scanNeighborhoodGrid() {
    initGridMap();
    if (!gridMap || !window.IndiaMapData) return;
    const status = $('gridStatusText');
    const btn = $('btnGridRefresh');
    if (btn) { btn.disabled = true; btn.textContent = 'Scanning…'; }
    if (status) status.textContent = 'Loading real house shapes for this street…';

    try {
      const center = gridMap.getCenter();
      // Pull any locally saved houses + live Public Directory houses to highlight registered roofs
      gridRegistryByPin = new Map();
      loadSavedHouses().forEach((h) => {
        gridRegistryByPin.set(DigiPinEngine.normalizeDigiPin(h.digiPin), {
          house_name: h.houseName,
          digipin_formatted: h.digiPin,
          source: 'Saved'
        });
      });

      const { nearby } = await window.IndiaMapData.fetchHouseFootprints(center.lat, center.lng, 160);
      const startNum = $('gridStartNum') ? Number($('gridStartNum').value) : 100;
      const merged = [...nearby, ...gridCustomBlocks];
      gridBuildings = assignSequentialStreetNumbers(merged, startNum);

      // Enrich matching buildings with live Public Directory names (parallel fast lookup on first 15)
      if (window.GharPinRegistry && window.GharPinRegistry.isCloudConfigured() && gridBuildings.length) {
        try {
          const resp = await window.GharPinRegistry.searchPublicHouses(state.city || '');
          (resp.results || []).forEach((r) => {
            gridRegistryByPin.set(r.digipin, { ...r, source: 'Public' });
          });
        } catch {
          // keep local matches
        }
      }

      renderNeighborhoodGrid();
      if (status) {
        status.textContent = gridBuildings.length
          ? `${gridBuildings.length} house blocks numbered · tap any roof!`
          : 'Tap "+ Roof" to click houses on Google Dark Roads, or "📂 Load" a GeoJSON file.';
      }
    } catch {
      if (status) status.textContent = 'Could not scan OSM — tap "+ Roof" to number houses directly on Google maps.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '↻ Scan'; }
    }
  }

  function renderNeighborhoodGrid() {
    if (!gridMap || !gridLayerGroup) return;
    gridLayerGroup.clearLayers();
    const startNum = $('gridStartNum') ? Number($('gridStartNum').value) : 100;
    gridBuildings = assignSequentialStreetNumbers(gridBuildings, startNum);

    gridBuildings.forEach((b) => {
      const reg = gridRegistryByPin.get(b.rawPin) || null;
      const isSelected = gridSelectedId === b.id;
      const customNum = gridCustomNums[b.rawPin] || gridCustomNums[b.id] || '';
      const displayNum = customNum || String(b.streetNum);

      // Exact US/EU Google-Maps dark-navy blue polygon styling!
      const fillColor = isSelected ? '#f59e0b' : (reg ? '#0d9488' : '#1f4d87');
      const strokeColor = isSelected ? '#fef3c7' : (reg ? '#5eead4' : '#4a80c4');

      const poly = L.polygon(b.coords, {
        color: strokeColor,
        weight: isSelected ? 2.8 : 1.4,
        fillColor,
        fillOpacity: isSelected ? 0.78 : (reg ? 0.72 : 0.68)
      }).addTo(gridLayerGroup);

      poly.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        openGridHouseSheet(b, reg);
      });

      // Decide label text right on top of the roof
      let labelText = displayNum;
      if (gridLabelMode === 'digipin') {
        labelText = b.rawPin.slice(-4);
      } else if (gridLabelMode === 'name') {
        labelText = (reg && reg.house_name) || b.name || displayNum;
        if (labelText.length > 14) labelText = labelText.slice(0, 12) + '…';
      }

      const labelIcon = L.divIcon({
        className: `grid-roof-label${reg ? ' is-registered' : ''}${customNum ? ' is-custom' : ''}`,
        html: `<span>${escapeHtml(labelText)}</span>`,
        iconSize: [48, 18],
        iconAnchor: [24, 9]
      });
      L.marker(b.center, { icon: labelIcon, interactive: false }).addTo(gridLayerGroup);
    });
  }

  function openGridHouseSheet(b, reg) {
    gridSelectedId = b.id;
    gridSelectedHouse = { b, reg };
    renderNeighborhoodGrid();

    const customNum = gridCustomNums[b.rawPin] || gridCustomNums[b.id] || '';
    const displayNum = customNum || String(b.streetNum);

    const sheet = $('gridHouseSheet');
    const sideLabel = b.streetSide === 'row' ? '' : ` (${b.streetSide})`;
    $('gridSheetNum').textContent = customNum ? `#${customNum} (custom)` : `#${displayNum}${sideLabel}`;
    $('gridSheetTitle').textContent = (reg && reg.house_name) || b.name || `House #${displayNum}`;
    $('gridSheetStreet').textContent = gridStreetName ? `🛣️ ${gridStreetName}` : '';
    $('gridSheetStreet').classList.toggle('hidden', !gridStreetName);
    $('gridCustomNumInput').value = displayNum;
    $('btnGridDeleteBlock').classList.toggle('hidden', !b.isManual);
    $('gridSheetPlus').textContent = `Plus Code: ${b.plusDisplay || b.plusCode}`;
    $('gridSheetPin').textContent = `India Post DIGIPIN: ${b.digiPin}`;
    $('gridSheetArea').textContent = `Roof size: ~${b.areaSqM} m² (~${b.areaSqFt.toLocaleString()} sq ft)` +
      (reg ? `  •  ✓ Registered in GharPin` : '');
    $('btnGridNavSelected').href = DigiPinEngine.getGoogleMapsDirectionsUrl(b.center[0], b.center[1]);
    $('btnGridTagSelected').textContent = reg ? '✏️ Rename / View Card' : '🏷️ Name & Register';
    sheet.classList.remove('hidden');
  }

  function exportGridGeoJson() {
    if (!gridBuildings.length) {
      showToast('Scan a neighborhood first to export GIS data.');
      return;
    }
    const geo = {
      type: 'FeatureCollection',
      name: 'GharPin_Neighborhood_Grid',
      features: gridBuildings.map((b) => {
        const reg = gridRegistryByPin.get(b.rawPin) || null;
        const ring = b.coords.map(([lat, lon]) => [lon, lat]);
        ring.push(ring[0]);
        return {
          type: 'Feature',
          properties: {
            street_name: gridStreetName || '',
            street_number: gridCustomNums[b.rawPin] || gridCustomNums[b.id] || String(b.streetNum),
            side: b.streetSide,
            house_name: (reg && reg.house_name) || b.name || '',
            digipin: b.digiPin,
            plus_code: b.plusCode,
            area_sqm: b.areaSqM
          },
          geometry: { type: 'Polygon', coordinates: [ring] }
        };
      })
    };
    const json = JSON.stringify(geo, null, 2);
    const fileName = `gharpin-grid-${new Date().toISOString().slice(0, 10)}.geojson`;
    if (window.AndroidBridge && window.AndroidBridge.saveTextBackup) {
      window.AndroidBridge.saveTextBackup(json, fileName);
      return;
    }
    const blob = new Blob([json], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported Neighborhood GIS GeoJSON!');
  }

  // ==================== TAB 2: FIND A HOUSE (LOOKUP) ====================
  function initLookupMap() {
    if (lookupMap || typeof L === 'undefined') return;
    lookupMap = L.map('lookupMap', { zoomControl: true, maxZoom: 21 }).setView([20.5937, 78.9629], 5);
    L.control.scale({ imperial: false, maxWidth: 110 }).addTo(lookupMap);
    lookupLayers = createMapLayerBundle();
    applyLayerMode(lookupMap, lookupLayers, 'hybrid');
  }

  function switchLookupLayer(mode) {
    applyLayerMode(lookupMap, lookupLayers, mode);
    document.querySelectorAll('[data-lookup-layer]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lookupLayer === mode);
    });
  }

  function refreshRegistryStatusUI() {
    if (!window.GharPinRegistry) return;
    const isLive = window.GharPinRegistry.isCloudConfigured();
    const pill = $('registryModePill');
    const desc = $('registryModeDesc');
    if (pill) {
      pill.className = `reg-pill ${isLive ? 'reg-pill-live' : 'reg-pill-local'}`;
      pill.textContent = isLive ? '🟢 Live Public Directory' : '🧪 Local Preview Mode';
    }
    if (desc) {
      desc.textContent = isLive
        ? 'Connected! Published houses are searchable across all phones with zero login.'
        : 'Connect free Supabase to share published houses across all phones.';
    }
  }

  async function handlePublishToRegistry() {
    if (!window.GharPinRegistry) return;
    const house = getCurrentHouseObject();
    const btn = $('btnPublishRegistry');
    const msg = $('publishStatusMsg');
    btn.disabled = true;
    btn.textContent = '⏳ Publishing automatically…';
    msg.classList.add('hidden');
    try {
      const res = await window.GharPinRegistry.publishHouse(house);
      const isLive = res.mode === 'cloud';
      msg.className = `status-banner ${isLive ? 'status-success' : 'status-warn'} span-2`;
      msg.innerHTML = isLive
        ? `<span>✅</span><span><strong>${res.action === 'updated' ? 'Updated' : 'Published'} live!</strong> Anyone can now search <strong>"${escapeHtml(house.houseName)}"</strong> or <strong>${escapeHtml(house.digiPin)}</strong> in Find House — no login needed.</span>`
        : `<span>🧪</span><span>Saved to <strong>Local Preview Registry</strong> on this phone! Open <strong>Find House → ⚙️ Registry Settings</strong> to connect your free Supabase project so it goes live across every phone.</span>`;
      msg.classList.remove('hidden');
      showToast(isLive ? 'Published live to Public Directory!' : 'Saved to Local Preview Registry!');
    } catch (e) {
      msg.className = 'status-banner status-error span-2';
      msg.textContent = e.message || 'Could not publish right now.';
      msg.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = '🌐 Publish to Public Directory (No Login)';
    }
  }

  function showLookupPinOnMap(decoded, extraHouse) {
    const resultBox = $('lookupResultBox');
    const displayName = (extraHouse && (extraHouse.house_name || extraHouse.houseName)) || '';
    const note = (extraHouse && extraHouse.note) || '';
    const verCount = Number((extraHouse && extraHouse.verification_count) || 0);
    const isFromDirectory = Boolean(extraHouse && extraHouse.id);
    const addrParts = extraHouse ? [extraHouse.door_no || extraHouse.doorNo, extraHouse.street, extraHouse.city, extraHouse.pincode].filter(Boolean).join(', ') : '';
    currentLookupResult = { ...decoded, houseName: displayName, verificationCount: verCount, isFromDirectory };

    const verBadge = verCount > 0 ? `  ✓ Verified (${verCount})` : '';
    $('lookupHouseTitle').textContent = displayName
      ? `${displayName} · ${decoded.digiPin}${verBadge}`
      : `${decoded.digiPin}${verBadge}`;
    $('lookupMeta').textContent =
      (addrParts ? `${addrParts} · ` : '') +
      (note ? `Gate: ${note} · ` : '') +
      `Coords: ${decoded.latitude.toFixed(6)}, ${decoded.longitude.toFixed(6)} (~${decoded.cellSizeMeters.width}m × ${decoded.cellSizeMeters.height}m)`;
    $('lookupGmapsBtn').href = DigiPinEngine.getGoogleMapsDirectionsUrl(decoded.latitude, decoded.longitude);
    $('lookupVerifyBtn').classList.toggle('hidden', !isFromDirectory);
    $('lookupReportBtn').classList.toggle('hidden', !isFromDirectory);
    resultBox.classList.remove('hidden');

    initLookupMap();
    if (lookupMap) {
      const rectBounds = [
        [decoded.bounds.minLat, decoded.bounds.minLon],
        [decoded.bounds.maxLat, decoded.bounds.maxLon]
      ];
      if (lookupMarker) lookupMarker.setLatLng([decoded.latitude, decoded.longitude]);
      else lookupMarker = L.marker([decoded.latitude, decoded.longitude], { icon: createHouseMarkerIcon() }).addTo(lookupMap);

      if (lookupBox) lookupBox.setBounds(rectBounds);
      else {
        lookupBox = L.rectangle(rectBounds, {
          color: '#ff9933',
          weight: 3,
          fillColor: '#ff9933',
          fillOpacity: 0.25
        }).addTo(lookupMap);
      }
      lookupMap.setView([decoded.latitude, decoded.longitude], 18);
    }

    // Also outline exact house shape on the Find House map!
    if (lookupMap && window.IndiaMapData && window.IndiaMapData.fetchHouseFootprints) {
      window.IndiaMapData.fetchHouseFootprints(decoded.latitude, decoded.longitude, 70).then(({ matched }) => {
        if (!lookupMap) return;
        if (window._lookupFpPoly) { lookupMap.removeLayer(window._lookupFpPoly); window._lookupFpPoly = null; }
        if (matched) {
          window._lookupFpPoly = L.polygon(matched.coords, {
            color: '#00e5ff',
            weight: 3,
            fillColor: '#00e5ff',
            fillOpacity: 0.24
          }).addTo(lookupMap);
        }
      }).catch(() => {});
    }
  }

  async function runLookup() {
    const raw = $('lookupInput').value.trim();
    const errEl = $('lookupError');
    const resultBox = $('lookupResultBox');
    const pubListEl = $('lookupPublicResults');
    errEl.classList.add('hidden');
    pubListEl.classList.add('hidden');
    pubListEl.innerHTML = '';

    if (!raw) {
      errEl.textContent = 'Enter a 10-character DIGIPIN, House Name, City, PIN code, or GharPin link.';
      errEl.classList.remove('hidden');
      return;
    }

    let pin = raw;
    let extraName = '';
    if (raw.includes('?')) {
      try {
        const u = new URL(raw);
        if (u.searchParams.get('d')) pin = u.searchParams.get('d');
        if (u.searchParams.get('name')) extraName = u.searchParams.get('name');
      } catch {
        // Fallback below
      }
    }

    // 1. If exact valid DIGIPIN or shared link -> decode + enrich from Public Directory & Saved Houses
    if (DigiPinEngine.isValidDigiPin(pin)) {
      const decoded = DigiPinEngine.getLatLngFromDigiPin(pin);
      let match = loadSavedHouses().find(
        (h) => DigiPinEngine.normalizeDigiPin(h.digiPin) === decoded.raw
      ) || null;
      if (window.GharPinRegistry) {
        const pubMatch = await window.GharPinRegistry.findByDigiPin(decoded.raw);
        if (pubMatch) match = pubMatch;
      }
      if (extraName) match = { ...(match || {}), houseName: extraName };
      showLookupPinOnMap(decoded, match);
      return;
    }

    // 2. Otherwise search Public Directory + local Saved Houses by House Name / City / PIN!
    resultBox.classList.add('hidden');
    const found = [];
    if (window.GharPinRegistry) {
      try {
        const resp = await window.GharPinRegistry.searchPublicHouses(raw);
        (resp.results || []).forEach((r) => found.push({ ...r, source: resp.mode === 'cloud' ? 'Public Directory' : 'Local Preview' }));
      } catch (e) {
        errEl.textContent = e.message || 'Could not search Public Directory.';
        errEl.classList.remove('hidden');
      }
    }

    const ql = raw.toLowerCase();
    loadSavedHouses().forEach((h) => {
      const norm = DigiPinEngine.normalizeDigiPin(h.digiPin);
      if (found.some((x) => x.digipin === norm)) return;
      if (
        (h.houseName || '').toLowerCase().includes(ql) ||
        (h.city || '').toLowerCase().includes(ql) ||
        (h.street || '').toLowerCase().includes(ql) ||
        (h.pincode || '').includes(ql)
      ) {
        found.push({
          digipin: norm,
          digipin_formatted: h.digiPin,
          house_name: h.houseName,
          door_no: h.doorNo,
          street: h.street,
          city: h.city,
          pincode: h.pincode,
          note: h.note,
          lat: h.lat,
          lon: h.lon,
          source: 'My Saved'
        });
      }
    });

    if (!found.length) {
      errEl.textContent = `No houses found matching "${raw}". Try publishing a house first or enter an exact 10-character DIGIPIN.`;
      errEl.classList.remove('hidden');
      return;
    }

    pubListEl.innerHTML = found.map((h, i) => {
      const sub = [h.door_no, h.street, h.city, h.pincode].filter(Boolean).join(', ');
      const canUnpub = window.GharPinRegistry && window.GharPinRegistry.hasOwnEditToken(h.digipin) && h.source !== 'My Saved';
      const vBadge = Number(h.verification_count || 0) > 0
        ? `<span class="reg-pill reg-pill-live" style="margin-left:6px;font-size:0.68rem;">✓ Verified (${h.verification_count})</span>`
        : '';
      return `<div class="pub-result-item">
        <div style="min-width:0; flex:1;">
          <strong style="color:var(--navy); font-size:1rem;">${escapeHtml(h.house_name)}</strong>
          <span style="margin-left:6px; font-family:var(--font-mono); font-size:0.84rem; font-weight:800; color:var(--post-red);">${escapeHtml(h.digipin_formatted)}</span>${vBadge}
          <div style="font-size:0.8rem; color:var(--ink-muted);">${escapeHtml(sub || `GPS: ${h.lat}, ${h.lon}`)} · <em>${escapeHtml(h.source)}</em></div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-navy btn-sm" data-pubview="${i}">View Map</button>
          <a class="btn btn-teal btn-sm" href="${DigiPinEngine.getGoogleMapsDirectionsUrl(h.lat, h.lon)}" target="_blank" rel="noopener">Navigate</a>
          ${canUnpub ? `<button type="button" class="btn btn-ghost btn-sm" data-pubdel="${i}" style="color:var(--post-red);">Unpublish</button>` : ''}
        </div>
      </div>`;
    }).join('');
    pubListEl.classList.remove('hidden');

    pubListEl.querySelectorAll('button[data-pubview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = found[Number(btn.dataset.pubview)];
        showLookupPinOnMap(DigiPinEngine.getLatLngFromDigiPin(h.digipin), h);
      });
    });

    pubListEl.querySelectorAll('button[data-pubdel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const h = found[Number(btn.dataset.pubdel)];
        if (!confirm(`Remove "${h.house_name}" from the Public Directory?`)) return;
        try {
          await window.GharPinRegistry.deleteHouse(h.digipin);
          showToast('Removed from Public Directory.');
          runLookup();
        } catch (e) {
          showToast(e.message || 'Could not remove.');
        }
      });
    });

    // Auto-show the top result on the map!
    showLookupPinOnMap(DigiPinEngine.getLatLngFromDigiPin(found[0].digipin), found[0]);
  }

  // ==================== TAB 3: SAVED HOUSES ====================
  function renderSavedList() {
    const container = $('savedListContainer');
    const filter = ($('savedSearchInput').value || '').trim().toLowerCase();
    const list = loadSavedHouses().filter((h) => {
      if (!filter) return true;
      return (
        (h.houseName || '').toLowerCase().includes(filter) ||
        (h.city || '').toLowerCase().includes(filter) ||
        (h.digiPin || '').toLowerCase().includes(filter) ||
        (h.street || '').toLowerCase().includes(filter)
      );
    });

    if (!list.length) {
      container.innerHTML = `<div class="empty-state">
        <div class="empty-icon">🏡</div>
        <h3>${filter ? 'No matching saved houses' : escapeHtml(tr('emptyTitle', 'No houses saved yet'))}</h3>
        <p>${filter ? 'Try a different search term.' : escapeHtml(tr('emptyDesc', 'Tag your home in under a minute and save it here for instant sharing.'))}</p>
        ${filter ? '' : `<button class="btn btn-primary" id="btnEmptyTagNow">📍 ${escapeHtml(tr('btnTagFirst', 'Tag My First House'))}</button>`}
      </div>`;
      const emptyBtn = $('btnEmptyTagNow');
      if (emptyBtn) emptyBtn.addEventListener('click', () => switchTab('tag'));
      return;
    }

    container.innerHTML = `<div class="saved-grid">${list.map((h) => {
      const doorStreet = [h.doorNo, h.street].filter(Boolean).join(', ');
      const cityPin = [h.city, h.pincode].filter(Boolean).join(' – ');
      const pubBadge = (h.isPublished || (window.GharPinRegistry && window.GharPinRegistry.hasOwnEditToken(DigiPinEngine.normalizeDigiPin(h.digiPin))))
        ? '<span class="reg-pill reg-pill-live" style="font-size:0.68rem;">🟢 Registered Live</span>'
        : '<span class="reg-pill reg-pill-local" style="font-size:0.68rem;">📱 Saved on Phone</span>';

      const plusLine = window.PlusCodeEngine
        ? window.PlusCodeEngine.formatPlusAddress(h.lat, h.lon, h.city).display
        : '';
      return `<div class="saved-card">
        <div class="saved-card-head">
          <div style="min-width:0;">
            <h3>${escapeHtml(h.houseName || 'Unnamed House')}</h3>
            ${h.familyName ? `<div style="font-size:0.78rem;color:var(--muted);margin-top:2px;">👤 ${escapeHtml(h.familyName)}</div>` : ''}
          </div>
          <span class="saved-pin">${escapeHtml(h.digiPin)}</span>
        </div>

        <div class="saved-card-body">
          ${h.photoDataUrl ? `<img src="${h.photoDataUrl}" alt="${escapeHtml(h.houseName)}" class="saved-photo" />` : ''}
          ${plusLine ? `<div class="saved-plus-line">📍 ${escapeHtml(plusLine)}</div>` : ''}
          ${doorStreet ? `<div>${escapeHtml(doorStreet)}</div>` : ''}
          ${cityPin ? `<div>${escapeHtml(cityPin)}</div>` : ''}
          ${h.note ? `<div>🚪 ${escapeHtml(h.note)}</div>` : ''}
          <div style="margin-top:4px;">${pubBadge}</div>
        </div>

        <div class="saved-actions">
          <button class="btn btn-navy btn-sm" data-action="open" data-id="${escapeHtml(h.id)}">Open</button>
          <button class="btn btn-outline btn-sm" data-action="edit" data-id="${escapeHtml(h.id)}">✏️ Rename</button>
          <a class="btn btn-blue btn-sm" href="${DigiPinEngine.getGoogleMapsDirectionsUrl(h.lat, h.lon)}" target="_blank" rel="noopener">Go</a>
          <button class="btn btn-outline btn-sm" data-action="copy" data-id="${escapeHtml(h.id)}">Copy</button>
          <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${escapeHtml(h.id)}" style="color:var(--accent); margin-left:auto;">Delete</button>
        </div>
      </div>`;
    }).join('')}</div>`;

    container.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const all = loadSavedHouses();
        const found = all.find((x) => x.id === id);
        if (!found) return;

        // Avoid duplicate auto-save notice if user taps Open Card from Saved Houses with identical saved house
    if (action === 'open') {
          loadHouseIntoState(found);
          switchTab('tag');
          goToStep(3);
        } else if (action === 'edit') {
          loadHouseIntoState(found);
          switchTab('tag');
          goToStep(2);
        } else if (action === 'copy') {
          copyText(formatFullAddressText(found), `Copied full address for ${found.houseName}`);
        } else if (action === 'delete') {
          if (confirm(`Remove "${found.houseName}" from Saved Houses?`)) {
            saveHousesList(all.filter((x) => x.id !== id));
            const normPin = DigiPinEngine.normalizeDigiPin(found.digiPin);
            if (window.GharPinRegistry && window.GharPinRegistry.hasOwnEditToken(normPin)) {
              window.GharPinRegistry.deleteHouse(normPin).catch(() => {});
            }
            renderSavedList();
            showToast('Removed from Saved Houses.');
          }
        }
      });
    });
  }

  function loadHouseIntoState(house) {
    state.editingId = house.id || null;
    state.isLockedExisting = true; // House number (DIGIPIN) & coords are permanently locked once saved!
    state.userEditedStreet = true;
    state.userEditedCity = true;
    state.userEditedPincode = true;
    state.houseName = house.houseName || '';
    state.customOutline = Array.isArray(house.customOutline) ? house.customOutline : [];
    state.footprintSqM = house.footprintSqM || 0;
    state.footprintSqFt = house.footprintSqFt || 0;
    state.doorNo = house.doorNo || '';
    state.familyName = house.familyName || '';
    state.street = house.street || '';
    state.city = house.city || '';
    state.pincode = house.pincode || '';
    state.note = house.note || '';
    state.photoDataUrl = house.photoDataUrl || '';
    updatePickedLocation(house.lat, house.lon, { pan: true, zoom: 19, reverseGeocode: false });
    syncFormFromState();
  }

  function handleExportSaved() {
    const data = loadSavedHouses();
    if (!data.length) {
      showToast('No saved houses to export yet.');
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gharpin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported!');
  }

  function handleImportSaved(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        if (!Array.isArray(imported)) throw new Error('Invalid file');
        const current = loadSavedHouses();
        const existingIds = new Set(current.map((h) => h.id));
        let added = 0;
        imported.forEach((h) => {
          if (h && h.digiPin && DigiPinEngine.isValidDigiPin(h.digiPin) && !existingIds.has(h.id)) {
            current.push(h);
            added++;
          }
        });
        saveHousesList(current);
        renderSavedList();
        showToast(`Imported ${added} house${added === 1 ? '' : 's'}!`);
      } catch {
        showToast('Could not import — please select a valid GharPin JSON backup.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  // ==================== INCOMING SHARE LINK ====================
  function checkIncomingShareParams() {
    const params = new URLSearchParams(window.location.search);
    const d = params.get('d');
    if (!d || !DigiPinEngine.isValidDigiPin(d)) return false;

    const decoded = DigiPinEngine.getLatLngFromDigiPin(d);
    state.editingId = null;
    state.lat = decoded.latitude;
    state.lon = decoded.longitude;
    state.digiPin = decoded.digiPin;
    state.bounds = decoded.bounds;
    state.houseName = params.get('name') || 'Shared House';
    state.doorNo = params.get('door') || '';
    state.familyName = params.get('fam') || '';
    state.street = params.get('st') || '';
    state.city = params.get('city') || '';
    state.pincode = params.get('pin') || '';
    state.note = params.get('note') || '';
    state.photoDataUrl = '';
    state.sharedMode = true;

    $('sharedBanner').classList.remove('hidden');
    $('sharedBannerTitle').textContent = `Shared House: ${state.houseName}`;
    $('sharedBannerSub').textContent = `Official DIGIPIN: ${state.digiPin}${state.city ? ` · ${state.city}` : ''}`;
    $('sharedNavBtn').href = DigiPinEngine.getGoogleMapsDirectionsUrl(state.lat, state.lon);

    return true;
  }

  // ==================== BIND EVENTS ====================
  function bindEvents() {
    // Navigation
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('brandHome').addEventListener('click', () => switchTab('tag'));

    // Stepper (optional in minimal UI)
    [1, 2, 3].forEach((n) => {
      const s = $(`stepper${n}`);
      if (s) s.addEventListener('click', () => goToStep(n));
    });

    // Step 1 controls
    $('btnUseGps').addEventListener('click', () => handleUseGps({ isStartup: false }));
    $('btnSearchPlace').addEventListener('click', handlePlaceSearch);
    $('placeSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePlaceSearch();
      }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-input-wrap') && !e.target.closest('#btnSearchPlace')) {
        $('searchResults').classList.add('hidden');
      }
    });

    // Collapsible calm UI drawers
    const toggleDrawer = (btnId, boxId) => {
      const b = $(btnId), box = $(boxId);
      if (b && box) b.addEventListener('click', () => box.classList.toggle('hidden'));
    };
    toggleDrawer('btnToggleMapTools', 'mapToolsDrawer');
    toggleDrawer('btnToggleExtras', 'extrasDrawer');
    toggleDrawer('btnTogglePlaqueStudio', 'plaqueStudioDrawer');
    toggleDrawer('btnToggleSavedMore', 'savedMoreBox');

    // Bind ALL layer buttons (floating pills + drawer buttons)
    document.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => switchPickerLayer(btn.dataset.layer));
    });
    document.querySelectorAll('[data-lookup-layer]').forEach((btn) => {
      btn.addEventListener('click', () => switchLookupLayer(btn.dataset.lookupLayer));
    });
    $('btnToggleLandmarks').addEventListener('click', toggleNearbyLandmarks);
    $('btnDrawRoof').addEventListener('click', () => toggleRoofDrawing());
    $('btnRoofUndo').addEventListener('click', () => {
      state.customOutline.pop();
      if (state.customOutline.length) renderCustomRoofOutline();
      else {
        footprintLayerGroup && footprintLayerGroup.clearLayers();
        if ($('roofDrawHint')) $('roofDrawHint').textContent = 'Tap 3+ corners of your house roof on the map';
      }
    });
    $('btnRoofClear').addEventListener('click', () => {
      state.customOutline = [];
      state.footprintSqM = 0;
      state.footprintSqFt = 0;
      footprintLayerGroup && footprintLayerGroup.clearLayers();
      if ($('roofDrawHint')) $('roofDrawHint').textContent = 'Tap 3+ corners of your house roof on the map';
      scheduleHouseFootprint(state.lat, state.lon);
    });
    $('btnRoofDone').addEventListener('click', () => toggleRoofDrawing(true));

    document.querySelectorAll('.chip-btn[data-lat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lat = parseFloat(btn.dataset.lat);
        const lon = parseFloat(btn.dataset.lon);
        const label = btn.dataset.label || '';
        const pin = btn.dataset.pin || '';
        if (label) state.city = label;
        if (pin) state.pincode = pin;
        updatePickedLocation(lat, lon, { pan: true, zoom: 18, reverseGeocode: false });
        setStep1Status('info', `<span>📍</span><span>Example loaded: <strong>${escapeHtml(label)}</strong>. Drag the pin onto any rooftop to see its exact DIGIPIN!</span>`);
      });
    });

    $('btnCopyLivePin').addEventListener('click', () => copyText(state.digiPin, `Copied DIGIPIN: ${state.digiPin}`));
    $('btnToStep2').addEventListener('click', async () => {
      if (state.isLockedExisting) {
        goToStep(2);
        return;
      }
      const normPin = DigiPinEngine.normalizeDigiPin(state.digiPin);
      const localMatch = loadSavedHouses().find((h) => DigiPinEngine.normalizeDigiPin(h.digiPin) === normPin);
      if (localMatch) {
        showToast(`🔒 House ${state.digiPin} is already saved — opening Rename Mode.`);
        loadHouseIntoState(localMatch);
        goToStep(2);
        return;
      }
      // Check live Public Directory so duplicate house numbers can NEVER be overwritten or re-saved!
      if (window.GharPinRegistry && window.GharPinRegistry.isCloudConfigured()) {
        const btn = $('btnToStep2');
        const oldLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Checking house number…';
        try {
          const existing = await window.GharPinRegistry.findByDigiPin(normPin);
          if (existing) {
            const isOwner = window.GharPinRegistry.hasOwnEditToken(normPin);
            if (!isOwner) {
              setStep1Status(
                'error',
                `<span>🔒</span><span>House number <strong>${escapeHtml(state.digiPin)}</strong> is permanently registered as <strong>"${escapeHtml(existing.house_name)}"</strong>. House numbers cannot be rewritten or saved again.</span>`
              );
              btn.disabled = false;
              btn.textContent = oldLabel;
              return;
            }
            loadHouseIntoState({
              id: null,
              houseName: existing.house_name,
              doorNo: existing.door_no,
              familyName: '',
              street: existing.street,
              city: existing.city,
              pincode: existing.pincode,
              note: existing.note,
              lat: existing.lat,
              lon: existing.lon,
              digiPin: existing.digipin_formatted
            });
            showToast('🔒 House number locked — opening Rename Mode.');
          }
        } catch {
          // Proceed cleanly if offline
        } finally {
          btn.disabled = false;
          btn.textContent = oldLabel;
        }
      }
      goToStep(2);
    });

    // Step 2 controls — track manual edits so auto-geocode never overwrites what user typed
    $('inputStreet').addEventListener('input', () => { state.userEditedStreet = true; });
    $('inputCity').addEventListener('input', () => { state.userEditedCity = true; });
    $('inputPincode').addEventListener('input', () => { state.userEditedPincode = true; });
    ['inputHouseName', 'inputDoorNo', 'inputFamilyName', 'inputStreet', 'inputCity', 'inputPincode', 'inputNote']
      .forEach((id) => {
        $(id).addEventListener('input', updateLiveCardPreview);
      });
    $('inputPhoto').addEventListener('change', handlePhotoUpload);
    $('btnRemovePhoto').addEventListener('click', () => {
      state.photoDataUrl = '';
      $('inputPhoto').value = '';
      $('photoPreviewImg').classList.add('hidden');
      $('btnRemovePhoto').classList.add('hidden');
      updateLiveCardPreview();
    });
    $('btnBackToStep1').addEventListener('click', () => goToStep(1));
    $('btnToStep3').addEventListener('click', () => goToStep(3));

    // Step 3 controls
    $('btnCopyPinInline').addEventListener('click', () => {
      const plus = window.PlusCodeEngine
        ? window.PlusCodeEngine.formatPlusAddress(state.lat, state.lon, state.city).display
        : '';
      copyText(plus ? `${plus}\nDIGIPIN: ${state.digiPin}` : state.digiPin, `Copied ${plus || state.digiPin}`);
    });
    $('qrModeMaps').addEventListener('click', () => {
      state.qrMode = 'maps';
      renderFinalCard();
      renderPlaqueCanvas();
    });
    $('qrModeCard').addEventListener('click', () => {
      state.qrMode = 'card';
      renderFinalCard();
      renderPlaqueCanvas();
    });
    $('btnPublishRegistry').addEventListener('click', handlePublishToRegistry);
    $('btnShareWhatsapp').addEventListener('click', shareOnWhatsapp);
    $('btnOpenRegistrySettings').addEventListener('click', () => {
      const cfg = window.GharPinRegistry.loadConfig();
      $('inputSupabaseUrl').value = cfg.url || '';
      $('inputSupabaseKey').value = cfg.anonKey || '';
      $('registryTestMsg').classList.add('hidden');
      $('registrySettingsModal').classList.remove('hidden');
    });
    $('btnCloseRegistryModal').addEventListener('click', () => $('registrySettingsModal').classList.add('hidden'));
    $('registrySettingsModal').addEventListener('click', (e) => {
      if (e.target === $('registrySettingsModal')) $('registrySettingsModal').classList.add('hidden');
    });
    $('btnSaveRegistryConfig').addEventListener('click', async () => {
      const msg = $('registryTestMsg');
      window.GharPinRegistry.saveConfig($('inputSupabaseUrl').value, $('inputSupabaseKey').value);
      msg.className = 'status-banner status-info';
      msg.textContent = 'Testing connection to Supabase…';
      msg.classList.remove('hidden');
      try {
        await window.GharPinRegistry.testConnection();
        msg.className = 'status-banner status-success';
        msg.textContent = '✅ Connected! Public Directory is now LIVE across all phones.';
        refreshRegistryStatusUI();
      } catch (e) {
        msg.className = 'status-banner status-error';
        msg.textContent = e.message;
        refreshRegistryStatusUI();
      }
    });
    $('btnClearRegistryConfig').addEventListener('click', () => {
      window.GharPinRegistry.saveConfig('', '');
      $('inputSupabaseUrl').value = '';
      $('inputSupabaseKey').value = '';
      $('registryTestMsg').className = 'status-banner status-warn';
      $('registryTestMsg').textContent = 'Switched to Local Preview Mode on this phone.';
      $('registryTestMsg').classList.remove('hidden');
      refreshRegistryStatusUI();
    });
    $('btnPublishGmaps').addEventListener('click', openGmapsPublishModal);
    $('btnCloseGmapsModal').addEventListener('click', closeGmapsPublishModal);
    $('btnCopyGmapsPack').addEventListener('click', () => {
      copyText(buildGoogleMapsSubmissionPack(getCurrentHouseObject()), 'Google Maps address pack copied!');
    });
    $('gmapsPublishModal').addEventListener('click', (e) => {
      if (e.target === $('gmapsPublishModal')) closeGmapsPublishModal();
    });
    $('btnCopyAddress').addEventListener('click', () => copyText(formatFullAddressText(getCurrentHouseObject()), 'Full house address copied!'));
    $('btnCopyShareLink').addEventListener('click', () => copyText(buildShareUrl(getCurrentHouseObject()), 'Shareable house link copied!'));
    $('btnSaveHouse').addEventListener('click', () => saveCurrentHouseToLocal({ silent: false, alsoPublish: true }));
    $('btnPrintCard').addEventListener('click', () => window.print());
    $('btnDownloadPlaque').addEventListener('click', downloadPlaquePng);
    $('btnBackToStep2').addEventListener('click', () => goToStep(2));
    $('btnTagAnother').addEventListener('click', resetForNewHouse);

    document.querySelectorAll('.swatch-btn[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.swatch-btn[data-theme]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.plaqueTheme = btn.dataset.theme;
        renderPlaqueCanvas();
      });
    });

    // Shared banner actions
    $('sharedSaveBtn').addEventListener('click', saveCurrentHouseToLocal);
    $('sharedDismissBtn').addEventListener('click', () => {
      window.history.replaceState({}, '', window.location.pathname);
      resetForNewHouse();
    });

    // Tab 2 Lookup controls
    $('btnLookup').addEventListener('click', runLookup);

    // Neighborhood Street-Number Grid controls
    $('btnGridRefresh').addEventListener('click', scanNeighborhoodGrid);
    $('btnGridExportGeo').addEventListener('click', exportGridGeoJson);
    $('gridImportGeoInput').addEventListener('change', handleGridGeoJsonImport);
    $('btnGridAddMode').addEventListener('click', () => {
      gridAddMode = !gridAddMode;
      const btn = $('btnGridAddMode');
      btn.classList.toggle('active', gridAddMode);
      btn.style.background = gridAddMode ? 'var(--teal)' : '';
      btn.style.color = gridAddMode ? '#fff' : '';
      btn.textContent = gridAddMode ? '✓ Tapping Roofs' : '+ Roof';
      $('gridTapHintBar').classList.toggle('hidden', !gridAddMode);
      if (gridMap) gridMap.getContainer().style.cursor = gridAddMode ? 'crosshair' : '';
      if (gridAddMode) showToast('Tap each house once to place a blue block (duplicates are blocked!).');
    });
    $('btnGridDoneTapping').addEventListener('click', () => {
      gridAddMode = false;
      const btn = $('btnGridAddMode');
      btn.classList.remove('active');
      btn.style.background = '';
      btn.style.color = '';
      btn.textContent = '+ Roof';
      $('gridTapHintBar').classList.add('hidden');
      if (gridMap) gridMap.getContainer().style.cursor = '';
    });
    $('btnGridUndo').addEventListener('click', () => {
      if (!gridCustomBlocks.length) {
        showToast('Nothing to undo — no manual roof blocks added.');
        return;
      }
      const removed = gridCustomBlocks.pop();
      saveCustomGridBlocks(gridCustomBlocks);
      gridBuildings = gridBuildings.filter((b) => b.id !== removed.id);
      if (gridSelectedId === removed.id) {
        gridSelectedId = null;
        $('gridHouseSheet').classList.add('hidden');
      }
      renderNeighborhoodGrid();
      const status = $('gridStatusText');
      if (status) status.textContent = `Undid last roof. ${gridBuildings.length} blocks remaining.`;
      showToast('↩ Undid last roof block');
    });
    $('btnGridClearManual').addEventListener('click', () => {
      if (!gridCustomBlocks.length) {
        showToast('No manual roof blocks to clear.');
        return;
      }
      if (!confirm(`Clear all ${gridCustomBlocks.length} manually added roof blocks?`)) return;
      const manualIds = new Set(gridCustomBlocks.map((b) => b.id));
      gridCustomBlocks = [];
      saveCustomGridBlocks([]);
      gridBuildings = gridBuildings.filter((b) => !manualIds.has(b.id) && !b.isManual);
      gridSelectedId = null;
      $('gridHouseSheet').classList.add('hidden');
      renderNeighborhoodGrid();
      showToast('Cleared all manual roof blocks.');
    });
    $('gridStreetNameInput').addEventListener('input', (e) => {
      saveGridStreetName(e.target.value);
      if (gridSelectedHouse) {
        $('gridSheetStreet').textContent = gridStreetName ? `🛣️ ${gridStreetName}` : '';
        $('gridSheetStreet').classList.toggle('hidden', !gridStreetName);
      }
    });
    $('btnGridSaveCustomNum').addEventListener('click', () => {
      if (!gridSelectedHouse) return;
      const val = $('gridCustomNumInput').value.trim();
      const { b, reg } = gridSelectedHouse;
      if (!val) {
        delete gridCustomNums[b.rawPin];
        delete gridCustomNums[b.id];
      } else {
        gridCustomNums[b.rawPin] = val;
        gridCustomNums[b.id] = val;
      }
      saveCustomGridNums(gridCustomNums);
      openGridHouseSheet(b, reg);
      showToast(val ? `House number set to #${val}!` : 'Reverted to automatic number.');
    });
    $('btnGridDeleteBlock').addEventListener('click', () => {
      if (!gridSelectedHouse || !gridSelectedHouse.b.isManual) return;
      const id = gridSelectedHouse.b.id;
      gridCustomBlocks = gridCustomBlocks.filter((x) => x.id !== id);
      saveCustomGridBlocks(gridCustomBlocks);
      gridBuildings = gridBuildings.filter((x) => x.id !== id);
      gridSelectedId = null;
      $('gridHouseSheet').classList.add('hidden');
      renderNeighborhoodGrid();
      showToast('Removed house block.');
    });
    document.querySelectorAll('[data-grid-base]').forEach((btn) => {
      btn.addEventListener('click', () => switchGridBaseLayer(btn.dataset.gridBase));
    });
    $('btnGridGps').addEventListener('click', () => {
      initGridMap();
      if (gridMap) {
        gridMap.setView([state.lat, state.lon], 18);
        scanNeighborhoodGrid();
      }
    });
    $('gridStartNum').addEventListener('input', () => {
      if (gridBuildings.length) renderNeighborhoodGrid();
    });
    document.querySelectorAll('[data-grid-label]').forEach((btn) => {
      btn.addEventListener('click', () => {
        gridLabelMode = btn.dataset.gridLabel;
        document.querySelectorAll('[data-grid-label]').forEach((b) => b.classList.toggle('active', b === btn));
        renderNeighborhoodGrid();
      });
    });
    $('btnCloseGridSheet').addEventListener('click', () => {
      gridSelectedId = null;
      $('gridHouseSheet').classList.add('hidden');
      renderNeighborhoodGrid();
    });
    $('btnGridTagSelected').addEventListener('click', () => {
      if (!gridSelectedHouse) return;
      const { b, reg } = gridSelectedHouse;
      state.customOutline = b.coords;
      state.footprintSqM = b.areaSqM;
      state.footprintSqFt = b.areaSqFt;
      if (reg) {
        loadHouseIntoState({
          id: null,
          houseName: reg.house_name,
          doorNo: reg.door_no || String(b.streetNum),
          familyName: '',
          street: reg.street || '',
          city: reg.city || state.city,
          pincode: reg.pincode || state.pincode,
          note: reg.note || '',
          lat: b.center[0],
          lon: b.center[1],
          digiPin: b.digiPin,
          customOutline: b.coords
        });
      } else {
        state.isLockedExisting = false;
        state.editingId = null;
        const customNum = gridCustomNums[b.rawPin] || gridCustomNums[b.id] || String(b.streetNum);
        state.doorNo = `#${customNum}`;
        if (gridStreetName) {
          state.street = gridStreetName;
          state.userEditedStreet = true;
        }
        state.houseName = b.name || '';
        updatePickedLocation(b.center[0], b.center[1], { pan: true, zoom: 18, reverseGeocode: true });
      }
      switchTab('tag');
      goToStep(2);
    });
    $('lookupInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runLookup();
      }
    });
    $('lookupCopyCoordsBtn').addEventListener('click', () => {
      if (currentLookupResult) {
        copyText(`${currentLookupResult.latitude}, ${currentLookupResult.longitude}`, 'Coordinates copied!');
      }
    });
    $('lookupVerifyBtn').addEventListener('click', async () => {
      if (!currentLookupResult || !window.GharPinRegistry) return;
      try {
        const res = await window.GharPinRegistry.verifyHouse(currentLookupResult.raw);
        showToast(res.already_verified
          ? `Already confirmed (${res.verification_count} total).`
          : `Confirmed accurate! ✓ (${res.verification_count} verified)`);
        const baseTitle = currentLookupResult.houseName
          ? `${currentLookupResult.houseName} · ${currentLookupResult.digiPin}`
          : currentLookupResult.digiPin;
        $('lookupHouseTitle').textContent = `${baseTitle}  ✓ Verified (${res.verification_count})`;
      } catch (e) {
        showToast(e.message || 'Could not confirm right now.');
      }
    });
    $('lookupReportBtn').addEventListener('click', async () => {
      if (!currentLookupResult || !window.GharPinRegistry) return;
      const reason = prompt('Why are you reporting this pin? (e.g. Wrong gate, spam name)', 'Wrong pin location');
      if (!reason) return;
      try {
        const res = await window.GharPinRegistry.reportHouse(currentLookupResult.raw, reason);
        showToast(res.already_reported ? 'You already reported this pin.' : 'Thank you — report recorded for review.');
      } catch (e) {
        showToast(e.message || 'Could not submit report.');
      }
    });
    $('lookupNameItBtn').addEventListener('click', () => {
      if (currentLookupResult) {
        state.editingId = null;
        state.houseName = currentLookupResult.houseName || '';
        updatePickedLocation(currentLookupResult.latitude, currentLookupResult.longitude, { pan: true, zoom: 19, reverseGeocode: true });
        switchTab('tag');
        goToStep(2);
      }
    });

    // Tab 3 Saved Houses controls
    $('savedSearchInput').addEventListener('input', renderSavedList);
    $('btnExportSaved').addEventListener('click', handleExportSaved);
    $('importSavedInput').addEventListener('change', handleImportSaved);
  }

  // ==================== INIT ====================
  window.onGharPinLanguageChange = function () {
    if (state.step === 3) {
      renderFinalCard();
      renderPlaqueCanvas();
    }
    if (state.activeTab === 'saved') {
      renderSavedList();
    }
  };

  function init() {
    updateSavedBadge();
    const isShared = checkIncomingShareParams();
    initPickerMap();
    bindEvents();

    if (window.GharPinI18n && window.GharPinI18n.init) {
      window.GharPinI18n.init();
    }
    refreshRegistryStatusUI();

    if (isShared) {
      syncFormFromState();
      goToStep(3);
    } else {
      updateLiveCardPreview();
      // Always automatically lock onto the user's exact GPS location on startup
      setTimeout(() => handleUseGps({ isStartup: true }), 350);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
