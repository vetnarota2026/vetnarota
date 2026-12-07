"use strict";

(() => {
  // Edite aqui o destino do link externo do Google.
  const GOOGLE_REVIEW_URL = "https://g.page/r/CZmsmcgtV8kBEAI/review";
  // Cada página exibe no máximo seis avaliações.
  const PAGE_SIZE = 6;

  const section = document.getElementById("avaliacoes");
  if (!section) return;

  const api = window.VetNaRotaReviewsApi;
  const grid = section.querySelector("#vr-review-grid");
  const pagination = section.querySelector("#vr-pagination");
  const score = section.querySelector("#vr-average-score");
  const averageStars = section.querySelector("#vr-average-stars");
  const averageCaption = section.querySelector("#vr-average-caption");
  const emptyAnnouncement = section.querySelector("#vr-empty-announcement");
  const googleLink = section.querySelector("#vr-google-link");
  const photoLightbox = section.querySelector("#vr-photo-lightbox");
  const lightboxImage = section.querySelector("#vr-lightbox-image");
  const notice = section.querySelector("#vr-notice");

  let reviews = [];
  let storageReady = false;
  let isLoading = true;
  let currentPage = 1;
  let pageTransitioning = false;
  let noticeTimer = null;
  let photoScrollY = null;
  let savedBodyStyles = null;

  function sortReviews(items) {
    if (!Array.isArray(items)) {
      throw new TypeError("A lista de avaliações recebida não é válida.");
    }

    return items
      .map((review) => {
        if (!review || typeof review !== "object") return null;
        return {
          id: String(review.id || ""),
          rating: Number(review.rating !== undefined ? review.rating : review.nota),
          tutor: String(review.tutor || review.nomeTutor || ""),
          patient: String(review.patient || review.nomePaciente || ""),
          serviceType: String(
            review.serviceType || review.tipoAtendimento || "",
          ),
          comment: String(review.comment || review.comentario || ""),
          photo: String(review.photo || review.fotoUrl || ""),
          createdAt: String(review.createdAt || review.data || ""),
        };
      })
      .filter((review) => {
        return (
          review &&
          review.id &&
          Number.isInteger(review.rating) &&
          review.rating >= 1 &&
          review.rating <= 5 &&
          review.tutor &&
          review.patient &&
          review.serviceType &&
          !Number.isNaN(Date.parse(review.createdAt))
        );
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  function updateSummary() {
    if (!reviews.length) {
      score.textContent = "—";
      averageStars.setAttribute("aria-label", "Nenhuma avaliação publicada");
      if (storageReady) {
        averageCaption.textContent = "seja o primeiro a avaliar";
      } else {
        averageCaption.textContent = isLoading
          ? "Carregando avaliações..."
          : "Não foi possível carregar as avaliações";
      }
      return;
    }

    const average =
      reviews.reduce((total, review) => total + review.rating, 0) /
      reviews.length;
    const formattedAverage = average.toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });

    score.textContent = formattedAverage;
    averageStars.setAttribute(
      "aria-label",
      `Média ${formattedAverage} de 5 em ${reviews.length} avaliações`,
    );
    averageCaption.textContent = "média dos atendimentos";
  }

  function createStars(rating) {
    const stars = document.createElement("span");
    stars.className = "vr-review-stars";
    stars.setAttribute("role", "img");
    stars.setAttribute("aria-label", `${rating} de 5 estrelas`);

    for (let value = 1; value <= 5; value++) {
      const star = document.createElement("span");
      star.textContent = value <= rating ? "★" : "☆";
      if (value > rating) star.className = "vr-star-empty";
      stars.append(star);
    }

    return stars;
  }

  function isSafePhotoSource(source) {
    return (
      typeof source === "string" &&
      (/^https:\/\//i.test(source) ||
        /^data:image\/jpeg;base64,/i.test(source))
    );
  }

  function createReviewCard(review) {
    const card = document.createElement("article");
    card.className = "vr-review-card";
    card.dataset.reviewId = review.id;

    const top = document.createElement("div");
    top.className = "vr-review-top";
    top.append(createStars(review.rating));

    if (isSafePhotoSource(review.photo)) {
      const photoButton = document.createElement("button");
      photoButton.className = "vr-photo-thumb";
      photoButton.type = "button";
      photoButton.setAttribute(
        "aria-label",
        `Ampliar foto do paciente de ${review.patient}`,
      );

      const photo = document.createElement("img");
      photo.src = review.photo;
      photo.alt = `Paciente ${review.patient}`;
      photoButton.append(photo);
      top.append(photoButton);
    }

    const footer = document.createElement("div");
    const author = document.createElement("strong");
    author.className = "vr-review-author";
    author.textContent = review.tutor;
    const details = document.createElement("span");
    details.className = "vr-review-details";
    details.textContent = `${review.patient} · ${review.serviceType}`;
    footer.append(author, details);

    card.append(top);
    if (review.comment) {
      const quote = document.createElement("p");
      quote.className = "vr-review-quote";
      quote.textContent = `“${review.comment}”`;
      card.append(quote);
    }
    card.append(footer);
    return card;
  }

  function createEmptyCard() {
    const card = document.createElement("article");
    card.className = "vr-review-card is-empty";
    card.setAttribute("aria-hidden", "true");

    const stars = document.createElement("div");
    stars.className = "vr-ghost-stars";
    stars.textContent = "☆☆☆☆☆";
    card.append(stars);

    for (let index = 0; index < 3; index++) {
      const line = document.createElement("div");
      line.className = "vr-skeleton-line";
      card.append(line);
    }

    const copy = document.createElement("p");
    copy.className = "vr-empty-copy";
    copy.textContent = "Sua avaliação pode aparecer aqui";
    const nameLine = document.createElement("div");
    nameLine.className = "vr-skeleton-line is-short";
    card.append(copy, nameLine);
    return card;
  }

  function getPageItems(page) {
    const start = (page - 1) * PAGE_SIZE;
    return reviews.slice(start, start + PAGE_SIZE);
  }

  function renderGrid() {
    grid.replaceChildren();

    if (!reviews.length) {
      for (let index = 0; index < 3; index++) {
        grid.append(createEmptyCard());
      }
      return;
    }

    getPageItems(currentPage).forEach((review) => {
      grid.append(createReviewCard(review));
    });
  }

  function getVisiblePages(totalPages) {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const pages = [1];
    const firstMiddlePage = Math.max(2, currentPage - 1);
    const lastMiddlePage = Math.min(totalPages - 1, currentPage + 1);

    if (firstMiddlePage > 2) pages.push(null);
    for (let page = firstMiddlePage; page <= lastMiddlePage; page++) {
      pages.push(page);
    }
    if (lastMiddlePage < totalPages - 1) pages.push(null);
    pages.push(totalPages);
    return pages;
  }

  function createPageButton(label, ariaLabel, page, options = {}) {
    const button = document.createElement("button");
    button.className = "vr-page-button";
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-label", ariaLabel);

    if (options.disabled) button.disabled = true;
    if (options.current) button.setAttribute("aria-current", "page");
    if (!options.disabled && !options.current) {
      button.addEventListener("click", () => changePage(page));
    }
    return button;
  }

  function renderPagination() {
    const totalPages = Math.ceil(reviews.length / PAGE_SIZE);
    pagination.replaceChildren();
    pagination.hidden = totalPages <= 1;
    if (pagination.hidden) return;

    pagination.append(
      createPageButton("‹", "Página anterior", currentPage - 1, {
        disabled: currentPage === 1,
      }),
    );

    getVisiblePages(totalPages).forEach((page) => {
      if (page === null) {
        const ellipsis = document.createElement("span");
        ellipsis.className = "vr-page-ellipsis";
        ellipsis.setAttribute("aria-hidden", "true");
        ellipsis.textContent = "…";
        pagination.append(ellipsis);
        return;
      }

      pagination.append(
        createPageButton(String(page), `Página ${page}`, page, {
          current: page === currentPage,
        }),
      );
    });

    pagination.append(
      createPageButton("›", "Próxima página", currentPage + 1, {
        disabled: currentPage === totalPages,
      }),
    );
  }

  function changePage(page) {
    const totalPages = Math.ceil(reviews.length / PAGE_SIZE);
    if (
      pageTransitioning ||
      page < 1 ||
      page > totalPages ||
      page === currentPage
    ) {
      return;
    }

    pageTransitioning = true;
    grid.setAttribute("aria-busy", "true");
    grid.classList.add("is-changing");
    window.setTimeout(() => {
      currentPage = page;
      renderGrid();
      renderPagination();
      grid.classList.remove("is-changing");
      grid.removeAttribute("aria-busy");
      pageTransitioning = false;
      grid.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    }, 180);
  }

  function showNotice(message, actionLabel = "", action = null, duration = 4000) {
    window.clearTimeout(noticeTimer);
    notice.replaceChildren();

    const text = document.createElement("span");
    text.textContent = message;
    notice.append(text);

    if (action && actionLabel) {
      const button = document.createElement("button");
      button.className = "vr-undo-button";
      button.type = "button";
      button.textContent = actionLabel;
      button.addEventListener(
        "click",
        () => {
          hideNotice();
          action();
        },
        { once: true },
      );
      notice.append(button);
    }

    notice.classList.add("is-visible");
    if (duration > 0) noticeTimer = window.setTimeout(hideNotice, duration);
  }

  function hideNotice() {
    window.clearTimeout(noticeTimer);
    notice.classList.remove("is-visible");
    notice.replaceChildren();
  }

  function render() {
    const totalPages = Math.ceil(reviews.length / PAGE_SIZE);
    if (totalPages && currentPage > totalPages) currentPage = totalPages;
    updateSummary();
    renderGrid();
    renderPagination();
  }

  function openPhoto(button) {
    const image = button.querySelector("img");
    if (!image || photoLightbox.open) return;
    const source = new URL(image.src);
    if (source.hostname === "drive.google.com" && source.pathname === "/thumbnail") {
      source.searchParams.set("sz", "w1600");
    }
    lightboxImage.src = source.href;
    lightboxImage.alt = image.alt;

    const bodyStyle = document.body.style;
    const properties = ["overflow-x", "overflow-y", "padding-right"];
    savedBodyStyles = properties.map((property) => ({
      property,
      value: bodyStyle.getPropertyValue(property),
      priority: bodyStyle.getPropertyPriority(property),
    }));
    photoScrollY = window.scrollY;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      const padding = parseFloat(window.getComputedStyle(document.body).paddingRight);
      bodyStyle.setProperty("padding-right", `${padding + scrollbarWidth}px`);
    }
    bodyStyle.setProperty("overflow-x", "hidden");
    bodyStyle.setProperty("overflow-y", "hidden");
    photoLightbox.setAttribute("open", "");
  }

  function closePhoto() {
    if (!photoLightbox.open) return;
    photoLightbox.removeAttribute("open");
    savedBodyStyles.forEach(({ property, value, priority }) => {
      if (value) document.body.style.setProperty(property, value, priority);
      else document.body.style.removeProperty(property);
    });
    lightboxImage.removeAttribute("src");
    lightboxImage.alt = "";
    if (window.scrollY !== photoScrollY) {
      console.warn("A posição da página mudou enquanto a foto estava aberta.");
    }
    savedBodyStyles = null;
    photoScrollY = null;
  }

  grid.addEventListener("click", (event) => {
    const photoButton = event.target.closest(".vr-photo-thumb");
    if (photoButton) openPhoto(photoButton);
  });

  section.querySelector("#vr-lightbox-close").addEventListener("click", closePhoto);
  photoLightbox.addEventListener("click", (event) => {
    if (event.target === photoLightbox) closePhoto();
  });
  photoLightbox.addEventListener("touchmove", (event) => event.preventDefault(), {
    passive: false,
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePhoto();
  });

  googleLink.href = GOOGLE_REVIEW_URL;

  emptyAnnouncement.textContent = "Carregando avaliações...";
  render();

  api
    .listApprovedReviews()
    .then((items) => {
      reviews = sortReviews(items);
      storageReady = true;
      isLoading = false;
      emptyAnnouncement.textContent = reviews.length
        ? `${reviews.length} avaliações publicadas.`
        : "Ainda não há avaliações publicadas.";
      render();
    })
    .catch((error) => {
      reviews = [];
      storageReady = false;
      isLoading = false;
      console.error("Falha ao carregar avaliações aprovadas:", error);
      emptyAnnouncement.textContent =
        "Não foi possível carregar as avaliações agora.";
      render();
      showNotice(
        "Não foi possível carregar as avaliações agora. Tente novamente mais tarde.",
        "",
        null,
        0,
      );
    });

  if (window.location.hash === "#avaliacoes") {
    window.requestAnimationFrame(() => {
      grid.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
  }
})();
