"use strict";

(() => {
  const header = document.getElementById("header");
  const burger = document.getElementById("burger");
  const mobileMenu = document.getElementById("mobileMenu");
  const mobileMenuMedia = window.matchMedia("(max-width: 900px)");

  function setMenuOpen(open) {
    const wasOpen = mobileMenu.classList.contains("open");
    mobileMenu.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    if (open) mobileMenu.querySelector("a").focus({ preventScroll: true });
    else if (wasOpen) burger.focus({ preventScroll: true });
  }

  const updateHeaderShadow = () => {
    header.classList.toggle("scrolled", window.scrollY > 10);
  };
  window.addEventListener("scroll", updateHeaderShadow, { passive: true });
  updateHeaderShadow();

  burger.addEventListener("click", () => {
    setMenuOpen(!mobileMenu.classList.contains("open"));
  });
  mobileMenu
    .querySelectorAll("a")
    .forEach((link) => link.addEventListener("click", () => setMenuOpen(false)));
  document.addEventListener("keydown", (event) => {
    if (!mobileMenu.classList.contains("open")) return;
    if (event.key === "Escape") {
      setMenuOpen(false);
    } else if (event.key === "Tab") {
      const links = [...mobileMenu.querySelectorAll("a[href]")];
      const first = links[0];
      const last = links[links.length - 1];
      if (event.shiftKey && (document.activeElement === first || !mobileMenu.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !mobileMenu.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener("resize", () => {
    if (!mobileMenuMedia.matches && mobileMenu.classList.contains("open")) setMenuOpen(false);
  });

  document.querySelectorAll("img[data-fallback]").forEach((image) => {
    image.addEventListener("error", () => {
      image.classList.add("img-failed");
      if (image.parentElement) image.parentElement.classList.add("is-fallback");
    });
  });
})();
