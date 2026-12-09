"use strict";

(() => {
  const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
  const LIMITE_FOTO_CARACTERES = 800000; // ~600 KB de arquivo
  const ETAPAS_COMPRESSAO = [
    { maxLado: 1600, qualidade: 0.8 },
    { maxLado: 1400, qualidade: 0.75 },
    { maxLado: 1200, qualidade: 0.7 },
    { maxLado: 1000, qualidade: 0.65 },
    { maxLado: 800, qualidade: 0.6 },
  ];
  // Edite aqui o limite de caracteres do comentário.
  const COMMENT_MAX_LENGTH = 150;
  const SERVICE_TYPES = [
    "Consulta geral",
    "Consulta pediátrica",
    "Consulta geriátrica",
    "Consulta de endocrinologia",
    "Vacinação",
    "Coleta de exames",
    "Microchip e atestado de viagem",
    "Curativo e aplicação de medicamento",
  ];

  const api = window.VetNaRotaReviewsApi;
  const form = document.getElementById("review-form");
  const tutorInput = document.getElementById("review-tutor");
  const emailInput = document.getElementById("review-email");
  const patientInput = document.getElementById("review-patient");
  const serviceSelect = document.getElementById("review-service");
  const serviceWrap = document.querySelector(".vr-select-wrap");
  const commentInput = document.getElementById("review-comment");
  const photoInput = document.getElementById("review-photo");
  const photoPreview = document.getElementById("photo-preview");
  const photoPreviewImage = document.getElementById("photo-preview-image");
  const submitButton = document.getElementById("review-submit");
  const formError = document.getElementById("form-error");
  const successMessage = document.getElementById("review-success");
  const honeypotInput = document.getElementById("review-website");
  const ratingInputs = [
    ...form.querySelectorAll('input[name="rating"]'),
  ];

  let currentPhoto = "";
  let photoTask = null;
  let isSubmitting = false;

  function getSelectedRating() {
    const selected = form.querySelector('input[name="rating"]:checked');
    return selected ? Number(selected.value) : 0;
  }

  function updateStars(hoverValue = 0) {
    const value = hoverValue || getSelectedRating();
    ratingInputs.forEach((input) => {
      input.closest(".vr-star-option").classList.toggle(
        "is-active",
        Number(input.value) <= value,
      );
    });
  }

  function setFieldError(field, errorElement, message) {
    errorElement.textContent = message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  function validateName(field, errorElement, label) {
    const valid = field.value.trim().length > 0;
    setFieldError(field, errorElement, valid ? "" : `Informe ${label}.`);
    return valid;
  }

  function validateService() {
    const valid = SERVICE_TYPES.includes(serviceSelect.value);
    setFieldError(
      serviceSelect,
      document.getElementById("service-error"),
      valid ? "" : "Selecione o tipo de atendimento.",
    );
    return valid;
  }

  function validateEmail() {
    const value = emailInput.value.trim();
    const valid = !value || (value.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));
    setFieldError(emailInput, document.getElementById("email-error"), valid ? "" : "Informe um e-mail válido.");
    return valid;
  }

  function validateConsent() {
    const field = document.getElementById("review-consent");
    const valid = field.checked;
    setFieldError(
      field,
      document.getElementById("consent-error"),
      valid ? "" : "Confirme a autorização para publicar.",
    );
    return valid;
  }

  function validatePhotoConsent() {
    const field = document.getElementById("review-photo-consent");
    const valid = !photoInput.files.length || field.checked;
    setFieldError(
      field,
      document.getElementById("photo-consent-error"),
      valid ? "" : "Marque a autorização da foto ou remova a foto.",
    );
    return valid;
  }

  function validateForm() {
    let firstInvalid = null;
    const ratingValid = getSelectedRating() > 0;
    const ratingField = form.querySelector(".vr-rating-field");
    const ratingError = document.getElementById("rating-error");
    ratingField.setAttribute("aria-invalid", String(!ratingValid));
    ratingError.textContent = ratingValid
      ? ""
      : "Selecione uma nota de 1 a 5.";
    if (!ratingValid) firstInvalid = ratingInputs[0];

    const checks = [
      [
        tutorInput,
        document.getElementById("tutor-error"),
        () => validateName(tutorInput, document.getElementById("tutor-error"), "o nome do tutor"),
      ],
      [
        emailInput,
        document.getElementById("email-error"),
        validateEmail,
      ],
      [
        patientInput,
        document.getElementById("patient-error"),
        () => validateName(patientInput, document.getElementById("patient-error"), "o nome do paciente"),
      ],
      [
        serviceSelect,
        document.getElementById("service-error"),
        validateService,
      ],
      [
        document.getElementById("review-consent"),
        document.getElementById("consent-error"),
        validateConsent,
      ],
      [
        document.getElementById("review-photo-consent"),
        document.getElementById("photo-consent-error"),
        validatePhotoConsent,
      ],
    ];

    checks.forEach(([field, , validate]) => {
      field.dataset.touched = "true";
      if (!validate() && !firstInvalid) firstInvalid = field;
    });

    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    return true;
  }

  function updateCommentCount() {
    document.getElementById("comment-count").textContent =
      `${commentInput.value.length}/${COMMENT_MAX_LENGTH}`;
  }

  function clearPhotoError() {
    setFieldError(
      photoInput,
      document.getElementById("photo-error"),
      "",
    );
  }

  function clearPhoto() {
    currentPhoto = "";
    photoTask = null;
    photoInput.value = "";
    photoPreviewImage.removeAttribute("src");
    photoPreview.hidden = true;
    clearPhotoError();
    validatePhotoConsent();
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Não foi possível abrir essa imagem."));
      };
      image.src = objectUrl;
    });
  }

  async function compressPhoto(file) {
    const image = await loadImage(file);
    let resultado = "";
    for (let i = 0; i < ETAPAS_COMPRESSAO.length; i += 1) {
      const etapa = ETAPAS_COMPRESSAO[i];
      const escala = Math.min(
        1,
        etapa.maxLado / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const largura = Math.max(1, Math.round(image.naturalWidth * escala));
      const altura = Math.max(1, Math.round(image.naturalHeight * escala));
      const canvas = document.createElement("canvas");
      canvas.width = largura;
      canvas.height = altura;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Não foi possível processar a imagem.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, largura, altura);
      ctx.drawImage(image, 0, 0, largura, altura);
      resultado = canvas.toDataURL("image/jpeg", etapa.qualidade);
      if (resultado.length <= LIMITE_FOTO_CARACTERES) break;
    }
    if (!resultado) {
      throw new Error("Não foi possível processar a imagem.");
    }
    if (resultado.length > LIMITE_FOTO_CARACTERES) {
      throw new Error("A foto continua grande demais após a otimização.");
    }
    return resultado;
  }

  serviceSelect.replaceChildren(
    ...SERVICE_TYPES.map((serviceType) => {
      const option = document.createElement("option");
      option.value = serviceType;
      option.textContent = serviceType;
      return option;
    }),
  );
  serviceSelect.selectedIndex = -1;
  serviceWrap.classList.add("is-placeholder");
  commentInput.maxLength = COMMENT_MAX_LENGTH;
  updateCommentCount();

  serviceSelect.addEventListener("change", () => {
    serviceWrap.classList.toggle("is-placeholder", !serviceSelect.value);
    if (serviceSelect.dataset.touched === "true") validateService();
  });

  ratingInputs.forEach((input) => {
    input.addEventListener("change", () => {
      document.getElementById("rating-error").textContent = "";
      form.querySelector(".vr-rating-field").setAttribute(
        "aria-invalid",
        "false",
      );
      updateStars();
    });
    input.closest(".vr-star-option").addEventListener("mouseenter", () => {
      updateStars(Number(input.value));
    });
    input.closest(".vr-star-option").addEventListener("mouseleave", () => {
      updateStars();
    });
  });

  [
    [tutorInput, () =>
      validateName(tutorInput, document.getElementById("tutor-error"), "o nome do tutor")],
    [emailInput, validateEmail],
    [patientInput, () =>
      validateName(patientInput, document.getElementById("patient-error"), "o nome do paciente")],
    [serviceSelect, validateService],
    [document.getElementById("review-consent"), validateConsent],
    [document.getElementById("review-photo-consent"), validatePhotoConsent],
  ].forEach(([field, validate]) => {
    field.addEventListener("blur", () => {
      field.dataset.touched = "true";
      validate();
    });
    field.addEventListener("input", () => {
      if (field.dataset.touched === "true") validate();
    });
    field.addEventListener("change", () => {
      if (field.dataset.touched === "true") validate();
    });
  });

  commentInput.addEventListener("input", updateCommentCount);

  photoInput.addEventListener("change", async () => {
    clearPhotoError();
    if (document.getElementById("review-photo-consent").dataset.touched === "true") {
      validatePhotoConsent();
    }
    currentPhoto = "";
    photoPreview.hidden = true;
    photoPreviewImage.removeAttribute("src");
    const file = photoInput.files[0];
    if (!file) {
      photoTask = null;
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      clearPhoto();
      setFieldError(
        photoInput,
        document.getElementById("photo-error"),
        "Envie uma imagem JPG, PNG ou WEBP.",
      );
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      clearPhoto();
      setFieldError(
        photoInput,
        document.getElementById("photo-error"),
        "A foto original deve ter no máximo 8 MB.",
      );
      return;
    }

    const task = compressPhoto(file);
    photoTask = task;
    try {
      const compressedPhoto = await task;
      if (photoTask !== task) return;
      currentPhoto = compressedPhoto;
      photoPreviewImage.src = compressedPhoto;
      photoPreview.hidden = false;
      photoTask = null;
    } catch (error) {
      if (photoTask !== task) return;
      console.error("Falha ao preparar foto da avaliação:", error);
      clearPhoto();
      setFieldError(
        photoInput,
        document.getElementById("photo-error"),
        "Não foi possível processar esta imagem. Escolha outra foto ou envie a avaliação sem foto.",
      );
    }
  });

  document
    .getElementById("remove-photo")
    .addEventListener("click", clearPhoto);

    // ===== Plano B do Turnstile (item G1 do relatório) =====
  const EMAIL_CONTATO = "vetnarota2026@gmail.com";

  function turnstilePronto() {
    return Boolean(form.querySelector('[name="cf-turnstile-response"]'));
  }

  const avisoTurnstile = document.createElement("p");
  avisoTurnstile.setAttribute("role", "alert");
  avisoTurnstile.hidden = true;
  avisoTurnstile.style.cssText =
    "margin:12px 0;padding:12px 14px;border-radius:10px;background:#FDF3E7;color:#7A4A16;font-size:0.95rem;line-height:1.5;";
  avisoTurnstile.textContent =
    "A verificação de segurança não carregou. Isso costuma acontecer com " +
    "bloqueadores de anúncios, redes corporativas ou conexão instável. " +
    "Recarregue a página ou envie sua avaliação para " + EMAIL_CONTATO + ".";
  (submitButton.parentNode || form).insertBefore(avisoTurnstile, submitButton);

  let verificacoesTurnstile = 0;
  const relogioTurnstile = setInterval(() => {
    verificacoesTurnstile += 1;
    if (turnstilePronto()) {
      clearInterval(relogioTurnstile);
      avisoTurnstile.hidden = true;
      return;
    }
    if (verificacoesTurnstile >= 10) {
      clearInterval(relogioTurnstile);
      avisoTurnstile.hidden = false;
    }
  }, 1500);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formError.hidden = true;
    formError.textContent = "";
    if (isSubmitting || !validateForm()) return;

    const turnstileInput = form.querySelector('[name="cf-turnstile-response"]');
    const turnstileToken = turnstileInput ? turnstileInput.value : "";

    if (!turnstileToken) {
      formError.textContent = turnstilePronto()
        ? "Confirme a verificação de segurança antes de enviar."
        : "A verificação de segurança não carregou. Recarregue a página ou envie sua avaliação para " + EMAIL_CONTATO + ".";
      formError.hidden = false;
      return;
    }

    isSubmitting = true;
    submitButton.disabled = true;
    submitButton.classList.add("is-loading");
    submitButton.setAttribute("aria-busy", "true");
    try {
      const selectedPhoto = photoInput.files[0];
      let photo = currentPhoto;
      if (selectedPhoto && !photo) {
        try {
          photo = await (photoTask || compressPhoto(selectedPhoto));
        } catch (photoError) {
          console.error("Falha ao preparar foto da avaliação:", photoError);
          clearPhoto();
          setFieldError(
            photoInput,
            document.getElementById("photo-error"),
            "Não foi possível processar esta imagem. Escolha outra foto ou envie a avaliação sem foto.",
          );
          return;
        }
      }
      if (selectedPhoto !== photoInput.files[0]) {
        setFieldError(
          photoInput,
          document.getElementById("photo-error"),
          "A foto foi alterada durante o envio. Tente novamente.",
        );
        return;
      }
      if (!validatePhotoConsent()) return;
      const result = await api.submitReview({
        rating: getSelectedRating(),
        tutor: tutorInput.value.trim(),
        email: emailInput.value.trim(),
        patient: patientInput.value.trim(),
        serviceType: serviceSelect.value,
        comment: commentInput.value.trim(),
        photo: photo || "",
        consent: document.getElementById("review-consent").checked,
        consentVersion: "v1-2026-12",
        photoConsent: document.getElementById("review-photo-consent").checked,
        turnstileToken: turnstileToken,
        honeypot: honeypotInput.value,
      });
      if (!result || result.ok !== true) {
        throw new Error("Não foi possível registrar sua avaliação.");
      }
      form.hidden = true;
      successMessage.hidden = false;
      successMessage.classList.add("is-visible");
      successMessage.textContent =
        "Avaliação enviada! Ela será analisada pela nossa equipe e, se aprovada e autorizada, publicada no site.";
      successMessage.focus();
    } catch (error) {
      if (window.turnstile) window.turnstile.reset();
      console.error("Falha ao publicar avaliação:", error);
      formError.textContent =
        error.message || "Não foi possível enviar. Tente novamente.";
      formError.hidden = false;
    } finally {
      isSubmitting = false;
      submitButton.disabled = false;
      submitButton.classList.remove("is-loading");
      submitButton.removeAttribute("aria-busy");
    }
  });
})();
