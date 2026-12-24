/**
 * GharPin i18n Engine — All 22 Scheduled Languages of India + English (23 total)
 * 100% offline client-side localization with RTL support (Urdu & Kashmiri).
 */
(function (global) {
  'use strict';

  const LANG_STORAGE_KEY = 'gharpin_lang_v1';

  const LANGUAGES = [
    { code: 'en', name: 'English', native: 'English', dir: 'ltr', region: 'All India' },
    { code: 'hi', name: 'Hindi', native: 'हिन्दी', dir: 'ltr', region: 'North & Central India' },
    { code: 'bn', name: 'Bengali', native: 'বাংলা', dir: 'ltr', region: 'West Bengal, Tripura, Assam' },
    { code: 'te', name: 'Telugu', native: 'తెలుగు', dir: 'ltr', region: 'Andhra Pradesh, Telangana' },
    { code: 'mr', name: 'Marathi', native: 'मराठी', dir: 'ltr', region: 'Maharashtra, Goa' },
    { code: 'ta', name: 'Tamil', native: 'தமிழ்', dir: 'ltr', region: 'Tamil Nadu, Puducherry' },
    { code: 'ur', name: 'Urdu', native: 'اردو', dir: 'rtl', region: 'Pan-India, J&K, Telangana, UP' },
    { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', dir: 'ltr', region: 'Gujarat, Dadra & Daman' },
    { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', dir: 'ltr', region: 'Karnataka' },
    { code: 'ml', name: 'Malayalam', native: 'മലയാളം', dir: 'ltr', region: 'Kerala, Lakshadweep' },
    { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', dir: 'ltr', region: 'Odisha' },
    { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', dir: 'ltr', region: 'Punjab, Chandigarh' },
    { code: 'as', name: 'Assamese', native: 'অসমীয়া', dir: 'ltr', region: 'Assam' },
    { code: 'mai', name: 'Maithili', native: 'मैथिली', dir: 'ltr', region: 'Bihar, Jharkhand' },
    { code: 'sat', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', dir: 'ltr', region: 'Jharkhand, Odisha, WB' },
    { code: 'ks', name: 'Kashmiri', native: 'کٲشُر', dir: 'rtl', region: 'Jammu & Kashmir' },
    { code: 'ne', name: 'Nepali', native: 'नेपाली', dir: 'ltr', region: 'Sikkim, Darjeeling' },
    { code: 'sd', name: 'Sindhi', native: 'सिन्धी', dir: 'ltr', region: 'Gujarat, Maharashtra, Rajasthan' },
    { code: 'kok', name: 'Konkani', native: 'कोंकणी', dir: 'ltr', region: 'Goa, Karnataka, Kerala' },
    { code: 'doi', name: 'Dogri', native: 'डोगरी', dir: 'ltr', region: 'Jammu & Kashmir, Himachal' },
    { code: 'mni', name: 'Manipuri', native: 'ꯃꯩꯇꯩꯂꯣꯟ', dir: 'ltr', region: 'Manipur' },
    { code: 'brx', name: 'Bodo', native: "बर'", dir: 'ltr', region: 'Assam (Bodoland)' },
    { code: 'sa', name: 'Sanskrit', native: 'संस्कृतम्', dir: 'ltr', region: 'Classical / All India' }
  ];

  // English master dictionary (all fallback keys)
  const EN = {
    brandSub: 'Official DIGIPIN + House Name',
    navTag: 'Tag House',
    navFind: 'Find House',
    navSaved: 'Saved',
    heroTitle: 'Give every house in India an exact digital address.',
    heroDesc: 'In 3 easy steps, generate your house’s official 10-character DIGIPIN (4 m × 4 m accuracy), add your House Name, and share a QR card or printable gate nameplate.',
    officialPill: 'India Post DIGIPIN Standard',

    stepLabel1: 'Step 1',
    stepLabel2: 'Step 2',
    stepLabel3: 'Step 3',
    stepTitle1: 'Pin Your House',
    stepTitle2: 'Add House Name',
    stepTitle3: 'Share & Print Card',

    s1Heading: 'Step 1 — Point to your house or main gate',
    s1Desc: 'Tap the red button to use your phone’s GPS, or search your town/area, then drag the pin directly onto your rooftop or front gate on Satellite view.',
    btnGps: 'Use My Current Location',
    searchPh: 'Area, village, PIN code, or DIGIPIN...',
    btnSearch: 'Search',
    s1Hint: 'Switch to Satellite view to see your roof clearly, then tap anywhere or drag the red pin right onto your gate.',
    layerSat: 'Satellite',
    layerStreet: 'Street',
    mapTip: 'Tap map or drag pin onto your gate (~4 m accuracy)',
    tryExample: 'Try an example:',
    livePinLabel: 'Official DIGIPIN (Generated Live on Your Device)',
    btnCopyNum: 'Copy Number',
    btnToStep2: 'Next: Add House Name →',

    s2Heading: 'Step 2 — Add your House Name & simple details',
    s2Desc: 'Give your house a clear name so family, guests, couriers, and emergency services recognize it right away.',
    lblHouseName: 'House Name',
    reqBadge: 'Required',
    optBadge: '(Optional)',
    phHouseName: 'e.g. Shanti Niwas, Lakshmi Villa, Khan Manzil',
    lblDoorNo: 'House / Plot / Flat No.',
    lblFamily: 'Family / Owner Name',
    lblStreet: 'Street / Colony / Village & Landmark',
    lblCity: 'City / Town / District',
    lblPincode: '6-Digit Postal PIN Code',
    lblNote: 'Delivery / Gate Note',
    phNote: 'e.g. Blue iron gate, ring left bell twice, lane opposite temple.',
    lblPhoto: 'Gate / House Photo',
    btnRemove: 'Remove',
    previewLabel: 'Live Address Card Preview',
    cardPinLabel: 'Official Digital Address Number',
    btnBackMap: '← Back to Map',
    btnToStep3: 'Create My House Card ✓',

    s3Heading: 'Step 3 — Your official digital house card is ready!',
    s3Desc: 'Save it, share it on WhatsApp, send the QR code to guests or delivery apps, or print the nameplate for your gate.',
    btnCopy: 'Copy',
    qrMapsCap: 'Scan to open in Google Maps',
    qrCardCap: 'Scan to open House Card',
    qrOpensLabel: 'QR Code opens:',
    qrModeMaps: 'Google Maps Pin',
    qrModeCard: 'GharPin House Card Link',
    btnWhatsapp: 'Share on WhatsApp',
    btnPublishGmaps: 'Add House to Public Google Maps',
    btnCopyAddr: 'Copy Full Address',
    btnCopyLink: 'Copy House Link',
    btnOpenMaps: 'Open in Google Maps',
    btnSaveHouse: 'Save to My Houses',
    btnPrint: 'Print House Address Card / Gate QR',
    plaqueTitle: 'Printable Gate Nameplate',
    plaqueDesc: 'Download a high-resolution PNG sign you can print, laminate, or give to a signboard shop.',
    themeNavy: 'Modern Navy',
    themeBrass: 'Classic Brass',
    themeMinimal: 'Clean White',
    btnDownloadPlaque: 'Download Nameplate Image (PNG)',
    btnEditDetails: '← Edit House Name / Details',
    btnTagAnother: '+ Tag Another House',
    plaqueHeader: 'INDIA DIGITAL HOUSE ADDRESS  •  DIGIPIN',
    plaquePinLabel: 'OFFICIAL DIGIPIN NUMBER',
    plaqueScan: 'SCAN FOR DIRECTIONS',

    findHeading: 'Find any house by DIGIPIN or GharPin link',
    findDesc: 'Enter a 10-character DIGIPIN (like 39J-49L-L8T4) or paste a shared GharPin link to locate the exact 4 m × 4 m gate box.',
    lookupPh: 'e.g. 39J-49L-L8T4 or paste shared link',
    btnLocate: 'Locate House',
    exactMatch: 'Exact DIGIPIN Match',
    btnNavigate: 'Navigate (Google Maps)',
    btnCopyCoords: 'Copy Coordinates',
    btnNameIt: 'Add House Name',
    exp1Title: 'Government Open Standard',
    exp1Desc: 'DIGIPIN was built by India Post, IIT Hyderabad, and NRSC/ISRO. Every 10-character code maps to a unique ~3.8 m × 3.8 m square across India.',
    exp2Title: 'No Confusing Letters',
    exp2Desc: 'Uses only 16 symbols: 2–9 and C, F, J, K, L, M, P, T — never confusing 0/O or 1/I.',
    exp3Title: 'Private & Works Offline',
    exp3Desc: 'DIGIPIN math happens locally on your phone. Your location and house name are never tracked.',

    savedHeading: 'My Saved Houses',
    savedDesc: 'Keep your home, parents’ house, shop, farm, or friends’ houses saved on this device for one-tap sharing.',
    savedFilterPh: 'Filter by house name, city, or DIGIPIN...',
    btnExport: 'Export Backup (JSON)',
    btnImport: 'Import Backup',
    emptyTitle: 'No houses saved yet',
    emptyDesc: 'Tag your home in under a minute and save it here for instant sharing.',
    btnTagFirst: 'Tag My First House',
    btnOpenCard: 'Open Card',
    btnDelete: 'Delete',

    langModalTitle: 'Choose Language / भाषा चुनें',
    langSearchPh: 'Search language (e.g. Hindi, తెలుగు, മലയാളം)...',
    closeLabel: 'Close',
    errHouseName: 'Please enter your House Name (for example: Shanti Niwas or Lakshmi Villa).',
    errPincode: 'Postal PIN Code should be exactly 6 digits (or leave it blank).'
  };

  const DICTS = { en: EN };

  function registerDict(code, translations) {
    DICTS[code] = Object.assign({}, EN, translations || {});
  }

  let currentLang = 'en';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved)) {
      currentLang = saved;
    }
  } catch {
    // ignore storage errors
  }

  function getLangMeta(code) {
    return LANGUAGES.find((l) => l.code === (code || currentLang)) || LANGUAGES[0];
  }

  function t(key) {
    const dict = DICTS[currentLang] || EN;
    return dict[key] !== undefined ? dict[key] : (EN[key] || key);
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el && value !== undefined) el.textContent = value;
  }

  function setAttr(id, attr, value) {
    const el = document.getElementById(id);
    if (el && value !== undefined) el.setAttribute(attr, value);
  }

  function setTextWithIcon(id, icon, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = `${icon} ${text}`;
  }

  function applyTranslations() {
    const meta = getLangMeta(currentLang);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir || 'ltr';

    // Update header language button label
    const langBtnLabel = document.getElementById('langBtnLabel');
    if (langBtnLabel) langBtnLabel.textContent = meta.native;

    // Header & Nav
    setText('brandSub', t('brandSub'));
    setTextWithIcon('navTag', '📍', t('navTag'));
    setTextWithIcon('navFind', '🔎', t('navFind'));
    const navSaved = document.getElementById('navSaved');
    if (navSaved) {
      const badge = document.getElementById('savedCountBadge');
      const count = badge ? badge.textContent : '0';
      navSaved.innerHTML = `💾 ${escapeSimple(t('navSaved'))} <span class="nav-badge" id="savedCountBadge">${escapeSimple(count)}</span>`;
    }

    // Hero
    setText('heroTitle', t('heroTitle'));
    setText('heroDesc', t('heroDesc'));
    setText('officialPillText', t('officialPill'));

    // Stepper
    setText('stepLabel1', t('stepLabel1'));
    setText('stepLabel2', t('stepLabel2'));
    setText('stepLabel3', t('stepLabel3'));
    setText('stepTitle1', t('stepTitle1'));
    setText('stepTitle2', t('stepTitle2'));
    setText('stepTitle3', t('stepTitle3'));

    // Step 1
    setText('s1Heading', t('s1Heading'));
    setText('s1Desc', t('s1Desc'));
    setTextWithIcon('btnUseGps', '📡', t('btnGps'));
    setAttr('placeSearchInput', 'placeholder', t('searchPh'));
    setText('btnSearchPlace', t('btnSearch'));
    setText('s1HintText', t('s1Hint'));
    setText('layerSatBtn', t('layerSat'));
    setText('layerStreetBtn', t('layerStreet'));
    setText('mapTip', t('mapTip'));
    setText('tryExampleLabel', t('tryExample'));
    setText('livePinLabel', t('livePinLabel'));
    setTextWithIcon('btnCopyLivePin', '📋', t('btnCopyNum'));
    setText('btnToStep2', t('btnToStep2'));

    // Step 2
    setText('s2Heading', t('s2Heading'));
    setText('s2Desc', t('s2Desc'));
    setText('lblHouseNameText', t('lblHouseName'));
    setText('reqBadge', t('reqBadge'));
    setAttr('inputHouseName', 'placeholder', t('phHouseName'));
    setText('lblDoorNoText', t('lblDoorNo'));
    setText('lblFamilyText', t('lblFamily'));
    setText('lblStreetText', t('lblStreet'));
    setText('lblCityText', t('lblCity'));
    setText('lblPincodeText', t('lblPincode'));
    setText('lblNoteText', t('lblNote'));
    setAttr('inputNote', 'placeholder', t('phNote'));
    setText('lblPhotoText', t('lblPhoto'));
    document.querySelectorAll('.opt-tag').forEach((el) => {
      el.textContent = t('optBadge');
    });
    setText('btnRemovePhoto', t('btnRemove'));
    setText('previewLabel', t('previewLabel'));
    setText('previewPinLabel', t('cardPinLabel'));
    setText('btnBackToStep1', t('btnBackMap'));
    setText('btnToStep3', t('btnToStep3'));

    // Step 3
    setText('s3Heading', t('s3Heading'));
    setText('s3Desc', t('s3Desc'));
    setText('finalPinLabel', t('cardPinLabel'));
    setText('btnCopyPinInline', t('btnCopy'));
    setText('qrOpensLabel', t('qrOpensLabel'));
    setText('qrModeMaps', t('qrModeMaps'));
    setText('qrModeCard', t('qrModeCard'));
    setTextWithIcon('btnShareWhatsapp', '💬', t('btnWhatsapp'));
    setTextWithIcon('btnPublishGmaps', '🌍', t('btnPublishGmaps'));
    setTextWithIcon('btnCopyAddress', '📋', t('btnCopyAddr'));
    setTextWithIcon('btnCopyShareLink', '🔗', t('btnCopyLink'));
    setTextWithIcon('btnOpenGmaps', '🧭', t('btnOpenMaps'));
    setTextWithIcon('btnSaveHouse', '💾', t('btnSaveHouse'));
    setTextWithIcon('btnPrintCard', '🖨️', t('btnPrint'));
    setText('plaqueTitle', t('plaqueTitle'));
    setText('plaqueDesc', t('plaqueDesc'));
    setText('themeNavyLabel', t('themeNavy'));
    setText('themeBrassLabel', t('themeBrass'));
    setText('themeMinimalLabel', t('themeMinimal'));
    setTextWithIcon('btnDownloadPlaque', '⬇️', t('btnDownloadPlaque'));
    setText('btnBackToStep2', t('btnEditDetails'));
    setText('btnTagAnother', t('btnTagAnother'));

    // Tab 2: Find House
    setText('findHeading', t('findHeading'));
    setText('findDesc', t('findDesc'));
    setAttr('lookupInput', 'placeholder', t('lookupPh'));
    setTextWithIcon('btnLookup', '🔎', t('btnLocate'));
    setText('exactMatchLabel', t('exactMatch'));
    setTextWithIcon('lookupGmapsBtn', '🧭', t('btnNavigate'));
    setTextWithIcon('lookupCopyCoordsBtn', '📋', t('btnCopyCoords'));
    setTextWithIcon('lookupNameItBtn', '✏️', t('btnNameIt'));
    setTextWithIcon('exp1Title', '🇮🇳', t('exp1Title'));
    setText('exp1Desc', t('exp1Desc'));
    setTextWithIcon('exp2Title', '🚫', t('exp2Title'));
    setText('exp2Desc', t('exp2Desc'));
    setTextWithIcon('exp3Title', '🔒', t('exp3Title'));
    setText('exp3Desc', t('exp3Desc'));

    // Tab 3: Saved
    setText('savedHeading', t('savedHeading'));
    setText('savedDesc', t('savedDesc'));
    setAttr('savedSearchInput', 'placeholder', t('savedFilterPh'));
    setTextWithIcon('btnExportSaved', '⬇️', t('btnExport'));
    setText('importLabelText', `⬆️ ${t('btnImport')}`);

    // Language modal
    setText('langModalTitle', t('langModalTitle'));
    setAttr('langSearchInput', 'placeholder', t('langSearchPh'));

    // Notify app.js to refresh dynamic bits (QR caption, plaque, saved cards)
    if (typeof global.onGharPinLanguageChange === 'function') {
      global.onGharPinLanguageChange(currentLang);
    }
  }

  function escapeSimple(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function setLanguage(code) {
    if (!LANGUAGES.some((l) => l.code === code)) return;
    currentLang = code;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, code);
    } catch {
      // ignore
    }
    applyTranslations();
  }

  function renderLanguageList(filterText) {
    const listEl = document.getElementById('langGridList');
    if (!listEl) return;
    const q = (filterText || '').trim().toLowerCase();
    const filtered = LANGUAGES.filter((l) => {
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.native.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
      );
    });

    listEl.innerHTML = filtered.map((l) => {
      const activeClass = l.code === currentLang ? ' active' : '';
      return `<button type="button" class="lang-option${activeClass}" data-lang="${l.code}">
        <span class="lang-native" dir="${l.dir}">${escapeSimple(l.native)}</span>
        <span class="lang-eng">${escapeSimple(l.name)} · <span class="lang-region">${escapeSimple(l.region)}</span></span>
      </button>`;
    }).join('');

    listEl.querySelectorAll('.lang-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        setLanguage(btn.dataset.lang);
        closeLangModal();
      });
    });
  }

  function openLangModal() {
    const modal = document.getElementById('langModal');
    if (!modal) return;
    const search = document.getElementById('langSearchInput');
    if (search) search.value = '';
    renderLanguageList('');
    modal.classList.remove('hidden');
  }

  function closeLangModal() {
    const modal = document.getElementById('langModal');
    if (modal) modal.classList.add('hidden');
  }

  function init() {
    const openBtn = document.getElementById('btnOpenLang');
    const closeBtn = document.getElementById('btnCloseLang');
    const modal = document.getElementById('langModal');
    const search = document.getElementById('langSearchInput');

    if (openBtn) openBtn.addEventListener('click', openLangModal);
    if (closeBtn) closeBtn.addEventListener('click', closeLangModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeLangModal();
      });
    }
    if (search) {
      search.addEventListener('input', () => renderLanguageList(search.value));
    }

    applyTranslations();
  }

  global.GharPinI18n = {
    LANGUAGES,
    registerDict,
    getLanguage: () => currentLang,
    getLangMeta,
    setLanguage,
    t,
    applyTranslations,
    openLangModal,
    closeLangModal,
    init
  };
})(typeof window !== 'undefined' ? window : globalThis);
