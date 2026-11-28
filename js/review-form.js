"use strict";

(() => {
  const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
  const MAX_PHOTO_EDGE = 800;
  const PHOTO_QUALITY = 0.7;
  // Edite aqui o limite de caracteres do comentário.
  const COMMENT_MAX_LENGTH = 150;
  const SUBMISSION_SESSION_KEY = "vr-review-submitted:v2";

  const store = window.VetNaRotaReviewStore;
  const form = document.getElementById("review-form");
  const tutorInput = document.getElementById("review-tutor");
  const patientInput = document.getElementById("review-patient");
  const serviceSelect = document.getElementById("review-service");
  const serviceWrap = document.querySelector(".vr-select-wrap");
  const commentInput = document.getElementById("review-comment");
  const photoInput = document.getElementById("review-photo");
  const photoPreview = document.getElementById("photo-preview");
  const photoPreviewImage = document.getElementById("photo-preview-image");
  const submitButton = document.getElementById("review-submit");
  const formError = document.getElementById("form-error");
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
    const valid = store.serviceTypes.includes(serviceSelect.value);
    setFieldError(
      serviceSelect,
      document.getElementById("service-error"),
      valid ? "" : "Selecione o tipo de atendimento.",
    );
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
    const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, MAX_PHOTO_EDGE / longestEdge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error("Não foi possível comprimir a imagem."));
        },
        "image/jpeg",
        PHOTO_QUALITY,
      );
    });

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(new Error("Não foi possível ler a imagem comprimida."));
      reader.readAsDataURL(blob);
    });
  }

  function isQuotaError(error) {
    return (
      error &&
      (error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED")
    );
  }

  function makeReviewId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `vr-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
  }

  serviceSelect.replaceChildren(
    ...store.serviceTypes.map((serviceType) => {
      const option = document.createElement("option");
      option.value = serviceType;
      option.textContent = serviceType;
      return option;
    }),
  );
  serviceSelect.selectedIndex = -1;
  serviceWrap.classList.add("is-placeholder");
  serviceSelect.setAttribute("aria-description", "Selecione uma opção para confirmar.");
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
    [patientInput, () =>
      validateName(patientInput, document.getElementById("patient-error"), "o nome do paciente")],
    [serviceSelect, validateService],
    [document.getElementById("review-consent"), validateConsent],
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
    currentPhoto = "";
    photoPreview.hidden = true;
    photoPreviewImage.removeAttribute("src");
    const file = photoInput.files[0];
    if (!file) {
      photoTask = null;
      return;
    }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      clearPhoto();
      setFieldError(
        photoInput,
        document.getElementById("photo-error"),
        "Envie uma imagem JPG ou PNG.",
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
        "Não foi possível preparar essa foto. Tente outro arquivo.",
      );
    }
  });

  document
    .getElementById("remove-photo")
    .addEventListener("click", clearPhoto);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formError.hidden = true;
    formError.textContent = "";
    if (isSubmitting || !validateForm()) return;

    isSubmitting = true;
    submitButton.disabled = true;
    submitButton.classList.add("is-loading");
    submitButton.setAttribute("aria-busy", "true");

    try {
      let photo = currentPhoto;
      if (photoInput.files[0] && !photo) {
        photo = await (photoTask || compressPhoto(photoInput.files[0]));
      }

      const review = {
        id: makeReviewId(),
        rating: getSelectedRating(),
        tutor: tutorInput.value.trim(),
        patient: patientInput.value.trim(),
        serviceType: serviceSelect.value,
        comment: commentInput.value.trim(),
        photo: photo || "",
        createdAt: new Date().toISOString(),
      };
      const existingReviews = store.loadReviews();
      let photoOmitted = false;

      try {
        store.saveReviews([review, ...existingReviews]);
      } catch (error) {
        if (!review.photo || !isQuotaError(error)) throw error;

        review.photo = "";
        photoOmitted = true;
        try {
          store.saveReviews([review, ...existingReviews]);
        } catch (retryError) {
          console.error("Falha ao salvar avaliação sem foto:", retryError);
          throw new Error(
            "Não foi possível salvar. O armazenamento está cheio; tente novamente mais tarde.",
          );
        }
      }

      try {
        window.sessionStorage.setItem(
          SUBMISSION_SESSION_KEY,
          JSON.stringify({ id: review.id, photoOmitted }),
        );
      } catch (error) {
        console.error("Não foi possível preparar a confirmação da avaliação:", error);
      }
      window.location.href = "index.html#avaliacoes";
    } catch (error) {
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
