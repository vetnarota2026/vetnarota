"use strict";

(() => {
  const STORAGE_KEY = "vr-site-reviews:v2";
  const SERVICE_TYPES = Object.freeze([
    "Consulta geral",
    "Microchip",
    "Vacina",
    "Consulta pediátrica",
    "Atestado de viagem",
    "Aplicação de medicamento",
    "Consulta de endocrinologia",
    "Coleta de exames",
  ]);

  function validateReview(review) {
    if (
      !review ||
      typeof review !== "object" ||
      typeof review.id !== "string" ||
      !Number.isInteger(review.rating) ||
      review.rating < 1 ||
      review.rating > 5 ||
      typeof review.tutor !== "string" ||
      !review.tutor.trim() ||
      typeof review.patient !== "string" ||
      !review.patient.trim() ||
      !SERVICE_TYPES.includes(review.serviceType) ||
      typeof review.comment !== "string" ||
      review.comment.length > 150 ||
      typeof review.photo !== "string" ||
      (review.photo &&
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(review.photo)) ||
      typeof review.createdAt !== "string" ||
      Number.isNaN(Date.parse(review.createdAt))
    ) {
      throw new TypeError("Há uma avaliação inválida no armazenamento local.");
    }

    return {
      id: review.id,
      rating: review.rating,
      tutor: review.tutor,
      patient: review.patient,
      serviceType: review.serviceType,
      comment: review.comment,
      photo: review.photo,
      createdAt: review.createdAt,
    };
  }

  function loadReviews() {
    // Troque somente esta função pela leitura do banco quando houver backend.
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new TypeError("O armazenamento de avaliações está em formato inválido.");
    }

    return parsed.map(validateReview).sort((a, b) => {
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }

  function saveReviews(reviews) {
    const validReviews = reviews.map(validateReview);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(validReviews));
  }

  window.VetNaRotaReviewStore = Object.freeze({
    loadReviews,
    saveReviews,
    serviceTypes: SERVICE_TYPES,
    storageKey: STORAGE_KEY,
  });
})();
