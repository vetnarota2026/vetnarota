"use strict";

(() => {
  // Cole aqui a URL do Web App publicado no Apps Script.
  const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz_DfZJCUfnyXY06Iwu4BIvs51iVTlKPYkpBadPBoPru4eqFAu-bwisNp8QHnuCqWSI/exec";

  function getEndpointUrl() {
    if (!APPS_SCRIPT_URL.startsWith("https://script.google.com/macros/s/")) {
      throw new Error("A URL do Apps Script ainda não foi configurada.");
    }
    return APPS_SCRIPT_URL;
  }

  async function parseResponse(response) {
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error("O Apps Script retornou uma resposta inválida.");
    }
    if (!response.ok || (result && result.ok === false)) {
      throw new Error(
        result && result.error
          ? result.error
          : "Não foi possível concluir a solicitação.",
      );
    }
    return result;
  }

  async function post(data) {
    const response = await fetch(getEndpointUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(data),
    });
    return parseResponse(response);
  }

  async function listApprovedReviews() {
    const url = new URL(getEndpointUrl());
    url.searchParams.set("action", "lista");
    url.searchParams.set("_", String(Date.now()));
    const response = await fetch(url.toString(), { cache: "no-store" });
    const reviews = await parseResponse(response);
    if (!Array.isArray(reviews)) {
      throw new Error("A lista de avaliações recebida não é válida.");
    }
    return reviews;
  }

  window.VetNaRotaReviewsApi = Object.freeze({
    submitReview: (review) => post({ ...review, action: "submit" }),
    verifyAdminPin: (pin) => post({ action: "verificarPin", pin }),
    deleteReview: (id, pin) => post({ action: "excluir", id, pin }),
    undoDelete: (id, pin) => post({ action: "desfazerExclusao", id, pin }),
    listApprovedReviews,
  });
})();
