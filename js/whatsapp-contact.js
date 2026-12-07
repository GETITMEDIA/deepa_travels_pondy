(function () {
    "use strict";

    var WHATSAPP_NUMBER = "917358665487";

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function setFieldState(input, wrapper, errEl, errorMessage) {
        if (errorMessage) {
            if (input) {
                input.classList.add("is-invalid");
                input.classList.remove("is-valid");
                input.setAttribute("aria-invalid", "true");
            }
            if (wrapper) {
                wrapper.classList.add("is-invalid");
                wrapper.classList.remove("is-valid");
            }
            if (errEl) {
                errEl.textContent = errorMessage;
                errEl.classList.add("show");
            }
            return false;
        }

        if (input) {
            input.classList.remove("is-invalid");
            input.classList.add("is-valid");
            input.removeAttribute("aria-invalid");
        }
        if (wrapper) {
            wrapper.classList.remove("is-invalid");
            wrapper.classList.add("is-valid");
        }
        if (errEl) {
            errEl.textContent = "";
            errEl.classList.remove("show");
        }
        return true;
    }

    function clearOptionalFieldState(input, errEl) {
        if (input) {
            input.classList.remove("is-invalid", "is-valid");
            input.removeAttribute("aria-invalid");
        }
        if (errEl) {
            errEl.textContent = "";
            errEl.classList.remove("show");
        }
    }

    function initWhatsAppContactForm(form) {
        var nameInput = form.querySelector('input[name="username"]');
        var phoneInput = form.querySelector('input[name="phone"]');
        var phoneWrap = form.querySelector(".dt-phone-field");
        var emailInput = form.querySelector('input[name="email"]');
        var messageInput = form.querySelector('textarea[name="message"]');

        var nameErr = form.querySelector('[data-error-for="username"]');
        var phoneErr = form.querySelector('[data-error-for="phone"]');
        var emailErr = form.querySelector('[data-error-for="email"]');
        var messageErr = form.querySelector('[data-error-for="message"]');
        var feedback = form.querySelector(".dt-contact-feedback");

        function validateName() {
            if (!nameInput) return true;
            var val = nameInput.value.trim();
            if (!val) {
                return setFieldState(nameInput, null, nameErr, "Please enter your full name.");
            }
            if (val.length < 2) {
                return setFieldState(nameInput, null, nameErr, "Full name must be at least 2 characters.");
            }
            if (!/^[a-zA-Z\s.'-]+$/.test(val)) {
                return setFieldState(nameInput, null, nameErr, "Please enter a valid name using letters only.");
            }
            return setFieldState(nameInput, null, nameErr, "");
        }

        function validatePhone() {
            if (!phoneInput) return true;
            var val = phoneInput.value;
            if (!val || val.trim() === "") {
                return setFieldState(phoneInput, phoneWrap, phoneErr, "Mobile number is required.");
            }
            if (/[^0-9]/.test(val)) {
                return setFieldState(
                    phoneInput,
                    phoneWrap,
                    phoneErr,
                    "Mobile number must contain digits only (no letters, spaces, or special characters)."
                );
            }
            if (val.length < 10) {
                return setFieldState(
                    phoneInput,
                    phoneWrap,
                    phoneErr,
                    "Please enter exactly 10 digits after +91 (" + val.length + "/10 entered)."
                );
            }
            if (val.length > 10) {
                return setFieldState(
                    phoneInput,
                    phoneWrap,
                    phoneErr,
                    "Mobile number must be exactly 10 digits after +91 (no more than 10 digits)."
                );
            }
            return setFieldState(phoneInput, phoneWrap, phoneErr, "");
        }

        function validateEmail() {
            if (!emailInput) return true;
            var val = emailInput.value.trim();
            if (!val) {
                clearOptionalFieldState(emailInput, emailErr);
                return true;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
                return setFieldState(
                    emailInput,
                    null,
                    emailErr,
                    "Please enter a valid email address (e.g., name@example.com)."
                );
            }
            return setFieldState(emailInput, null, emailErr, "");
        }

        function validateMessage() {
            if (!messageInput) return true;
            var val = messageInput.value.trim();
            if (!val) {
                return setFieldState(
                    messageInput,
                    null,
                    messageErr,
                    "Please tell us about your travel requirement."
                );
            }
            if (val.length < 3) {
                return setFieldState(
                    messageInput,
                    null,
                    messageErr,
                    "Travel requirement must be at least 3 characters."
                );
            }
            return setFieldState(messageInput, null, messageErr, "");
        }

        if (nameInput) {
            nameInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid") || this.value.trim().length >= 2) {
                    validateName();
                }
            });
            nameInput.addEventListener("blur", validateName);
        }

        if (phoneInput) {
            phoneInput.addEventListener("keydown", function (e) {
                var allowedKeys = ["Backspace", "Delete", "Tab", "Escape", "Enter", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
                if (allowedKeys.indexOf(e.key) !== -1 || e.ctrlKey || e.metaKey) {
                    return;
                }
                if (!/^[0-9]$/.test(e.key)) {
                    e.preventDefault();
                    setFieldState(
                        phoneInput,
                        phoneWrap,
                        phoneErr,
                        "Digits only (0-9). Letters, spaces, and special characters are not allowed."
                    );
                }
            });

            phoneInput.addEventListener("input", function () {
                var raw = this.value;
                var hadNonDigits = /[^0-9]/.test(raw);
                var hadTooManyDigits = raw.replace(/[^0-9]/g, "").length > 10;
                var cleaned = raw.replace(/[^0-9]/g, "").slice(0, 10);

                if (cleaned !== raw) {
                    this.value = cleaned;
                }

                if (hadNonDigits) {
                    setFieldState(
                        phoneInput,
                        phoneWrap,
                        phoneErr,
                        "Digits only (0-9). Letters, spaces, and special characters were removed."
                    );
                    return;
                }

                if (hadTooManyDigits) {
                    setFieldState(
                        phoneInput,
                        phoneWrap,
                        phoneErr,
                        "Only 10 digits are allowed after +91."
                    );
                    return;
                }

                if (this.classList.contains("is-invalid") || cleaned.length === 10) {
                    validatePhone();
                }
            });

            phoneInput.addEventListener("blur", validatePhone);
        }

        if (emailInput) {
            emailInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid") || this.value.trim() === "") {
                    validateEmail();
                }
            });
            emailInput.addEventListener("blur", validateEmail);
        }

        if (messageInput) {
            messageInput.addEventListener("input", function () {
                if (this.classList.contains("is-invalid") || this.value.trim().length >= 3) {
                    validateMessage();
                }
            });
            messageInput.addEventListener("blur", validateMessage);
        }

        form.addEventListener("submit", function (e) {
            e.preventDefault();

            var isNameValid = validateName();
            var isPhoneValid = validatePhone();
            var isEmailValid = validateEmail();
            var isMessageValid = validateMessage();

            if (!(isNameValid && isPhoneValid && isEmailValid && isMessageValid)) {
                if (feedback) {
                    feedback.className = "dt-contact-feedback is-error show";
                    feedback.innerHTML =
                        '<i class="fa fa-exclamation-circle" aria-hidden="true"></i>' +
                        '<div><strong>Please check the highlighted fields.</strong> All required details must be valid before sending on WhatsApp.</div>';
                }

                var firstInvalid = form.querySelector(".is-invalid");
                if (firstInvalid) {
                    var targetFocus = firstInvalid.tagName === "DIV"
                        ? firstInvalid.querySelector("input") || firstInvalid
                        : firstInvalid;
                    targetFocus.focus();
                }
                return;
            }

            var name = nameInput.value.trim();
            var phone = phoneInput.value.trim();
            var email = emailInput ? emailInput.value.trim() : "";
            var message = messageInput.value.trim();

            var messageLines = [
                "Hello Deepa Travels, I have a travel enquiry:",
                "Name: " + name,
                "Mobile: +91 " + phone
            ];
            if (email) {
                messageLines.push("Email: " + email);
            }
            messageLines.push("Requirement: " + message);

            var waUrl = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(messageLines.join("\n"));

            if (feedback) {
                feedback.className = "dt-contact-feedback is-success show";
                feedback.innerHTML =
                    '<i class="fa fa-check-circle" aria-hidden="true"></i>' +
                    '<div>' +
                    '<strong>Thank you, ' + escapeHtml(name) + '!</strong> WhatsApp is opening with your travel enquiry.' +
                    '<div class="dt-feedback-sub">If WhatsApp does not open automatically, <a href="' + escapeHtml(waUrl) + '" target="_blank" rel="noopener noreferrer">click here to open WhatsApp</a>.</div>' +
                    '</div>';
            }

            var popup = window.open(waUrl, "_blank", "noopener,noreferrer");
            if (!popup) {
                window.setTimeout(function () {
                    window.location.href = waUrl;
                }, 800);
            }
        });
    }

    document.addEventListener("DOMContentLoaded", function () {
        var forms = document.querySelectorAll("form[data-dt-wa-form]");
        for (var i = 0; i < forms.length; i++) {
            initWhatsAppContactForm(forms[i]);
        }
    });
})();
