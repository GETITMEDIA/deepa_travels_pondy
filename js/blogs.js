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

    function toPlainSummary(str) {
        var cleaned = String(str || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        if (cleaned.length > 210) {
            return cleaned.slice(0, 160).replace(/\s+\S*$/, "") + "...";
        }
        return cleaned;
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

    function getBlogHref(blog) {
        if (blog.url && /\.html$/i.test(String(blog.url).trim())) {
            return String(blog.url).trim();
        }
        if (blog.slug) {
            var cleanSlug = String(blog.slug).toLowerCase().replace(/\.html$/i, "");
            return "/" + cleanSlug + ".html";
        }
        return "/blogs.html";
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
        grid.innerHTML = blogs.map(function (blog) {
            var imgSrc = blog.image || "/images/blogs/one-way-drop-taxi-pondicherry.jpg";
            var imgAlt = escapeHtml(blog.imageAlt || blog.title || "Deepa Travels Blog");
            var title = escapeHtml(blog.title || "Deepa Travels Blog");
            var desc = escapeHtml(toPlainSummary(blog.description || ""));
            var href = escapeHtml(getBlogHref(blog));

            return (
                '<article class="dt-blog-card">' +
                '  <a href="' + href + '" class="dt-blog-media">' +
                '    <img src="' + escapeHtml(imgSrc) + '" alt="' + imgAlt + '" loading="lazy">' +
                '  </a>' +
                '  <div class="dt-blog-body">' +
                '    <h2 class="dt-blog-title"><a href="' + href + '">' + title + '</a></h2>' +
                '    <p class="dt-blog-desc">' + desc + '</p>' +
                '    <a href="' + href + '" class="dt-blog-readmore">Read More <i class="fa fa-angle-right" aria-hidden="true"></i></a>' +
                '  </div>' +
                '</article>'
            );
        }).join("");
    }

    document.addEventListener("DOMContentLoaded", async function () {
        var blogs = await fetchBlogs();
        renderBlogs(blogs);
    });
})();
