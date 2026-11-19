/* =====================================================================
   Deepa Travels Pondicherry - Tariff Page Interactive Logic
   ===================================================================== */
(function () {
    "use strict";

    var WHATSAPP_NUMBER = "917358665487";

    var VEHICLE_RATES = {
        "Sedan (Swift Dzire / Etios)": {
            label: "Sedan (Swift Dzire / Etios)",
            dayRent: 1600,
            below300KmRate: 10,
            above300KmRate: 14,
            driverAllowance: 300,
            local4Hr: 1600,
            local8Hr: 3200,
            extraHr: 300,
            extraKm: 15,
            airportMaa: 3700,
            chennaiCity: 4200
        },
        "SUV (Ertiga / Xylo / Tavera)": {
            label: "SUV (Ertiga / Xylo / Tavera)",
            dayRent: 2300,
            below300KmRate: 12,
            above300KmRate: 18,
            driverAllowance: 400,
            local4Hr: 2300,
            local8Hr: 4000,
            extraHr: 500,
            extraKm: 25,
            airportMaa: 4800,
            chennaiCity: 5500
        },
        "Assured Innova": {
            label: "Assured Innova",
            dayRent: 2500,
            below300KmRate: 12,
            above300KmRate: 20,
            driverAllowance: 400,
            local4Hr: 2500,
            local8Hr: 4500,
            extraHr: 500,
            extraKm: 25,
            airportMaa: 5000,
            chennaiCity: 5700
        },
        "Innova Crysta": {
            label: "Innova Crysta",
            dayRent: 3000,
            below300KmRate: 14,
            above300KmRate: 22,
            driverAllowance: 500,
            local4Hr: 3000,
            local8Hr: 5200,
            extraHr: 550,
            extraKm: 28,
            airportMaa: 5500,
            chennaiCity: 6200
        },
        "Tempo Traveller (12-17 Seater)": {
            label: "Tempo Traveller (12-17 Seater)",
            dayRent: 3500,
            below300KmRate: 15,
            above300KmRate: 23,
            driverAllowance: 500,
            local4Hr: 3500,
            local8Hr: 6000,
            extraHr: 650,
            extraKm: 30,
            airportMaa: 7500,
            chennaiCity: 8200
        }
    };

    function formatINR(amount) {
        return "₹" + Number(amount).toLocaleString("en-IN");
    }

    function initTariffTabs() {
        var tabButtons = document.querySelectorAll("[data-tariff-tab]");
        var sections = document.querySelectorAll("[data-tariff-category]");
        if (!tabButtons.length || !sections.length) return;

        tabButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                var selected = btn.getAttribute("data-tariff-tab");

                tabButtons.forEach(function (b) {
                    b.classList.remove("active");
                    b.setAttribute("aria-pressed", "false");
                });
                btn.classList.add("active");
                btn.setAttribute("aria-pressed", "true");

                sections.forEach(function (sec) {
                    var categories = (sec.getAttribute("data-tariff-category") || "").split(",");
                    if (selected === "all" || categories.indexOf(selected) !== -1) {
                        sec.style.display = "";
                    } else {
                        sec.style.display = "none";
                    }
                });
            });
        });
    }

    function initFareEstimator() {
        var tripSelect = document.getElementById("estTripType");
        var vehicleSelect = document.getElementById("estVehicle");
        var distanceInput = document.getElementById("estDistance");
        var distanceWrap = document.getElementById("estDistanceWrap");
        var priceEl = document.getElementById("estPriceValue");
        var metaEl = document.getElementById("estMetaText");
        var bookBtn = document.getElementById("estBookBtn");

        if (!tripSelect || !vehicleSelect || !distanceInput || !priceEl || !metaEl) return;

        function updateEstimate() {
            var trip = tripSelect.value;
            var vehicleKey = vehicleSelect.value;
            var rate = VEHICLE_RATES[vehicleKey] || VEHICLE_RATES["Sedan (Swift Dzire / Etios)"];
            var km = Math.max(20, parseInt(distanceInput.value, 10) || 150);

            var estimatedFare = 0;
            var breakdown = "";
            var needsKm = trip === "outstation" || trip === "oneway" || trip === "roundtrip";

            if (distanceWrap) {
                distanceWrap.style.opacity = needsKm ? "1" : "0.55";
                distanceInput.disabled = !needsKm;
            }

            if (trip === "local4") {
                estimatedFare = rate.local4Hr;
                breakdown = "4 Hrs / 40 Km Local Package • Extra Hr " + formatINR(rate.extraHr) + " • Extra Km " + formatINR(rate.extraKm);
            } else if (trip === "local8") {
                estimatedFare = rate.local8Hr;
                breakdown = "8 Hrs / 80 Km Sightseeing Package • Extra Hr " + formatINR(rate.extraHr) + " • Extra Km " + formatINR(rate.extraKm);
            } else if (trip === "fullday") {
                estimatedFare = rate.dayRent;
                breakdown = "12 Hrs Day Rent " + formatINR(rate.dayRent) + " + " + formatINR(rate.below300KmRate) + "/km (below 300 km) + Driver " + formatINR(rate.driverAllowance);
            } else if (trip === "airport") {
                estimatedFare = rate.airportMaa;
                breakdown = "Pondicherry ↔ Chennai Airport Drop (Tollgate Included)";
            } else if (trip === "oneway") {
                var effectiveOneWayKm = Math.max(150, km);
                if (effectiveOneWayKm === 150) {
                    estimatedFare = rate.chennaiCity;
                    breakdown = "150 Km One-Way Drop Package (Tollgate Included for Chennai route)";
                } else {
                    estimatedFare = effectiveOneWayKm * rate.above300KmRate + rate.driverAllowance;
                    breakdown = effectiveOneWayKm + " km × " + formatINR(rate.above300KmRate) + "/km + Driver " + formatINR(rate.driverAllowance) + " (Toll/Parking actuals)";
                }
            } else {
                // Outstation / Round-Trip
                if (km < 300) {
                    estimatedFare = rate.dayRent + km * rate.below300KmRate + rate.driverAllowance;
                    breakdown = "12 Hrs Day Rent " + formatINR(rate.dayRent) + " + (" + km + " km × " + formatINR(rate.below300KmRate) + ") + Driver " + formatINR(rate.driverAllowance);
                } else {
                    estimatedFare = km * rate.above300KmRate + rate.driverAllowance;
                    breakdown = km + " km × " + formatINR(rate.above300KmRate) + "/km (Above 300 km tariff) + Driver " + formatINR(rate.driverAllowance);
                }
            }

            priceEl.textContent = formatINR(estimatedFare) + " est.";
            metaEl.textContent = vehicleKey + " — " + breakdown;

            if (bookBtn) {
                bookBtn.setAttribute("data-book-vehicle", vehicleKey);
                bookBtn.setAttribute("data-book-note", "Estimated Plan: " + tripSelect.options[tripSelect.selectedIndex].text + " (" + formatINR(estimatedFare) + " est.)");
            }
        }

        tripSelect.addEventListener("change", updateEstimate);
        vehicleSelect.addEventListener("change", updateEstimate);
        distanceInput.addEventListener("input", updateEstimate);
        updateEstimate();
    }

    function scrollToBookingForm(vehicle, note, drop) {
        var formSection = document.getElementById("booking-enquiry");
        var vehicleField = document.getElementById("bookVehicle");
        var dropField = document.getElementById("bookDrop");
        var msgField = document.getElementById("bookMessage");
        var nameField = document.getElementById("bookName");

        if (vehicleField && vehicle) {
            for (var i = 0; i < vehicleField.options.length; i++) {
                if (vehicleField.options[i].value === vehicle || vehicleField.options[i].text.indexOf(vehicle) !== -1) {
                    vehicleField.selectedIndex = i;
                    break;
                }
            }
        }
        if (dropField && drop) {
            dropField.value = drop;
        }
        if (msgField && note) {
            msgField.value = note;
        }
        if (formSection) {
            formSection.scrollIntoView({ behavior: "smooth", block: "start" });
            setTimeout(function () {
                if (nameField) nameField.focus();
            }, 450);
        }
    }

    function initBookingTriggers() {
        document.addEventListener("click", function (e) {
            var trigger = e.target.closest("[data-book-vehicle]");
            if (!trigger) return;
            e.preventDefault();
            var vehicle = trigger.getAttribute("data-book-vehicle");
            var note = trigger.getAttribute("data-book-note") || "";
            var drop = trigger.getAttribute("data-book-drop") || "";
            scrollToBookingForm(vehicle, note, drop);
        });
    }

    function initBookingForm() {
        var form = document.getElementById("tariffBookingForm");
        var dateInput = document.getElementById("bookDate");
        var feedback = document.getElementById("bookingFormFeedback");

        if (dateInput) {
            var today = new Date().toISOString().split("T")[0];
            dateInput.setAttribute("min", today);
            if (!dateInput.value) dateInput.value = today;
        }

        if (!form || !feedback) return;

        form.addEventListener("submit", function (e) {
            e.preventDefault();

            var name = document.getElementById("bookName").value.trim();
            var phone = document.getElementById("bookPhone").value.trim();
            var pickup = document.getElementById("bookPickup").value.trim();
            var drop = document.getElementById("bookDrop").value.trim();
            var date = document.getElementById("bookDate").value;
            var time = document.getElementById("bookTime").value;
            var vehicle = document.getElementById("bookVehicle").value;
            var passengers = document.getElementById("bookPassengers").value;
            var message = document.getElementById("bookMessage").value.trim();

            var cleanPhone = phone.replace(/\D/g, "");
            if (!name || cleanPhone.length < 10 || !pickup || !drop || !date || !time || !vehicle || !passengers) {
                feedback.className = "dt-form-feedback is-error";
                feedback.style.display = "block";
                feedback.innerHTML = "<strong>Please check your details:</strong> Enter your full name, a valid 10-digit mobile number, pickup/drop locations, travel date, time, vehicle type, and passenger count.";
                return;
            }

            var waText = [
                "Hello Deepa Travels Pondicherry, I would like to book / get a quote:",
                "Name: " + name,
                "Mobile: " + phone,
                "Pickup: " + pickup,
                "Drop: " + drop,
                "Travel Date: " + date,
                "Pickup Time: " + time,
                "Vehicle: " + vehicle,
                "Passengers: " + passengers,
                message ? "Message: " + message : ""
            ].filter(Boolean).join("\n");

            var waHref = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(waText);

            feedback.className = "dt-form-feedback";
            feedback.style.display = "block";
            feedback.innerHTML =
                '<div style="margin-bottom:10px;"><strong><i class="fa fa-check-circle"></i> Enquiry Ready!</strong> Thank you, ' +
                escapeHtml(name) +
                '. Your trip details (' +
                escapeHtml(pickup) +
                ' to ' +
                escapeHtml(drop) +
                ' in ' +
                escapeHtml(vehicle) +
                ') are prepared for instant confirmation.</div>' +
                '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
                '<a href="' + waHref + '" target="_blank" rel="noopener noreferrer" class="dt-btn dt-btn-whatsapp dt-btn-sm"><i class="fa fa-whatsapp"></i> Send Booking on WhatsApp</a>' +
                '<a href="tel:+917358665487" class="dt-btn dt-btn-dark dt-btn-sm"><i class="fa fa-phone"></i> Call 73586 65487</a>' +
                '</div>';
        });
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    document.addEventListener("DOMContentLoaded", function () {
        initTariffTabs();
        initFareEstimator();
        initBookingTriggers();
        initBookingForm();
    });
})();
