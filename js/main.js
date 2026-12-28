/* ==========================================================================
   สวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์ · main.js
   Shared UI: sticky header, mobile navigation, scroll reveal, lightbox, toast
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  /* ---------- helpers ---------- */
  function syncModalState() {
    root.classList.toggle('modal-open', !!doc.querySelector('dialog[open]'));
  }

  var toastEl = doc.getElementById('toast');
  var toastTimer = null;
  function showToast(message, duration) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, duration || 2600);
  }

  window.GardenUI = {
    showToast: showToast,
    syncModalState: syncModalState
  };

  /* ---------- sticky header shadow ---------- */
  var header = doc.querySelector('.site-header');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- mobile navigation ---------- */
  var navToggle = doc.querySelector('.nav-toggle');
  var nav = doc.getElementById('primary-nav');
  if (navToggle && nav) {
    var setNav = function (open) {
      nav.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'ปิดเมนู' : 'เปิดเมนู');
      doc.body.classList.toggle('nav-open', open);
    };
    navToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setNav(!nav.classList.contains('is-open'));
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setNav(false);
    });
    doc.addEventListener('click', function (event) {
      if (!nav.classList.contains('is-open')) return;
      if (!nav.contains(event.target) && !navToggle.contains(event.target)) setNav(false);
    });
    window.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setNav(false);
        navToggle.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980 && nav.classList.contains('is-open')) setNav(false);
    });
  }

  /* ---------- reveal on scroll ---------- */
  var reveals = Array.prototype.slice.call(doc.querySelectorAll('.reveal'));
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reveals.length) {
    /* nothing to do */
  } else if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- lightbox ---------- */
  var lightbox = doc.getElementById('lightbox');
  if (lightbox) {
    var lbImg = doc.getElementById('lightbox-img');
    var lbCaption = doc.getElementById('lightbox-caption');
    var lbClose = doc.getElementById('lightbox-close');
    var lbScroll = doc.getElementById('lightbox-scroll');
    var lastTrigger = null;

    var openLightbox = function (trigger) {
      var src = trigger.getAttribute('data-src') || (trigger.querySelector('img') ? trigger.querySelector('img').currentSrc || trigger.querySelector('img').src : '');
      if (!src) return;
      var caption = trigger.getAttribute('data-caption') || '';
      var alt = trigger.getAttribute('aria-label') || caption || 'ภาพขยาย';
      var innerImg = trigger.querySelector('img');
      if (innerImg && innerImg.alt) alt = innerImg.alt;
      lastTrigger = trigger;
      lightbox.classList.remove('is-zoomed');
      if (lbImg) {
        lbImg.src = src;
        lbImg.alt = alt;
      }
      if (lbCaption) lbCaption.textContent = caption;
      if (lbScroll) lbScroll.scrollTop = 0;
      if (typeof lightbox.showModal === 'function') {
        if (!lightbox.open) lightbox.showModal();
      } else {
        lightbox.setAttribute('open', '');
      }
      syncModalState();
      if (lbClose) lbClose.focus();
    };

    var closeLightbox = function () {
      if (typeof lightbox.close === 'function') {
        if (lightbox.open) lightbox.close();
      } else {
        lightbox.removeAttribute('open');
        lightbox.dispatchEvent(new Event('close'));
      }
    };

    doc.addEventListener('click', function (event) {
      var trigger = event.target.closest('[data-lightbox]');
      if (!trigger) return;
      event.preventDefault();
      openLightbox(trigger);
    });

    if (lbClose) lbClose.addEventListener('click', closeLightbox);

    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) closeLightbox();
    });

    if (lbScroll) {
      lbScroll.addEventListener('click', function (event) {
        if (event.target.closest('img') || event.target === lbScroll) {
          lightbox.classList.toggle('is-zoomed');
          var zoomed = lightbox.classList.contains('is-zoomed');
          lbScroll.scrollTop = zoomed ? Math.max(0, (lbScroll.scrollHeight - lbScroll.clientHeight) * 0.18) : 0;
          if (!zoomed) {
            lbScroll.scrollLeft = 0;
            lbScroll.scrollTop = 0;
          }
        }
      });
    }

    lightbox.addEventListener('close', function () {
      lightbox.classList.remove('is-zoomed');
      syncModalState();
      if (lbImg) {
        lbImg.removeAttribute('src');
        lbImg.removeAttribute('alt');
      }
      if (lastTrigger && typeof lastTrigger.focus === 'function' && doc.contains(lastTrigger)) {
        lastTrigger.focus({ preventScroll: true });
      }
      lastTrigger = null;
    });
  }

  /* ---------- live registry totals on the home page ---------- */
  var statNodes = doc.querySelectorAll('[data-stat], [data-stat-text], [data-group-count], [data-stat-meta], [data-stat-range]');
  if (statNodes.length && window.fetch) {
    window.fetch('/api/stats', { headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('stats ' + response.status);
        return response.json();
      })
      .then(function (payload) {
        var meta = payload && payload.meta;
        if (!meta || typeof meta.records !== 'number') return;
        var records = meta.records;
        var families = meta.families || 0;
        var introduced = meta.introducedRecords || 0;
        var years = meta.yearsTracked || 0;

        var setAll = function (selector, value) {
          Array.prototype.forEach.call(doc.querySelectorAll(selector), function (node) {
            node.textContent = value;
          });
        };
        setAll('[data-stat="records"]', String(records));
        setAll('[data-stat="families"]', String(families));
        setAll('[data-stat="introduced"]', String(introduced));
        setAll('[data-stat="years"]', String(years));
        setAll('[data-stat-text="records-families"]', records + ' รายการ ใน ' + families + ' วงศ์');
        if (meta.yearRange) {
          setAll('[data-stat-range]', 'ต่อเนื่อง ' + meta.yearRange);
        }

        var groupCounts = {};
        (meta.habitGroups || []).forEach(function (group) {
          groupCounts[group.key] = group.count;
        });
        Array.prototype.forEach.call(doc.querySelectorAll('[data-group-count]'), function (node) {
          var key = node.getAttribute('data-group-count');
          if (Object.prototype.hasOwnProperty.call(groupCounts, key)) {
            node.textContent = String(groupCounts[key]);
          }
        });

        var description = doc.querySelector('[data-stat-meta="description"]');
        if (description) {
          description.setAttribute('content', 'สวนพฤกษศาสตร์โรงเรียนพระหฤทัยคอนแวนต์ แหล่งเรียนรู้พรรณไม้ที่มีชีวิต ค้นหาทะเบียนพรรณไม้ ' + records + ' รายการ ปีการศึกษา 2557 พร้อมแผนผังสวนและเรื่องราวกิจกรรมของโรงเรียน');
        }
        var ogDescription = doc.querySelector('[data-stat-meta="og"]');
        if (ogDescription) {
          ogDescription.setAttribute('content', 'แหล่งเรียนรู้ที่มีชีวิตในบริเวณโรงเรียนพระหฤทัยคอนแวนต์ สำรวจพรรณไม้ ' + records + ' รายการ จากทะเบียนพรรณไม้ปี 2557');
        }
      })
      .catch(function () {
        /* คงตัวเลขเดิมในหน้าเว็บหากเรียกข้อมูลไม่สำเร็จ */
      });
  }

  /* ---------- small framed photos on featured plants (home page) ---------- */
  var featuredPhotoSlots = doc.querySelectorAll('[data-featured-photo]');
  if (featuredPhotoSlots.length && window.fetch) {
    window.fetch('/api/plants', { headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('plants ' + response.status);
        return response.json();
      })
      .then(function (payload) {
        var plants = (payload && payload.plants) || [];
        var labels = { seen: 'พบเห็น', not_seen: 'ไม่พบเห็น', unknown: 'ไม่ทราบสถานะ' };
        function featuredPlant(code) {
          for (var i = 0; i < plants.length; i += 1) {
            if (plants[i] && plants[i].code === code) return plants[i];
          }
          return null;
        }
        Array.prototype.forEach.call(featuredPhotoSlots, function (slot) {
          var plant = featuredPlant(slot.getAttribute('data-featured-photo'));
          var image = plant && plant.images && plant.images.length ? plant.images[0] : null;
          if (!image || !image.thumbUrl) return;
          var img = doc.createElement('img');
          img.src = image.thumbUrl;
          img.alt = 'รูปพรรณไม้ ' + (plant.name || slot.getAttribute('data-featured-name') || '');
          img.width = 112;
          img.height = 84;
          img.loading = 'lazy';
          img.decoding = 'async';
          slot.appendChild(img);
          slot.classList.add('has-photo');
          slot.setAttribute('role', 'img');
          slot.setAttribute('aria-label', img.alt);
          slot.removeAttribute('aria-hidden');
        });
        Array.prototype.forEach.call(doc.querySelectorAll('[data-featured-status]'), function (pill) {
          var plant = featuredPlant(pill.getAttribute('data-featured-status'));
          var status = plant && labels[plant.status] ? plant.status : 'unknown';
          pill.textContent = labels[status];
          pill.className = 'status-pill status-pill--' + status.replace('_', '-');
        });
      })
      .catch(function () {
        /* ไม่มีรูปหรือเรียกข้อมูลไม่ได้: คงกรอบว่างไว้ตามเดิม */
      });
  }
})();
