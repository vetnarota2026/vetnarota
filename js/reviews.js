"use strict";

(() => {
  // Edite aqui o destino do link externo do Google.
  const GOOGLE_REVIEW_URL = "https://g.page/r/CZmsmcgtV8kBEAI/review";
  // Cada página exibe no máximo seis avaliações.
  const PAGE_SIZE = 6;
  const ADMIN_SESSION_MS = 15 * 60 * 1000;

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
  const deleteDialog = section.querySelector("#vr-delete-dialog");
  const notice = section.querySelector("#vr-notice");

  let reviews = [];
  let storageReady = false;
  let isLoading = true;
  let currentPage = 1;
  let pageTransitioning = false;
  let adminActive = false;
  let adminPin = "";
  let adminTimer = null;
  let adminSubmitting = false;
  let pendingDeleteId = "";
  let pendingUndo = null;
  let undoTimer = null;
  let noticeTimer = null;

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

  function createDeleteButton(review) {
    const button = document.createElement("button");
    button.className = "vr-delete-review";
    button.type = "button";
    button.dataset.reviewId = review.id;
    button.setAttribute("aria-label", `Excluir avaliação de ${review.tutor}`);
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg><span>Excluir</span>';
    return button;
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
    card.append(footer, createDeleteButton(review));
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

  function showUndoNotice(review) {
    window.clearTimeout(undoTimer);
    pendingUndo = review;
    showNotice(
      "Avaliação excluída",
      "Desfazer",
      () => {
        if (!pendingUndo) return;
        const restoredReview = pendingUndo;
        window.clearTimeout(undoTimer);
        pendingUndo = null;
        (async () => {
          try {
            await api.undoDelete(restoredReview.id, adminPin);
            reviews = sortReviews(await api.listApprovedReviews());
            currentPage = 1;
            storageReady = true;
            render();
            showNotice("Avaliação restaurada.", "", null, 3500);
          } catch (error) {
            console.error("Falha ao restaurar avaliação:", error);
            showNotice(
              error.message || "Não foi possível restaurar a avaliação.",
              "",
              null,
              6000,
            );
          }
        })();
      },
      8000,
    );
    undoTimer = window.setTimeout(() => {
      pendingUndo = null;
    }, 8000);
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
    if (!image) return;
    lightboxImage.src = image.src;
    lightboxImage.alt = image.alt;
    photoLightbox.showModal();
  }

  async function deleteReview(reviewId) {
    if (!adminActive || !storageReady) return;
    const review = reviews.find((item) => item.id === reviewId);
    if (!review) {
      deleteDialog.close();
      showNotice("Essa avaliação não está mais disponível.", "", null, 5000);
      return;
    }

    try {
      await api.deleteReview(reviewId, adminPin);
    } catch (error) {
      console.error("Falha ao excluir avaliação:", error);
      showNotice(
        error.message || "Não foi possível excluir a avaliação.",
        "",
        null,
        6000,
      );
      deleteDialog.close();
      return;
    }

    const card = [...grid.querySelectorAll(".vr-review-card")].find(
      (item) => item.dataset.reviewId === reviewId,
    );
    reviews = reviews.filter((item) => item.id !== reviewId);
    deleteDialog.close();
    if (card) card.classList.add("is-removing");
    window.setTimeout(() => {
      render();
      showUndoNotice(review);
    }, 220);
  }

  function deactivateAdmin() {
    adminActive = false;
    adminPin = "";
    window.clearTimeout(adminTimer);
    adminTimer = null;
    section.classList.remove("vr-admin-enabled");
    section.querySelector("#vr-admin-toggle").setAttribute(
      "aria-label",
      "Abrir modo administrador",
    );
    section.querySelector("#vr-admin-toggle").setAttribute(
      "aria-expanded",
      "false",
    );
    section.querySelector("#vr-admin-panel").hidden = true;
    section.querySelector("#vr-admin-pin").value = "";
    section.querySelector("#vr-admin-error").textContent = "";
    if (deleteDialog.open) deleteDialog.close();
    render();
  }

  grid.addEventListener("click", (event) => {
    const deleteButton = event.target.closest(".vr-delete-review");
    if (deleteButton && adminActive) {
      pendingDeleteId = deleteButton.dataset.reviewId;
      deleteDialog.showModal();
      return;
    }

    const photoButton = event.target.closest(".vr-photo-thumb");
    if (photoButton) openPhoto(photoButton);
  });

  section.querySelector("#vr-delete-cancel").addEventListener("click", () => {
    pendingDeleteId = "";
  });
  deleteDialog.addEventListener("close", () => {
    pendingDeleteId = "";
  });
  section.querySelector("#vr-delete-confirm").addEventListener("click", () => {
    if (!pendingDeleteId) return;
    deleteReview(pendingDeleteId);
  });

  section.querySelector("#vr-lightbox-close").addEventListener("click", () => {
    photoLightbox.close();
  });
  photoLightbox.addEventListener("click", (event) => {
    if (event.target === photoLightbox) photoLightbox.close();
  });
  photoLightbox.addEventListener("close", () => {
    lightboxImage.removeAttribute("src");
    lightboxImage.alt = "";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && photoLightbox.open) {
      event.preventDefault();
      photoLightbox.close();
    }
  });

  section.querySelector("#vr-admin-toggle").addEventListener("click", () => {
    if (adminActive) {
      deactivateAdmin();
      return;
    }

    const panel = section.querySelector("#vr-admin-panel");
    panel.hidden = !panel.hidden;
    section.querySelector("#vr-admin-toggle").setAttribute(
      "aria-expanded",
      String(!panel.hidden),
    );
    if (!panel.hidden) section.querySelector("#vr-admin-pin").focus();
  });

  section.querySelector("#vr-admin-panel").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (adminSubmitting) return;
    const pinInput = section.querySelector("#vr-admin-pin");
    const error = section.querySelector("#vr-admin-error");
    const submitButton = section.querySelector(".vr-admin-submit");
    const submittedPin = pinInput.value;
    adminSubmitting = true;
    submitButton.disabled = true;
    error.textContent = "";

    try {
      await api.verifyAdminPin(submittedPin);
      adminPin = submittedPin;
      pinInput.removeAttribute("aria-invalid");
      adminActive = true;
      section.classList.add("vr-admin-enabled");
      section.querySelector("#vr-admin-toggle").setAttribute(
        "aria-label",
        "Desativar modo administrador",
      );
      section.querySelector("#vr-admin-toggle").setAttribute(
        "aria-expanded",
        "false",
      );
      section.querySelector("#vr-admin-panel").hidden = true;
      pinInput.value = "";
      window.clearTimeout(adminTimer);
      adminTimer = window.setTimeout(deactivateAdmin, ADMIN_SESSION_MS);
      render();
    } catch (requestError) {
      pinInput.setAttribute("aria-invalid", "true");
      error.textContent =
        requestError.message || "Não foi possível validar o PIN.";
      pinInput.focus();
    } finally {
      adminSubmitting = false;
      submitButton.disabled = false;
    }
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
