(function () {
    "use strict";

    var API_URL = "/api/blogs.php";
    var FALLBACK_JSON = "/data/blogs.json";

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    async function fetchBlogs() {
        try {
            var res = await fetch(API_URL + "?t=" + Date.now(), { cache: "no-store" });
            if (res.ok) {
                var data = await res.json();
                if (data && data.ok && Array.isArray(data.blogs)) {
                    return data.blogs;
                }
            }
        } catch (e) {
            // Fallback to static JSON when PHP is unavailable (e.g., Live Server)
        }

        try {
            var fbRes = await fetch(FALLBACK_JSON + "?t=" + Date.now(), { cache: "no-store" });
            if (fbRes.ok) {
                var list = await fbRes.json();
                if (Array.isArray(list)) {
                    return list.filter(function (item) {
                        return item && (!item.status || String(item.status).toLowerCase() === "published");
                    });
                }
            }
        } catch (e2) {
            // Ignore
        }
        return [];
    }

    function buildModalArticleHtml(blog) {
        var html = "";
        if (Array.isArray(blog.sections) && blog.sections.length > 0) {
            blog.sections.forEach(function (sec) {
                if (sec.heading) {
                    html += '<h3 class="dt-blog-modal-subheading">' + escapeHtml(sec.heading) + "</h3>";
                }
                if (Array.isArray(sec.paragraphs)) {
                    sec.paragraphs.forEach(function (p) {
                        html += "<p>" + escapeHtml(p) + "</p>";
                    });
                }
            });
        } else {
            html += "<p>" + escapeHtml(blog.description || "") + "</p>";
        }

        html +=
            '<div class="dt-blog-cta-box">' +
            '  <h3>Book your ride with Deepa Travels</h3>' +
            '  <p>' +
            '    <strong>Phone:</strong> ' +
            '    <a href="tel:+917358665487">73586 65487</a> / ' +
            '    <a href="tel:+917397117582">73971 17582</a><br>' +
            '    <strong>Website:</strong> ' +
            '    <a href="https://deepatravelspondy.com/" target="_blank" rel="noopener noreferrer">https://deepatravelspondy.com/</a>' +
            '  </p>' +
            '  <div class="dt-blog-cta-actions">' +
            '    <a href="https://wa.me/917358665487?text=' + encodeURIComponent("Hello Deepa Travels, I would like to enquire about " + (blog.title || "a taxi booking") + ".") + '" target="_blank" rel="noopener noreferrer" class="dt-blog-btn dt-blog-btn-wa"><i class="fa fa-whatsapp" aria-hidden="true"></i> Book on WhatsApp</a>' +
            '    <a href="tel:+917358665487" class="dt-blog-btn dt-blog-btn-dark"><i class="fa fa-phone" aria-hidden="true"></i> Call 73586 65487</a>' +
            '  </div>' +
            '</div>';

        return html;
    }

    function openBlogModal(blog) {
        var existing = document.getElementById("dtBlogModal");
        if (!existing) {
            existing = document.createElement("div");
            existing.id = "dtBlogModal";
            existing.className = "dt-blog-modal";
            existing.setAttribute("role", "dialog");
            existing.setAttribute("aria-modal", "true");
            existing.innerHTML =
                '<div class="dt-blog-modal-dialog">' +
                '  <button type="button" class="dt-blog-modal-close" aria-label="Close popup">&times;</button>' +
                '  <div class="dt-blog-modal-img-wrap"><img id="dtBlogModalImg" src="" alt=""></div>' +
                '  <div class="dt-blog-modal-body">' +
                '    <h2 id="dtBlogModalTitle"></h2>' +
                '    <div id="dtBlogModalContent" class="dt-blog-modal-content"></div>' +
                '  </div>' +
                '</div>';
            document.body.appendChild(existing);

            existing.addEventListener("click", function (e) {
                if (e.target === existing || e.target.classList.contains("dt-blog-modal-close")) {
                    existing.classList.remove("open");
                    document.body.style.overflow = "";
                }
            });
            document.addEventListener("keydown", function (e) {
                if (e.key === "Escape" && existing.classList.contains("open")) {
                    existing.classList.remove("open");
                    document.body.style.overflow = "";
                }
            });
        }

        var img = document.getElementById("dtBlogModalImg");
        var titleEl = document.getElementById("dtBlogModalTitle");
        var contentEl = document.getElementById("dtBlogModalContent");
        var dialog = existing.querySelector(".dt-blog-modal-dialog");

        img.src = blog.image || "/images/white%20town.jpg";
        img.alt = blog.imageAlt || blog.title || "One Way Drop Taxi Service in Pondicherry";
        titleEl.textContent = blog.title || "";
        contentEl.innerHTML = buildModalArticleHtml(blog);

        if (dialog) dialog.scrollTop = 0;
        existing.classList.add("open");
        document.body.style.overflow = "hidden";
    }

    function renderBlogs(blogs) {
        var grid = document.getElementById("blogsGrid");
        if (!grid) return;

        if (!blogs || blogs.length === 0) {
            grid.className = "";
            grid.innerHTML =
                '<div class="dt-blog-empty">' +
                '<i class="fa fa-newspaper-o" aria-hidden="true"></i>' +
                '<h3>No Blogs Published Yet</h3>' +
                '<p>Check back soon for Pondicherry travel guides, route tips, and updates from Deepa Travels.</p>' +
                '</div>';
            return;
        }

        grid.className = "dt-blogs-grid";
        grid.innerHTML = blogs.map(function (blog, idx) {
            var imgSrc = blog.image || "/images/white%20town.jpg";
            var imgAlt = escapeHtml(blog.imageAlt || blog.title || "One Way Drop Taxi Service in Pondicherry");
            var title = escapeHtml(blog.title || "Deepa Travels Blog");
            var desc = escapeHtml(blog.description || "");
            return (
                '<article class="dt-blog-card" data-blog-idx="' + idx + '" tabindex="0" role="button" aria-label="Read ' + title + '">' +
                '  <div class="dt-blog-media">' +
                '    <img src="' + escapeHtml(imgSrc) + '" alt="' + imgAlt + '" loading="lazy">' +
                '  </div>' +
                '  <div class="dt-blog-body">' +
                '    <h2 class="dt-blog-title">' + title + '</h2>' +
                '    <p class="dt-blog-desc">' + desc + '</p>' +
                '    <span class="dt-blog-readmore">Read More <i class="fa fa-angle-right" aria-hidden="true"></i></span>' +
                '  </div>' +
                '</article>'
            );
        }).join("");

        grid.querySelectorAll("article.dt-blog-card[data-blog-idx]").forEach(function (card) {
            card.addEventListener("click", function () {
                var idx = parseInt(card.getAttribute("data-blog-idx"), 10);
                if (!isNaN(idx) && blogs[idx]) {
                    openBlogModal(blogs[idx]);
                }
            });
            card.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    card.click();
                }
            });
        });
    }

    document.addEventListener("DOMContentLoaded", async function () {
        var blogs = await fetchBlogs();
        renderBlogs(blogs);
    });
})();
