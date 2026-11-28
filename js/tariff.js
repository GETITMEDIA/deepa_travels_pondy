/* =====================================================================
   Deepa Travels Pondicherry - Tariff Page Interactive Logic
   ===================================================================== */
(function () {
    "use strict";

    var WHATSAPP_NUMBER = "917358665487";

    var VEHICLE_RATES = {
        "Sedan (Swift Dzire / Etios)": {
            label: "Sedan (Swift Dzire / Etios)",
            dayRent: 4000,
            below300KmRate: 16,
            above300KmRate: 16,
            driverAllowance: 0,
            local4Hr: 1600,
            local8Hr: 3200,
            extraHr: 300,
            extraKm: 15,
            airportMaa: 3700,
            chennaiCity: 4200
        },
        "SUV (Ertiga / Xylo / Tavera)": {
            label: "SUV (Ertiga / Carens)",
            dayRent: 5200,
            below300KmRate: 20,
            above300KmRate: 20,
            driverAllowance: 0,
            local4Hr: 2300,
            local8Hr: 4000,
            extraHr: 500,
            extraKm: 25,
            airportMaa: 4800,
            chennaiCity: 5500
        },
        "Assured Innova": {
            label: "Toyota Innova",
            dayRent: 5500,
            below300KmRate: 20,
            above300KmRate: 20,
            driverAllowance: 0,
            local4Hr: 2300,
            local8Hr: 4000,
            extraHr: 500,
            extraKm: 25,
            airportMaa: 4800,
            chennaiCity: 5500
        },
        "Innova Crysta": {
            label: "Toyota Innova Crysta",
            dayRent: 6000,
            below300KmRate: 20,
            above300KmRate: 20,
            driverAllowance: 0,
            local4Hr: 3000,
            local8Hr: 5200,
            extraHr: 550,
            extraKm: 28,
            airportMaa: 5500,
            chennaiCity: 6200
        },
        "Tempo Traveller (12-17 Seater)": {
            label: "Tempo Traveller (12+1 Seater)",
            dayRent: 7000,
            below300KmRate: 25,
            above300KmRate: 25,
            driverAllowance: 0,
            local4Hr: 3500,
            local8Hr: 6000,
            extraHr: 500,
            extraKm: 25,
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
        var nameInput = document.getElementById("bookName");
        var phoneInput = document.getElementById("bookPhone");
        var phoneWrap = document.getElementById("bookPhoneWrap");
        var pickupInput = document.getElementById("bookPickup");
        var dropInput = document.getElementById("bookDrop");
        var dateInput = document.getElementById("bookDate");
        var timeInput = document.getElementById("bookTime");
        var passengersInput = document.getElementById("bookPassengers");
        var vehicleSelect = document.getElementById("bookVehicle");
        var messageInput = document.getElementById("bookMessage");
        var feedback = document.getElementById("bookingFormFeedback");

        if (!form) return;

        // Ensure date cannot be set before today
        var today = new Date().toISOString().split("T")[0];
        if (dateInput) {
            dateInput.setAttribute("min", today);
            if (!dateInput.value) dateInput.value = today;
        }

        function showFieldError(fieldId, errorMsg) {
            var input = document.getElementById(fieldId);
            var err = document.getElementById("err-" + fieldId);
            var wrap = fieldId === "bookPhone" ? phoneWrap : null;

            if (input) {
                input.classList.add("is-invalid");
                input.classList.remove("is-valid");
            }
            if (wrap) {
                wrap.classList.add("is-invalid");
                wrap.classList.remove("is-valid");
            }
            if (err) {
                err.textContent = errorMsg;
                err.classList.add("show");
            }
        }

        function clearFieldError(fieldId) {
            var input = document.getElementById(fieldId);
            var err = document.getElementById("err-" + fieldId);
            var wrap = fieldId === "bookPhone" ? phoneWrap : null;

            if (input) {
                input.classList.remove("is-invalid");
                input.classList.add("is-valid");
            }
            if (wrap) {
                wrap.classList.remove("is-invalid");
                wrap.classList.add("is-valid");
            }
            if (err) {
                err.textContent = "";
                err.classList.remove("show");
            }
        }

        function validateName() {
            if (!nameInput) return true;
            var val = nameInput.value.trim();
            if (!val) {
                showFieldError("bookName", "Please enter your full name.");
                return false;
            }
            if (val.length < 3) {
                showFieldError("bookName", "Name must be at least 3 letters.");
                return false;
            }
            if (!/^[a-zA-Z\s\.\'-]{3,60}$/.test(val)) {
                showFieldError("bookName", "Please enter letters only (no numbers or symbols).");
                return false;
            }
            clearFieldError("bookName");
            return true;
        }

        function validatePhone() {
            if (!phoneInput) return true;
            var val = phoneInput.value.replace(/\D/g, "");
            if (!val) {
                showFieldError("bookPhone", "Mobile number is required.");
                return false;
            }
            if (val.length < 10) {
                showFieldError("bookPhone", "Please enter a 10-digit mobile number (" + val.length + "/10 entered).");
                return false;
            }
            if (!/^[6-9]\d{9}$/.test(val)) {
                showFieldError("bookPhone", "Please enter a valid Indian mobile number starting with 6, 7, 8, or 9.");
                return false;
            }
            clearFieldError("bookPhone");
            return true;
        }

        function validatePickup() {
            if (!pickupInput) return true;
            var val = pickupInput.value.trim();
            if (!val) {
                showFieldError("bookPickup", "Please enter pickup location.");
                return false;
            }
            if (val.length < 3) {
                showFieldError("bookPickup", "Pickup location must be at least 3 characters.");
                return false;
            }
            clearFieldError("bookPickup");
            return true;
        }

        function validateDrop() {
            if (!dropInput) return true;
            var val = dropInput.value.trim();
            if (!val) {
                showFieldError("bookDrop", "Please enter drop location.");
                return false;
            }
            if (val.length < 3) {
                showFieldError("bookDrop", "Drop location must be at least 3 characters.");
                return false;
            }
            clearFieldError("bookDrop");
            return true;
        }

        function validateDate() {
            if (!dateInput) return true;
            var val = dateInput.value;
            if (!val) {
                showFieldError("bookDate", "Travel date is required.");
                return false;
            }
            if (val < today) {
                showFieldError("bookDate", "Travel date cannot be in the past.");
                return false;
            }
            clearFieldError("bookDate");
            return true;
        }

        function validateTime() {
            if (!timeInput) return true;
            var val = timeInput.value;
            if (!val) {
                showFieldError("bookTime", "Pickup time is required.");
                return false;
            }
            clearFieldError("bookTime");
            return true;
        }

        function validatePassengers() {
            if (!passengersInput) return true;
            var val = parseInt(passengersInput.value, 10);
            if (isNaN(val) || val < 1 || val > 25) {
                showFieldError("bookPassengers", "Please enter passengers count between 1 and 25.");
                return false;
            }
            clearFieldError("bookPassengers");
            return true;
        }

        function validateVehicle() {
            if (!vehicleSelect) return true;
            if (!vehicleSelect.value) {
                showFieldError("bookVehicle", "Please select a vehicle type.");
                return false;
            }
            clearFieldError("bookVehicle");
            return true;
        }

        // Live input handling for clean text and 10-digit mobile number
        if (nameInput) {
            nameInput.addEventListener("input", function () {
                // Allow only letters, spaces, dots, hyphens
                this.value = this.value.replace(/[^a-zA-Z\s\.\'-]/g, "");
                if (this.classList.contains("is-invalid") || this.value.trim().length >= 3) {
                    validateName();
                }
            });
            nameInput.addEventListener("blur", validateName);
        }

        if (phoneInput) {
            phoneInput.addEventListener("input", function () {
                var raw = this.value.replace(/\D/g, "");
                // If user pasted with 91 prefix (12 digits) or leading 0 (11 digits)
                if (raw.length === 12 && raw.indexOf("91") === 0) {
                    raw = raw.substring(2);
                } else if (raw.length === 11 && raw.indexOf("0") === 0) {
                    raw = raw.substring(1);
                }
                this.value = raw.slice(0, 10);

                if (this.classList.contains("is-invalid") || this.value.length === 10) {
                    validatePhone();
                }
            });

            phoneInput.addEventListener("keydown", function (e) {
                var allowedKeys = [8, 9, 13, 27, 46, 37, 38, 39, 40];
                if (allowedKeys.indexOf(e.keyCode) !== -1 || (e.ctrlKey === true || e.metaKey === true)) {
                    return;
                }
                // Allow only numbers 0-9
                if ((e.shiftKey || (e.keyCode < 48 || e.keyCode > 57)) && (e.keyCode < 96 || e.keyCode > 105)) {
                    e.preventDefault();
                }
            });

            phoneInput.addEventListener("blur", validatePhone);
        }

        if (pickupInput) {
            pickupInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid")) validatePickup();
            });
            pickupInput.addEventListener("blur", validatePickup);
        }

        if (dropInput) {
            dropInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid")) validateDrop();
            });
            dropInput.addEventListener("blur", validateDrop);
        }

        if (dateInput) {
            dateInput.addEventListener("change", validateDate);
            dateInput.addEventListener("blur", validateDate);
        }

        if (timeInput) {
            timeInput.addEventListener("change", validateTime);
            timeInput.addEventListener("blur", validateTime);
        }

        if (passengersInput) {
            passengersInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid")) validatePassengers();
            });
            passengersInput.addEventListener("blur", validatePassengers);
        }

        if (vehicleSelect) {
            vehicleSelect.addEventListener("change", validateVehicle);
        }

        form.addEventListener("submit", function (e) {
            e.preventDefault();

            var isNameValid = validateName();
            var isPhoneValid = validatePhone();
            var isPickupValid = validatePickup();
            var isDropValid = validateDrop();
            var isDateValid = validateDate();
            var isTimeValid = validateTime();
            var isPassValid = validatePassengers();
            var isVehicleValid = validateVehicle();

            var isAllValid = isNameValid && isPhoneValid && isPickupValid && isDropValid && isDateValid && isTimeValid && isPassValid && isVehicleValid;

            if (!isAllValid) {
                if (feedback) {
                    feedback.className = "dt-form-feedback is-error";
                    feedback.style.display = "block";
                    feedback.innerHTML = '<strong><i class="fa fa-exclamation-circle"></i> Please check your details:</strong> Please fill in all required fields properly. Mobile number must be exactly 10 digits.';
                }

                // Focus first invalid element
                var firstInvalid = form.querySelector(".is-invalid");
                if (firstInvalid) {
                    firstInvalid.focus();
                    firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
                }
                return;
            }

            var name = nameInput.value.trim();
            var cleanPhone = phoneInput.value.replace(/\D/g, "");
            var pickup = pickupInput.value.trim();
            var drop = dropInput.value.trim();
            var date = dateInput.value;
            var time = timeInput.value;
            var vehicle = vehicleSelect.value;
            var passengers = passengersInput.value;
            var message = messageInput ? messageInput.value.trim() : "";

            var formattedPhone = "+91 " + cleanPhone;

            var waText = [
                "Hello Deepa Travels Pondicherry, I would like to book / get a taxi quote:",
                "• Customer Name: " + name,
                "• Mobile Number: " + formattedPhone,
                "• Pickup Location: " + pickup,
                "• Drop Location: " + drop,
                "• Travel Date: " + date,
                "• Pickup Time: " + time,
                "• Passengers: " + passengers,
                "• Vehicle Type: " + vehicle,
                message ? "• Message: " + message : ""
            ].filter(Boolean).join("\n");

            var waHref = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(waText);

            if (feedback) {
                feedback.className = "dt-form-feedback";
                feedback.style.display = "block";
                feedback.innerHTML =
                    '<div style="margin-bottom:12px;">' +
                    '<strong style="font-size:16px; color:#065f46;"><i class="fa fa-check-circle"></i> Booking Details Ready!</strong><br>' +
                    'Thank you <strong>' + escapeHtml(name) + '</strong>. Your ride request from <strong>' + escapeHtml(pickup) + '</strong> to <strong>' + escapeHtml(drop) + '</strong> (' + escapeHtml(vehicle) + ') is confirmed and ready to send via WhatsApp or phone call.' +
                    '</div>' +
                    '<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:14px;">' +
                    '<a href="' + waHref + '" target="_blank" rel="noopener noreferrer" class="dt-btn dt-btn-whatsapp"><i class="fa fa-whatsapp"></i> Send Booking via WhatsApp</a>' +
                    '<a href="tel:+917358665487" class="dt-btn dt-btn-dark"><i class="fa fa-phone"></i> Call 73586 65487 Directly</a>' +
                    '</div>';

                feedback.scrollIntoView({ behavior: "smooth", block: "center" });
            }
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

    function initPosterLightbox() {
        var lightbox = document.getElementById("tariffPosterLightbox");
        var lbImg = document.getElementById("tariffLbImg");
        var lbTitle = document.getElementById("tariffLbTitle");
        var closeBtn = document.getElementById("tariffLbCloseBtn");
        if (!lightbox || !lbImg) return;

        function closeLb() {
            lightbox.classList.remove("open");
            lightbox.setAttribute("aria-hidden", "true");
            document.body.style.overflow = "";
        }

        document.addEventListener("click", function (e) {
            var trigger = e.target.closest("[data-tariff-poster]");
            if (trigger) {
                var src = trigger.getAttribute("data-tariff-poster");
                var title = trigger.getAttribute("data-tariff-title") || "Deepa Travels Tariff Poster";
                lbImg.src = src;
                lbImg.alt = title;
                if (lbTitle) lbTitle.textContent = title;
                lightbox.classList.add("open");
                lightbox.setAttribute("aria-hidden", "false");
                document.body.style.overflow = "hidden";
            }
        });

        if (closeBtn) closeBtn.addEventListener("click", closeLb);
        lightbox.addEventListener("click", function (e) {
            if (e.target === lightbox) closeLb();
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && lightbox.classList.contains("open")) {
                closeLb();
            }
        });
    }

    document.addEventListener("DOMContentLoaded", function () {
        initTariffTabs();
        initFareEstimator();
        initBookingTriggers();
        initBookingForm();
        initPosterLightbox();
    });
})();
