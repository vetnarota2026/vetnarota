"use strict";

(() => {
  const header = document.getElementById("header");
  const burger = document.getElementById("burger");
  const mobileMenu = document.getElementById("mobileMenu");

  function setMenuOpen(open) {
    mobileMenu.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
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
    if (event.key === "Escape") setMenuOpen(false);
  });

  document.querySelectorAll("img[data-fallback]").forEach((image) => {
    image.addEventListener("error", () => {
      image.classList.add("img-failed");
      if (image.parentElement) image.parentElement.classList.add("is-fallback");
    });
  });
})();
