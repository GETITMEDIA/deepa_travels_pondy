/* =====================================================================
   Deepa Travels Pondicherry - Updates & Posters Gallery Logic
   Reads admin-friendly poster items from /data/updates.json
   ===================================================================== */
(function () {
    "use strict";

    var DATA_URL = "/data/updates.json";
    var PAGE_SIZE = 6;
    var CATEGORIES = [
        "All",
        "Offers",
        "Taxi Services",
        "Tour Packages",
        "Airport Transfers",
        "Outstation Trips",
        "Announcements"
    ];

    // Safe fallback used only if fetch fails (e.g. direct file:// preview)
    var FALLBACK_POSTERS = [
        {
            id: 9,
            image: "/images/updates/post09.jpeg",
            title: "Outstation Round Trip Tariff — 250 Km & 300 Km Coverage",
            description: "12 Hrs Outstation Round Trip packages for Sedan (₹4,000 / ₹5,000), Ertiga (₹5,200 / ₹6,000), Toyota Innova (₹5,500 / ₹7,000), Innova Crysta (₹6,000 / ₹7,000), and Tempo Traveller (₹7,000 / ₹8,000).",
            category: "Outstation Trips",
            date: "2026-11-25",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 8,
            image: "/images/updates/post08.jpeg",
            title: "Special Travel Packages from Pondicherry",
            description: "Book fixed-hour Sedan & SUV tour packages to Velankanni, Tanjore, Vellore Golden Temple, Thiruvannamalai & Gingee Fort, Chidambaram & Pichavaram Mangrove Forest, and Mahabalipuram.",
            category: "Tour Packages",
            date: "2026-11-24",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 7,
            image: "/images/updates/post07.jpeg",
            title: "Airport Transfer & Sightseeing Tariff Offer",
            description: "Book transparent Sedan and SUV local sightseeing packages (4 Hrs / 40 Km & 8 Hrs / 80 Km) plus Pondicherry to Chennai Airport & City drop fares with tollgate fees included.",
            category: "Airport Transfers",
            date: "2026-11-19",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 6,
            image: "/images/updates/post06.jpeg",
            title: "Pondicherry White Town Sightseeing Tour Package",
            description: "Explore 10 iconic Pondicherry attractions including Rock Beach, Gandhi Statue, French War Memorial, Old Lighthouse, and Sri Aurobindo Ashram in an 8 Hrs / 80 Km AC Sedan cab at ₹3,200.",
            category: "Tour Packages",
            date: "2026-11-17",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 5,
            image: "/images/updates/post05.jpeg",
            title: "Pondicherry Taxi Booking — 24/7 Car & Cab Service",
            description: "24/7 taxi booking in Pondicherry for local trips, outstation tours, airport pickup & drop, and one-way drops with Tempo Traveller, Innova Crysta, Ertiga, and Swift.",
            category: "Taxi Services",
            date: "2026-11-15",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 4,
            image: "/images/updates/post04.jpeg",
            title: "Special Travel Offer — Pondicherry Car Rentals",
            description: "Discover White Town, Promenade Beach, Auroville Matrimandir, and Pondicherry Lighthouse with our special car rental rates across Sedan, SUV, Innova Crysta, and Tempo Traveller.",
            category: "Offers",
            date: "2026-11-12",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 3,
            image: "/images/updates/post03.jpeg",
            title: "Customer Travel Update — Comfortable & Reliable Rides",
            description: "Enjoy clean and comfortable cabs, safe journeys, 24/7 customer support, and instant booking across Pondicherry, Chennai, Bangalore, Trichy, Coimbatore, and Madurai.",
            category: "Announcements",
            date: "2026-11-08",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 2,
            image: "/images/updates/post02.jpeg",
            title: "Seasonal Travel Update — Happy Diwali from Deepa Travels",
            description: "Warm festive greetings from Deepa Travels Pondicherry. Travel safely with your family in our well-maintained sedans, Innova SUVs, and tourist buses.",
            category: "Announcements",
            date: "2026-11-01",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        },
        {
            id: 1,
            image: "/images/updates/post01.jpeg",
            title: "Outstation Taxi Service — Travel Anytime Without Ticket Worry",
            description: "No bus or train tickets? Book affordable outstation cabs from Pondicherry anytime with Tempo Traveller, Innova Crysta, Ertiga, and Swift Dzire.",
            category: "Outstation Trips",
            date: "2026-10-28",
            status: "published",
            shareUrl: "/updates",
            expiryDate: ""
        }
    ];

    var state = {
        allPosters: [],
        filteredPosters: [],
        activeCategory: "All",
        searchQuery: "",
        visibleCount: PAGE_SIZE,
        lightboxIndex: -1,
        lastFocusEl: null
    };

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatDisplayDate(dateStr) {
        if (!dateStr) return "";
        var parsed = new Date(dateStr + "T00:00:00");
        if (isNaN(parsed.getTime())) return dateStr;
        return parsed.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function isActivePublished(item) {
        if (!item || !item.image) return false;
        if (String(item.status || "published").toLowerCase() !== "published") return false;
        if (item.expiryDate) {
            var today = new Date().toISOString().split("T")[0];
            if (item.expiryDate < today) return false;
        }
        return true;
    }

    function getAbsoluteShareUrl(item) {
        var baseOrigin = window.location.protocol === "file:"
            ? "https://deepatravelspondy.com"
            : window.location.origin;
        var path = item.shareUrl || "/updates";
        if (path.charAt(0) !== "/") path = "/" + path;
        return baseOrigin + path + "#poster-" + item.id;
    }

    function getWhatsAppShareUrl(item) {
        var pageLink = getAbsoluteShareUrl(item);
        var message = "Check out the latest travel update from Deepa Travels: " + item.title + " " + pageLink;
        return "https://wa.me/?text=" + encodeURIComponent(message);
    }

    function getFacebookShareUrl(item) {
        var pageLink = getAbsoluteShareUrl(item);
        return "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(pageLink);
    }

    function copyTextToClipboard(text, btn) {
        function markCopied() {
            if (!btn) return;
            var original = btn.innerHTML;
            btn.classList.add("copied");
            btn.innerHTML = '<i class="fa fa-check"></i> Copied!';
            setTimeout(function () {
                btn.classList.remove("copied");
                btn.innerHTML = original;
            }, 2000);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(markCopied).catch(function () {
                fallbackCopy(text);
                markCopied();
            });
        } else {
            fallbackCopy(text);
            markCopied();
        }
    }

    function fallbackCopy(text) {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
        } catch (err) {
            // ignore
        }
        document.body.removeChild(ta);
    }

    function applyFilters() {
        var q = state.searchQuery.trim().toLowerCase();
        var cat = state.activeCategory;

        state.filteredPosters = state.allPosters.filter(function (item) {
            var matchesCategory = cat === "All" || item.category === cat;
            if (!matchesCategory) return false;
            if (!q) return true;
            var haystack = (item.title + " " + item.description + " " + item.category).toLowerCase();
            return haystack.indexOf(q) !== -1;
        });

        renderGallery();
    }

    function renderFilterPills() {
        var container = document.getElementById("updatesFilterPills");
        if (!container) return;

        container.innerHTML = CATEGORIES.map(function (cat) {
            var activeClass = state.activeCategory === cat ? " active" : "";
            var pressed = state.activeCategory === cat ? "true" : "false";
            return '<button type="button" class="dt-filter-btn' + activeClass + '" data-category="' + escapeHtml(cat) + '" aria-pressed="' + pressed + '">' + escapeHtml(cat) + "</button>";
        }).join("");
    }

    function renderGallery() {
        var grid = document.getElementById("updatesPosterGrid");
        var emptyEl = document.getElementById("updatesEmptyState");
        var countEl = document.getElementById("updatesResultsCount");
        var loadMoreWrap = document.getElementById("updatesLoadMoreWrap");
        var loadMoreBtn = document.getElementById("updatesLoadMoreBtn");

        if (!grid) return;

        var total = state.filteredPosters.length;
        var visibleItems = state.filteredPosters.slice(0, state.visibleCount);

        if (countEl) {
            countEl.textContent = total === 0
                ? "Showing 0 updates"
                : "Showing " + visibleItems.length + " of " + total + (total === 1 ? " update" : " updates");
        }

        if (total === 0) {
            grid.innerHTML = "";
            grid.style.display = "none";
            if (emptyEl) emptyEl.style.display = "block";
            if (loadMoreWrap) loadMoreWrap.style.display = "none";
            return;
        }

        grid.style.display = "grid";
        if (emptyEl) emptyEl.style.display = "none";

        grid.innerHTML = visibleItems.map(function (item, idx) {
            var altText = item.title + " — " + item.category + " | Deepa Travels Pondicherry";
            var waUrl = getWhatsAppShareUrl(item);
            var fbUrl = getFacebookShareUrl(item);
            var shareLink = getAbsoluteShareUrl(item);
            var formattedDate = formatDisplayDate(item.date);

            return (
                '<article class="dt-poster-card" id="poster-' + escapeHtml(item.id) + '">' +
                    '<div class="dt-poster-media" data-open-lightbox="' + idx + '" role="button" tabindex="0" aria-label="View full poster: ' + escapeHtml(item.title) + '">' +
                        '<img src="' + escapeHtml(item.image) + '" alt="' + escapeHtml(altText) + '" loading="lazy">' +
                        '<span class="dt-poster-zoom-badge" aria-hidden="true"><i class="fa fa-search-plus"></i></span>' +
                    '</div>' +
                    '<div class="dt-poster-body">' +
                        '<div class="dt-poster-meta">' +
                            '<span class="dt-category-tag">' + escapeHtml(item.category) + '</span>' +
                            '<span class="dt-poster-date"><i class="fa fa-calendar"></i> ' + escapeHtml(formattedDate) + '</span>' +
                        '</div>' +
                        '<h3>' + escapeHtml(item.title) + '</h3>' +
                        '<p>' + escapeHtml(item.description) + '</p>' +
                        '<div class="dt-poster-actions">' +
                            '<button type="button" class="dt-btn dt-btn-primary dt-btn-sm dt-btn-view" data-open-lightbox="' + idx + '">' +
                                '<i class="fa fa-eye"></i> View Poster' +
                            '</button>' +
                        '</div>' +
                        '<div class="dt-poster-share-row" role="group" aria-label="Share ' + escapeHtml(item.title) + '">' +
                            '<a href="' + escapeHtml(waUrl) + '" target="_blank" rel="noopener noreferrer" class="dt-icon-btn wa dt-share-wa" aria-label="Share on WhatsApp: ' + escapeHtml(item.title) + '">' +
                                '<i class="fa fa-whatsapp"></i> WhatsApp' +
                            '</a>' +
                            '<a href="' + escapeHtml(fbUrl) + '" target="_blank" rel="noopener noreferrer" class="dt-icon-btn fb" aria-label="Share on Facebook: ' + escapeHtml(item.title) + '">' +
                                '<i class="fa fa-facebook"></i> Facebook' +
                            '</a>' +
                            '<button type="button" class="dt-icon-btn copy" data-copy-link="' + escapeHtml(shareLink) + '" aria-label="Copy link for ' + escapeHtml(item.title) + '">' +
                                '<i class="fa fa-link"></i> Copy Link' +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                '</article>'
            );
        }).join("");

        if (loadMoreWrap && loadMoreBtn) {
            if (visibleItems.length < total) {
                loadMoreWrap.style.display = "block";
                loadMoreBtn.innerHTML = '<i class="fa fa-plus-circle"></i> Load More Updates (' + (total - visibleItems.length) + ' more)';
            } else {
                loadMoreWrap.style.display = "none";
            }
        }
    }

    function openLightbox(index, triggerEl) {
        if (index < 0 || index >= state.filteredPosters.length) return;
        state.lightboxIndex = index;
        state.lastFocusEl = triggerEl || document.activeElement;

        var lightbox = document.getElementById("updatesLightbox");
        if (!lightbox) return;

        updateLightboxContent();
        lightbox.classList.add("open");
        lightbox.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";

        var closeBtn = document.getElementById("lbCloseBtn");
        if (closeBtn) closeBtn.focus();
    }

    function closeLightbox() {
        var lightbox = document.getElementById("updatesLightbox");
        if (!lightbox || !lightbox.classList.contains("open")) return;
        lightbox.classList.remove("open");
        lightbox.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
        state.lightboxIndex = -1;

        if (state.lastFocusEl && typeof state.lastFocusEl.focus === "function") {
            state.lastFocusEl.focus();
        }
    }

    function stepLightbox(delta) {
        var total = state.filteredPosters.length;
        if (!total) return;
        state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
        updateLightboxContent();
    }

    function updateLightboxContent() {
        var item = state.filteredPosters[state.lightboxIndex];
        if (!item) return;

        var imgEl = document.getElementById("lbPosterImg");
        var titleEl = document.getElementById("lbPosterTitle");
        var descEl = document.getElementById("lbPosterDesc");
        var metaEl = document.getElementById("lbPosterMeta");
        var counterEl = document.getElementById("lbCounter");
        var waEl = document.getElementById("lbWaShareBtn");
        var fbEl = document.getElementById("lbFbShareBtn");
        var copyEl = document.getElementById("lbCopyLinkBtn");

        if (imgEl) {
            imgEl.src = item.image;
            imgEl.alt = item.title + " — " + item.category + " | Deepa Travels Pondicherry";
        }
        if (titleEl) titleEl.textContent = item.title;
        if (descEl) descEl.textContent = item.description;
        if (metaEl) metaEl.textContent = item.category + " • " + formatDisplayDate(item.date);
        if (counterEl) counterEl.textContent = (state.lightboxIndex + 1) + " / " + state.filteredPosters.length;
        if (waEl) waEl.href = getWhatsAppShareUrl(item);
        if (fbEl) fbEl.href = getFacebookShareUrl(item);
        if (copyEl) copyEl.setAttribute("data-copy-link", getAbsoluteShareUrl(item));
    }

    function bindEvents() {
        var filterWrap = document.getElementById("updatesFilterPills");
        var searchInput = document.getElementById("updatesSearchInput");
        var searchClear = document.getElementById("updatesSearchClear");
        var resetBtn = document.getElementById("updatesResetFilters");
        var loadMoreBtn = document.getElementById("updatesLoadMoreBtn");
        var grid = document.getElementById("updatesPosterGrid");
        var lightbox = document.getElementById("updatesLightbox");
        var closeBtn = document.getElementById("lbCloseBtn");
        var prevBtn = document.getElementById("lbPrevBtn");
        var nextBtn = document.getElementById("lbNextBtn");

        if (filterWrap) {
            filterWrap.addEventListener("click", function (e) {
                var btn = e.target.closest("[data-category]");
                if (!btn) return;
                state.activeCategory = btn.getAttribute("data-category");
                state.visibleCount = PAGE_SIZE;
                renderFilterPills();
                applyFilters();
            });
        }

        if (searchInput) {
            searchInput.addEventListener("input", function () {
                state.searchQuery = searchInput.value;
                state.visibleCount = PAGE_SIZE;
                if (searchClear) {
                    searchClear.classList.toggle("visible", state.searchQuery.length > 0);
                }
                applyFilters();
            });
        }

        if (searchClear && searchInput) {
            searchClear.addEventListener("click", function () {
                searchInput.value = "";
                state.searchQuery = "";
                state.visibleCount = PAGE_SIZE;
                searchClear.classList.remove("visible");
                applyFilters();
                searchInput.focus();
            });
        }

        if (resetBtn) {
            resetBtn.addEventListener("click", function () {
                state.activeCategory = "All";
                state.searchQuery = "";
                state.visibleCount = PAGE_SIZE;
                if (searchInput) searchInput.value = "";
                if (searchClear) searchClear.classList.remove("visible");
                renderFilterPills();
                applyFilters();
            });
        }

        if (loadMoreBtn) {
            loadMoreBtn.addEventListener("click", function () {
                state.visibleCount += PAGE_SIZE;
                renderGallery();
            });
        }

        if (grid) {
            grid.addEventListener("click", function (e) {
                var lbTrigger = e.target.closest("[data-open-lightbox]");
                if (lbTrigger) {
                    var idx = parseInt(lbTrigger.getAttribute("data-open-lightbox"), 10);
                    openLightbox(idx, lbTrigger);
                    return;
                }
                var copyBtn = e.target.closest("[data-copy-link]");
                if (copyBtn) {
                    copyTextToClipboard(copyBtn.getAttribute("data-copy-link"), copyBtn);
                }
            });

            grid.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") {
                    var lbTrigger = e.target.closest("[data-open-lightbox]");
                    if (lbTrigger) {
                        e.preventDefault();
                        var idx = parseInt(lbTrigger.getAttribute("data-open-lightbox"), 10);
                        openLightbox(idx, lbTrigger);
                    }
                }
            });
        }

        if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
        if (prevBtn) prevBtn.addEventListener("click", function () { stepLightbox(-1); });
        if (nextBtn) nextBtn.addEventListener("click", function () { stepLightbox(1); });

        if (lightbox) {
            lightbox.addEventListener("click", function (e) {
                if (e.target === lightbox) closeLightbox();
                var copyBtn = e.target.closest("[data-copy-link]");
                if (copyBtn) {
                    copyTextToClipboard(copyBtn.getAttribute("data-copy-link"), copyBtn);
                }
            });
        }

        document.addEventListener("keydown", function (e) {
            if (!lightbox || !lightbox.classList.contains("open")) return;
            if (e.key === "Escape") closeLightbox();
            if (e.key === "ArrowLeft") stepLightbox(-1);
            if (e.key === "ArrowRight") stepLightbox(1);
        });
    }

    function openDeepLinkedPoster() {
        var hash = window.location.hash || "";
        var match = hash.match(/^#poster-(\d+)$/);
        if (!match) return;
        var targetId = parseInt(match[1], 10);
        var idx = state.filteredPosters.findIndex(function (p) { return Number(p.id) === targetId; });
        if (idx !== -1) {
            if (idx >= state.visibleCount) {
                state.visibleCount = idx + 1;
                renderGallery();
            }
            openLightbox(idx);
        }
    }

    function readAdminPostersFromDB() {
        if (!window.indexedDB) return Promise.resolve([]);
        return new Promise(function (resolve) {
            try {
                var req = window.indexedDB.open("DeepaTravelsDB", 1);
                req.onupgradeneeded = function (e) {
                    var db = e.target.result;
                    if (!db.objectStoreNames.contains("posters")) {
                        db.createObjectStore("posters", { keyPath: "id" });
                    }
                };
                req.onsuccess = function (e) {
                    try {
                        var db = e.target.result;
                        if (!db.objectStoreNames.contains("posters")) {
                            resolve([]);
                            return;
                        }
                        var tx = db.transaction("posters", "readonly");
                        var store = tx.objectStore("posters");
                        var getReq = store.getAll();
                        getReq.onsuccess = function () {
                            var rows = Array.isArray(getReq.result) ? getReq.result : [];
                            var normalized = rows
                                .filter(function (row) {
                                    return row && row.image && row.id !== "img-default";
                                })
                                .map(function (row, idx) {
                                    return {
                                        id: row.id || ("admin-" + idx),
                                        image: row.image,
                                        title: row.title || "Latest Travel Update",
                                        description: row.description || "Latest offer and travel announcement from Deepa Travels Pondicherry.",
                                        category: row.category || "Offers",
                                        date: row.date || new Date(row.createdAt || Date.now()).toISOString().split("T")[0],
                                        status: row.status || "published",
                                        shareUrl: row.shareUrl || "/updates",
                                        expiryDate: row.expiryDate || ""
                                    };
                                });
                            resolve(normalized);
                        };
                        getReq.onerror = function () { resolve([]); };
                    } catch (err) {
                        resolve([]);
                    }
                };
                req.onerror = function () { resolve([]); };
            } catch (err) {
                resolve([]);
            }
        });
    }

    function loadPosters() {
        var fetchPromise = window.fetch
            ? fetch(DATA_URL + "?v=" + Date.now())
                .then(function (res) {
                    if (!res.ok) throw new Error("HTTP " + res.status);
                    return res.json();
                })
                .catch(function () {
                    return FALLBACK_POSTERS;
                })
            : Promise.resolve(FALLBACK_POSTERS);

        Promise.all([fetchPromise, readAdminPostersFromDB()]).then(function (results) {
            var jsonItems = Array.isArray(results[0]) ? results[0] : FALLBACK_POSTERS;
            var adminItems = Array.isArray(results[1]) ? results[1] : [];

            // Merge admin-uploaded posters with JSON posters without losing any existing JSON posters
            var seenImages = {};
            var merged = [];
            adminItems.concat(jsonItems).forEach(function (item) {
                if (!item || !item.image) return;
                if (seenImages[item.image]) return;
                seenImages[item.image] = true;
                merged.push(item);
            });

            state.allPosters = merged
                .filter(isActivePublished)
                .sort(function (a, b) {
                    var dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
                    if (dateDiff !== 0) return dateDiff;
                    return Number(b.id || 0) - Number(a.id || 0);
                });

            renderFilterPills();
            applyFilters();
            openDeepLinkedPoster();
        });
    }

    document.addEventListener("DOMContentLoaded", function () {
        bindEvents();
        loadPosters();
    });
})();
