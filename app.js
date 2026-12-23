(function () {
  'use strict';

  var DATA = window.OFFERTE_CIBO || {};
  var DEALS = Array.isArray(DATA.deals) ? DATA.deals : [];
  var CATEGORY_LABELS = DATA.categories || {};
  var FAVORITES_KEY = 'offerteCiboLocali.favorites.v1';
  var DAY_NAMES = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  var DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  var WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  var FIXED_DAYS = [
    { key: '0,1,2,3,4,5,6', label: 'Tutti i giorni' },
    { key: '1,2,3,4,5', label: 'Lun–Ven' },
    { key: '1,2,3,4,5,6', label: 'Lun–Sab' },
    { key: '0,6', label: 'Sab e Dom' },
    { key: '0,3,4,5,6', label: 'Mer–Dom' },
    { key: '4,5,6', label: 'Gio–Sab' },
    { key: '0,5,6', label: 'Ven–Dom' }
  ];

  var priceFormatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  var numberFormatter = new Intl.NumberFormat('it-IT');

  var ICON_PIN = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.5" fill="currentColor"/></svg>';
  var ICON_CLOCK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var els = {
    grid: document.getElementById('deals-grid'),
    empty: document.getElementById('empty-state'),
    count: document.getElementById('results-count'),
    stats: document.getElementById('hero-stats'),
    chips: document.getElementById('category-chips'),
    search: document.getElementById('search-input'),
    activeFilter: document.getElementById('active-filter'),
    sort: document.getElementById('sort-select'),
    favFilter: document.getElementById('fav-filter'),
    favCount: document.getElementById('fav-count'),
    locateBtn: document.getElementById('locate-btn'),
    locateLabel: document.getElementById('locate-label'),
    locationNote: document.getElementById('location-note'),
    dialog: document.getElementById('detail-dialog'),
    dialogContent: document.getElementById('dialog-content'),
    dialogClose: document.getElementById('dialog-close')
  };

  var state = {
    query: '',
    category: 'all',
    onlyActive: true,
    favoritesOnly: false,
    sort: 'distance',
    favorites: loadFavorites(),
    origin: Object.assign({}, DATA.center, { isUser: false }),
    locating: false,
    locationMessage: null
  };

  var renderedCategory = null;
  var openDialogId = null;

  /* ---------- Utilità ---------- */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function normalize(value) {
    return String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function toMinutes(time) {
    var parts = String(time).split(':');
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  }

  function haversineKm(a, b) {
    var R = 6371;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var lat1 = a.lat * Math.PI / 180;
    var lat2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function formatDistance(km) {
    if (km < 1) {
      var m = Math.max(10, Math.round((km * 1000) / 10) * 10);
      return m + ' m';
    }
    if (km < 100) {
      return km.toFixed(1).replace('.', ',') + ' km';
    }
    return numberFormatter.format(Math.round(km)) + ' km';
  }

  function daysKey(days) {
    return Array.from(new Set(days)).sort(function (a, b) { return a - b; }).join(',');
  }

  function daysLabel(days) {
    var key = daysKey(days);
    for (var i = 0; i < FIXED_DAYS.length; i++) {
      if (FIXED_DAYS[i].key === key) return FIXED_DAYS[i].label;
    }
    return [1, 2, 3, 4, 5, 6, 0]
      .filter(function (d) { return days.indexOf(d) !== -1; })
      .map(function (d) { return DAY_SHORT[d]; })
      .join(', ');
  }

  /* Ora attuale nel fuso orario italiano, indipendente dal fuso del dispositivo. */
  function romeNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Rome',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      var day = WEEKDAY_INDEX[map.weekday];
      var minutes = (parseInt(map.hour, 10) % 24) * 60 + parseInt(map.minute, 10);
      if (day !== undefined && !isNaN(minutes)) return { day: day, minutes: minutes };
    } catch (e) { /* fallback sotto */ }
    var d = new Date();
    return { day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() };
  }

  function getOfferStatus(deal, now) {
    var start = toMinutes(deal.start);
    var end = toMinutes(deal.end);
    var runsToday = deal.days.indexOf(now.day) !== -1;
    var endText = deal.end === '24:00' ? 'a mezzanotte' : 'alle ' + deal.end;

    if (runsToday && now.minutes >= start && now.minutes < end) {
      return { active: true, label: 'Attiva ora · fino ' + endText };
    }
    if (runsToday && now.minutes < start) {
      return { active: false, label: 'Inizia oggi alle ' + deal.start };
    }
    for (var offset = 1; offset <= 7; offset++) {
      var d = (now.day + offset) % 7;
      if (deal.days.indexOf(d) !== -1) {
        var when = offset === 1 ? 'domani' : DAY_NAMES[d].toLowerCase();
        return { active: false, label: 'Prossima: ' + when + ' alle ' + deal.start };
      }
    }
    return { active: false, label: 'Non attiva' };
  }

  function enrichDeal(deal, now) {
    var distanceKm = haversineKm(state.origin, deal);
    var priceNew = Math.round(deal.priceOld * (1 - deal.discount / 100) * 100) / 100;
    return Object.assign({}, deal, {
      distanceKm: distanceKm,
      priceNew: priceNew,
      status: getOfferStatus(deal, now)
    });
  }

  /* ---------- Preferiti (salvati solo nel browser, in localStorage) ---------- */

  function loadFavorites() {
    var favorites = new Set();
    try {
      var raw = null;
      try { raw = window.localStorage.getItem(FAVORITES_KEY); } catch (e) { raw = null; }
      if (!raw) return favorites;
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return favorites;
      var validIds = new Set(DEALS.map(function (d) { return d.id; }));
      parsed.forEach(function (id) {
        if (typeof id === 'string' && validIds.has(id)) favorites.add(id);
      });
    } catch (e) { /* dati non validi: si riparte senza preferiti */ }
    return favorites;
  }

  function saveFavorites() {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(state.favorites)));
    } catch (e) { /* storage non disponibile: i preferiti restano in memoria */ }
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
    } else {
      state.favorites.add(id);
    }
    saveFavorites();
    render();
    if (openDialogId === id) syncDialogFavButton(id);
  }

  /* ---------- Filtri e rendering ---------- */

  function getVisibleDeals(now) {
    var q = normalize(state.query.trim());
    var items = DEALS.map(function (deal) { return enrichDeal(deal, now); }).filter(function (item) {
      if (state.category !== 'all' && item.category !== state.category) return false;
      if (state.favoritesOnly && !state.favorites.has(item.id)) return false;
      if (state.onlyActive && !item.status.active) return false;
      if (q) {
        var haystack = normalize([
          item.venue, item.title, item.description,
          CATEGORY_LABELS[item.category] || '', item.address
        ].join(' '));
        if (haystack.indexOf(q) === -1) return false;
      }
      return true;
    });

    var sorters = {
      distance: function (a, b) {
        return a.distanceKm - b.distanceKm || a.venue.localeCompare(b.venue, 'it');
      },
      discount: function (a, b) {
        return b.discount - a.discount || a.distanceKm - b.distanceKm;
      },
      price: function (a, b) {
        return a.priceNew - b.priceNew || a.distanceKm - b.distanceKm;
      }
    };
    items.sort(sorters[state.sort] || sorters.distance);
    return items;
  }

  function updateLocateButton() {
    if (state.locating) {
      els.locateLabel.textContent = 'Cerco la posizione…';
      els.locateBtn.disabled = true;
    } else {
      els.locateLabel.textContent = state.origin.isUser ? 'Aggiorna posizione' : 'Usa la mia posizione';
      els.locateBtn.disabled = false;
    }
  }

  function renderLocationNote() {
    if (state.locationMessage) {
      els.locationNote.textContent = state.locationMessage;
      els.locationNote.className = 'location-note is-warning';
      return;
    }
    if (state.origin.isUser) {
      els.locationNote.textContent = 'Distanze calcolate dalla tua posizione.';
      els.locationNote.className = 'location-note is-user';
    } else {
      els.locationNote.textContent = 'Distanze calcolate dal centro di Trento (Piazza Duomo). Tocca «Usa la mia posizione» per usare la tua.';
      els.locationNote.className = 'location-note';
    }
  }

  function renderStats(now) {
    var activeCount = 0;
    var maxDiscount = 0;
    DEALS.forEach(function (deal) {
      if (getOfferStatus(deal, now).active) {
        activeCount++;
        if (deal.discount > maxDiscount) maxDiscount = deal.discount;
      }
    });
    if (activeCount === 0) {
      maxDiscount = DEALS.reduce(function (max, d) { return Math.max(max, d.discount); }, 0);
    }
    var venueCount = new Set(DEALS.map(function (d) { return d.venue; })).size;
    els.stats.innerHTML =
      '<div class="stat"><strong>' + activeCount + '</strong><span>' + (activeCount === 1 ? 'offerta attiva ora' : 'offerte attive ora') + '</span></div>' +
      '<div class="stat"><strong>' + venueCount + '</strong><span>locali in zona</span></div>' +
      '<div class="stat"><strong>-' + maxDiscount + '%</strong><span>' + (activeCount ? 'sconto più alto ora' : 'sconto più alto') + '</span></div>';
  }

  function renderChips() {
    if (renderedCategory === state.category) return;
    renderedCategory = state.category;
    var cats = ['all'].concat(Object.keys(CATEGORY_LABELS));
    els.chips.innerHTML = cats.map(function (cat) {
      var label = cat === 'all' ? 'Tutti' : CATEGORY_LABELS[cat];
      var active = state.category === cat;
      return '<button class="chip' + (active ? ' is-active' : '') + '" type="button" data-category="' + esc(cat) +
        '" aria-pressed="' + active + '">' + esc(label) + '</button>';
    }).join('');
  }

  function cardTemplate(item) {
    var fav = state.favorites.has(item.id);
    var categoryLabel = CATEGORY_LABELS[item.category] || item.category;
    var timeEnd = item.end === '24:00' ? '24:00' : item.end;
    var favLabel = (fav ? 'Rimuovi ' : 'Aggiungi ') + item.venue + (fav ? ' dai preferiti' : ' ai preferiti');

    return '' +
      '<article class="deal-card" data-id="' + esc(item.id) + '">' +
        '<div class="deal-tile tile-' + esc(item.category) + '">' +
          '<span class="deal-emoji" aria-hidden="true">' + esc(item.emoji) + '</span>' +
          '<span class="discount-badge">-' + item.discount + '%</span>' +
          '<button class="fav-btn' + (fav ? ' is-active' : '') + '" type="button" data-action="fav" aria-pressed="' + fav +
            '" aria-label="' + esc(favLabel) + '">' + (fav ? '♥' : '♡') + '</button>' +
        '</div>' +
        '<div class="deal-body">' +
          '<div class="deal-topline">' +
            '<span class="deal-category">' + esc(categoryLabel) + '</span>' +
            '<span class="deal-distance">' + ICON_PIN + formatDistance(item.distanceKm) + '</span>' +
          '</div>' +
          '<h3 class="deal-venue">' + esc(item.venue) + '</h3>' +
          '<p class="deal-title">' + esc(item.title) + '</p>' +
          '<p class="deal-desc">' + esc(item.description) + '</p>' +
          '<div class="deal-meta">' +
            '<span class="pill pill-time">' + ICON_CLOCK + esc(item.start) + '–' + esc(timeEnd) + '</span>' +
            '<span class="pill">' + esc(daysLabel(item.days)) + '</span>' +
          '</div>' +
          '<div class="deal-footer">' +
            '<div class="deal-price">' +
              '<span class="price-new">' + esc(priceFormatter.format(item.priceNew)) + '</span>' +
              '<span class="price-old" aria-label="Prezzo originale">' + esc(priceFormatter.format(item.priceOld)) + '</span>' +
            '</div>' +
            '<button class="btn btn-details" type="button" data-action="details">Dettagli</button>' +
          '</div>' +
          '<p class="deal-status ' + (item.status.active ? 'is-active' : 'is-upcoming') + '">' + esc(item.status.label) + '</p>' +
        '</div>' +
      '</article>';
  }

  function renderEmptyState() {
    var title = 'Nessuna offerta trovata';
    var text = 'Prova a cambiare ricerca o categoria.';
    var action = 'reset';
    var label = 'Azzera i filtri';

    if (state.favoritesOnly && state.favorites.size === 0) {
      title = 'Nessun preferito, per ora';
      text = 'Tocca il cuore su un\'offerta per salvarla qui e ritrovarla quando vuoi.';
      action = 'clear-fav';
      label = 'Mostra tutte le offerte';
    } else if (state.onlyActive) {
      title = 'Nessuna offerta attiva ora';
      text = state.favoritesOnly
        ? 'Nessuna delle tue offerte preferite è attiva in questo momento. Guarda tutte le offerte in programma.'
        : 'In questo momento non ci sono offerte attive con questi filtri. Guarda tutte le offerte in programma.';
      action = 'show-all';
      label = 'Mostra tutte le offerte';
    }

    els.empty.innerHTML =
      '<div class="empty-icon" aria-hidden="true">🍽️</div>' +
      '<h3>' + esc(title) + '</h3>' +
      '<p>' + esc(text) + '</p>' +
      '<button class="btn btn-primary" type="button" data-empty-action="' + action + '">' + esc(label) + '</button>';
  }

  function renderGrid(items) {
    els.count.textContent = items.length === 1 ? '1 offerta trovata' : items.length + ' offerte trovate';
    if (items.length === 0) {
      els.grid.innerHTML = '';
      els.empty.hidden = false;
      renderEmptyState();
      return;
    }
    els.empty.hidden = true;
    els.grid.innerHTML = items.map(cardTemplate).join('');
  }

  function render() {
    var now = romeNow();
    renderStats(now);
    renderChips();
    renderLocationNote();
    updateLocateButton();

    els.favCount.textContent = String(state.favorites.size);
    els.favFilter.classList.toggle('is-active', state.favoritesOnly);
    els.favFilter.setAttribute('aria-pressed', String(state.favoritesOnly));
    els.activeFilter.checked = state.onlyActive;

    renderGrid(getVisibleDeals(now));
  }

  /* ---------- Dettagli ---------- */

  function renderDialog(deal) {
    var item = enrichDeal(deal, romeNow());
    var fav = state.favorites.has(item.id);
    var categoryLabel = CATEGORY_LABELS[item.category] || item.category;
    var mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(item.lat + ',' + item.lng);
    var saving = Math.round((item.priceOld - item.priceNew) * 100) / 100;

    els.dialogContent.innerHTML =
      '<div class="detail-head tile-' + esc(item.category) + '">' +
        '<span class="detail-emoji" aria-hidden="true">' + esc(item.emoji) + '</span>' +
        '<div>' +
          '<p class="detail-category">' + esc(categoryLabel) + '</p>' +
          '<h2 id="detail-venue">' + esc(item.venue) + '</h2>' +
          '<p class="detail-address">' + esc(item.address) + ' · a ' + esc(formatDistance(item.distanceKm)) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="detail-body">' +
        '<h3 class="detail-title">' + esc(item.title) + '</h3>' +
        '<p class="detail-desc">' + esc(item.description) + '</p>' +
        '<div class="detail-price">' +
          '<span class="price-new">' + esc(priceFormatter.format(item.priceNew)) + '</span>' +
          '<span class="price-old">' + esc(priceFormatter.format(item.priceOld)) + '</span>' +
          '<span class="save-pill">-' + item.discount + '% · risparmi ' + esc(priceFormatter.format(saving)) + '</span>' +
        '</div>' +
        '<dl class="detail-list">' +
          '<div><dt>Orario</dt><dd>' + esc(item.start) + '–' + esc(item.end) + '</dd></div>' +
          '<div><dt>Giorni</dt><dd>' + esc(daysLabel(item.days)) + '</dd></div>' +
          '<div><dt>Stato</dt><dd' + (item.status.active ? ' class="text-active"' : '') + '>' + esc(item.status.label) + '</dd></div>' +
        '</dl>' +
        '<div class="detail-actions">' +
          '<button class="btn btn-primary' + (fav ? ' is-active' : '') + '" type="button" data-action="dialog-fav" data-id="' +
            esc(item.id) + '" aria-pressed="' + fav + '">' + (fav ? '♥ Rimuovi dai preferiti' : '♡ Aggiungi ai preferiti') + '</button>' +
          '<a class="btn btn-ghost" href="' + mapsUrl + '" target="_blank" rel="noopener noreferrer">Apri la mappa ↗</a>' +
        '</div>' +
        '<p class="detail-note">Offerta dimostrativa di esempio: i dati non sono reali.</p>' +
      '</div>';
  }

  function openDetails(id) {
    var deal = null;
    for (var i = 0; i < DEALS.length; i++) {
      if (DEALS[i].id === id) { deal = DEALS[i]; break; }
    }
    if (!deal) return;
    openDialogId = id;
    renderDialog(deal);
    if (typeof els.dialog.showModal === 'function') {
      if (!els.dialog.open) els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }
  }

  function syncDialogFavButton(id) {
    var btn = els.dialogContent.querySelector('[data-action="dialog-fav"]');
    if (!btn) return;
    var fav = state.favorites.has(id);
    btn.classList.toggle('is-active', fav);
    btn.setAttribute('aria-pressed', String(fav));
    btn.textContent = fav ? '♥ Rimuovi dai preferiti' : '♡ Aggiungi ai preferiti';
  }

  /* ---------- Posizione ---------- */

  function geolocationErrorMessage(error) {
    var base = 'Posizione non disponibile';
    if (error && error.code === 1) base += ': permesso negato';
    else if (error && error.code === 2) base += ': il dispositivo non riesce a rilevarla';
    else if (error && error.code === 3) base += ': tempo scaduto';
    return base + '. Mostro le distanze dal centro di Trento.';
  }

  function locate() {
    state.locationMessage = null;
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      state.locationMessage = 'Questo browser non supporta la posizione. Mostro le distanze dal centro di Trento.';
      render();
      return;
    }
    state.locating = true;
    render();

    navigator.geolocation.getCurrentPosition(
      function (position) {
        state.locating = false;
        state.origin = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          isUser: true
        };
        state.locationMessage = null;
        render();
      },
      function (error) {
        state.locating = false;
        state.origin = Object.assign({}, DATA.center, { isUser: false });
        state.locationMessage = geolocationErrorMessage(error);
        render();
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  /* ---------- Azioni ---------- */

  function resetFilters() {
    state.query = '';
    state.category = 'all';
    state.onlyActive = true;
    state.favoritesOnly = false;
    state.sort = 'distance';
    els.search.value = '';
    els.sort.value = 'distance';
    renderedCategory = null;
    render();
  }

  /* ---------- Eventi ---------- */

  function bindEvents() {
    els.search.addEventListener('input', function (e) {
      state.query = e.target.value;
      render();
    });
    els.search.addEventListener('search', function (e) {
      state.query = e.target.value;
      render();
    });

    els.chips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.category = btn.getAttribute('data-category');
      render();
    });

    els.activeFilter.addEventListener('change', function (e) {
      state.onlyActive = e.target.checked;
      render();
    });

    els.sort.addEventListener('change', function (e) {
      state.sort = e.target.value;
      render();
    });

    els.favFilter.addEventListener('click', function () {
      state.favoritesOnly = !state.favoritesOnly;
      render();
    });

    els.locateBtn.addEventListener('click', locate);

    els.grid.addEventListener('click', function (e) {
      var actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      var card = actionEl.closest('[data-id]');
      if (!card) return;
      var id = card.getAttribute('data-id');
      var action = actionEl.getAttribute('data-action');
      if (action === 'fav') toggleFavorite(id);
      else if (action === 'details') openDetails(id);
    });

    els.empty.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-empty-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-empty-action');
      if (action === 'show-all') {
        state.onlyActive = false;
        render();
      } else if (action === 'clear-fav') {
        state.favoritesOnly = false;
        render();
      } else {
        resetFilters();
      }
    });

    els.dialogClose.addEventListener('click', function () {
      if (els.dialog.open) els.dialog.close();
    });

    els.dialog.addEventListener('click', function (e) {
      if (e.target === els.dialog && els.dialog.open) els.dialog.close();
    });

    els.dialog.addEventListener('close', function () {
      openDialogId = null;
    });

    els.dialogContent.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action="dialog-fav"]');
      if (!btn) return;
      toggleFavorite(btn.getAttribute('data-id'));
    });
  }

  function init() {
    if (!DATA || !els.grid) return;
    els.sort.value = state.sort;
    bindEvents();
    render();
  }

  init();
})();
