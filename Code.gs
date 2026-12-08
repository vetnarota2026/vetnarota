"use strict";

const REVIEW_SHEET_NAME_ = "Avaliações";
const CONFIG_SHEET_NAME_ = "Config";
const TIME_ZONE_ = "America/Sao_Paulo";
const MAX_PHOTO_BYTES_ = 8 * 1024 * 1024;
const RATE_LIMIT_PER_HOUR_ = 40;
const ALERT_THRESHOLD_ = 10;
const APPROVAL_LINK_TTL_MS_ = 7 * 24 * 60 * 60 * 1000;
const SPREADSHEET_ID_PROPERTY_ = "VR_SPREADSHEET_ID";
const REVIEW_HEADERS_ = [
  "ID",
  "Data e hora do envio",
  "Status",
  "Nota",
  "Nome do tutor",
  "Nome do paciente",
  "Tipo de atendimento",
  "Comentário",
  "Foto (URL)",
  "Aprovado em",
  "Recusado em",
  "Observação interna",
  "Consentimento de publicação",
  "Consentimento de foto",
  "E-mail do tutor",
];
const CONFIG_KEYS_ = [
  "ADMIN_EMAILS",
  "SITE_URL",
  "NOME_CLINICA",
  "ID_DA_PASTA_FOTOS",
  "TURNSTILE_SECRET",
];
const SERVICE_TYPES_ = [
  "Consulta geral",
  "Consulta pediátrica",
  "Consulta geriátrica",
  "Consulta de endocrinologia",
  "Vacinação",
  "Coleta de exames",
  "Microchip e atestado de viagem",
  "Curativo e aplicação de medicamento",
];

function setupReviewsSpreadsheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("Vincule este projeto do Apps Script à planilha primeiro.");
  }
  PropertiesService.getScriptProperties().setProperty(
    SPREADSHEET_ID_PROPERTY_,
    spreadsheet.getId(),
  );
  spreadsheet.rename("Avaliações Vet na Rota");

  const reviewsSheet = getOrCreateSheet_(spreadsheet, REVIEW_SHEET_NAME_);
  if (reviewsSheet.getLastRow()) migrateAddConsentColumns();
  ensureHeaders_(reviewsSheet, REVIEW_HEADERS_);
  reviewsSheet.setFrozenRows(1);
  reviewsSheet
    .getRange(1, 1, 1, REVIEW_HEADERS_.length)
    .setBackground("#264E36")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  ["B:B", "J:K"].forEach((range) => {
    reviewsSheet.getRange(range).setNumberFormat("@");
  });
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(["Pendente", "Aprovado", "Recusado", "Excluído"], true)
    .setAllowInvalid(false)
    .build();
  reviewsSheet
    .getRange(2, 3, Math.max(reviewsSheet.getMaxRows() - 1, 1), 1)
    .setDataValidation(statusRule);

  const configSheet = getOrCreateSheet_(spreadsheet, CONFIG_SHEET_NAME_);
  ensureHeaders_(configSheet, ["Chave", "Valor"]);
  const existingKeys = configSheet.getLastRow() > 1
    ? configSheet.getRange(2, 1, configSheet.getLastRow() - 1, 1)
      .getValues()
      .flat()
      .map(String)
    : [];

  CONFIG_KEYS_.forEach((key) => {
    if (!existingKeys.includes(key)) {
      configSheet.appendRow([key, key === "NOME_CLINICA" ? "Vet na Rota" : ""]);
    }
  });
  configSheet.setFrozenRows(1);
  configSheet
    .getRange(1, 1, 1, 2)
    .setBackground("#264E36")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold");
  configSheet.getRange("B:B").setNumberFormat("@");

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("VR_SEGREDO")) {
    props.setProperty("VR_SEGREDO", Utilities.getUuid() + Utilities.getUuid());
  }
  for (let row = configSheet.getLastRow(); row >= 2; row -= 1) {
    if (String(configSheet.getRange(row, 1).getValue()).trim() === "SEGREDO") {
      configSheet.deleteRow(row);
    }
  }
  if (!getConfigValue_("ID_DA_PASTA_FOTOS")) {
    const folders = DriveApp.getFoldersByName("Avaliações - Fotos");
    const folder = folders.hasNext()
      ? folders.next()
      : DriveApp.createFolder("Avaliações - Fotos");
    setConfigValue_("ID_DA_PASTA_FOTOS", folder.getId());
  }

  installDailyPendingTrigger();
  installStatusSyncTrigger();
  return "Abas, cabeçalhos, pasta de fotos e alerta diário configurados.";
}

function migrateAddConsentColumns() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getReviewsSheet_();
    const lastColumn = sheet.getLastColumn();
    if (lastColumn > REVIEW_HEADERS_.length) {
      throw new Error("A aba Avaliações contém colunas além das esperadas; revise antes da migração.");
    }
    if (sheet.getMaxColumns() < REVIEW_HEADERS_.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), REVIEW_HEADERS_.length - sheet.getMaxColumns());
    }
    const headers = sheet.getRange(1, 1, 1, REVIEW_HEADERS_.length).getValues()[0];
    headers.forEach((header, index) => {
      if (String(header) === REVIEW_HEADERS_[index]) return;
      if (index < 12 || String(header)) {
        throw new Error(`Cabeçalho inesperado na coluna ${index + 1}; revise antes da migração.`);
      }
      if (sheet.getLastRow() > 1 && sheet.getRange(2, index + 1, sheet.getLastRow() - 1, 1)
        .getValues().some((row) => row[0] !== "")) {
        throw new Error(`A coluna ${index + 1} contém dados sem cabeçalho; revise antes da migração.`);
      }
    });
    headers.forEach((header, index) => {
      if (!String(header)) sheet.getRange(1, index + 1).setValue(REVIEW_HEADERS_[index]);
    });
    return "Cabeçalhos atualizados.";
  } finally {
    lock.releaseLock();
  }
}

function installDailyPendingTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === "alertOlderPendingReviews")
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));

  ScriptApp.newTrigger("alertOlderPendingReviews")
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .inTimezone(TIME_ZONE_)
    .create();
}

function doPost(e) {
  try {
    const request = parseRequest_(e);
    const action = String(request.action || "submit");

    if (action === "submit") return submitReview_(request);
    return jsonOutput_({ ok: false, error: "Ação não reconhecida." });
  } catch (error) {
    console.error("Erro no endpoint de avaliações:", error);
    return jsonOutput_({
      ok: false,
      error: error.message || "Não foi possível concluir a solicitação.",
    });
  }
}

function doGet(e) {
  const action = String((e && e.parameter && e.parameter.action) || "");

  try {
    if (action === "lista") {
      return jsonOutput_(getApprovedReviews_());
    }

    if (action === "aprovar" || action === "recusar") {
      const id = String(e.parameter.id || "");
      const expiresAt = Number(e.parameter.exp || 0);
      const signature = String(e.parameter.sig || "");
      const token = String(e.parameter.token || ""); // Token descartável

      if (!verifyApprovalSignature_(id, action, expiresAt, signature, token)) {
        return htmlOutput_(
          "Link inválido ou expirado",
          "Este link não é válido, já expirou ou já foi utilizado. Nenhuma alteração foi feita.",
        );
      }

      if (String(e.parameter.confirm || "") !== "1") {
        const confirmUrl = `${ScriptApp.getService().getUrl()}?action=${encodeURIComponent(action)}&id=${encodeURIComponent(id)}&exp=${expiresAt}&sig=${encodeURIComponent(signature)}&token=${encodeURIComponent(token)}&confirm=1`;
        return htmlOutput_(
          action === "aprovar" ? "Aprovar esta avaliação?" : "Recusar esta avaliação?",
          `<p>Nenhuma alteração foi feita ainda.</p>
           <p><a href="${escapeHtml_(confirmUrl)}" style="display:inline-block;padding:16px 24px;border-radius:999px;background:#264E36;color:#fff;text-decoration:none;font-weight:bold">${
             action === "aprovar" ? "Sim, publicar no site" : "Sim, recusar"
           }</a></p>`,
        );
      }

      const nextStatus = action === "aprovar" ? "Aprovado" : "Recusado";
      const result = changeReviewStatus_(id, nextStatus);
      
      // Remover token após uso (one-time-use)
      PropertiesService.getScriptProperties()
        .deleteProperty(`VR_APPROVAL_TOKEN_${action}_${id}`);
      
      const siteUrl = getConfigValue_("SITE_URL");
      const link = nextStatus === "Aprovado" && siteUrl
        ? `<p><a class="button" href="${escapeHtml_(siteUrl)}#avaliacoes">Ver avaliações no site</a></p>`
        : "";
      return htmlOutput_(result.title, `${escapeHtml_(result.message)}${link}`);
    }

    return htmlOutput_("Vet na Rota", "Endpoint de avaliações ativo.");
  } catch (error) {
    console.error("Erro ao processar link de avaliação:", error);
    return htmlOutput_(
      "Não foi possível concluir",
      "Ocorreu um erro ao atualizar a avaliação. Tente novamente ou confira a planilha.",
    );
  }
}

function submitReview_(request) {
  if (String(request.honeypot || "").trim()) {
    return jsonOutput_({ ok: true, accepted: true });
  }

  if (!verifyTurnstile_(request.turnstileToken)) {
    throw new Error("Não foi possível confirmar a verificação de segurança. Tente novamente.");
  }
  const review = validateSubmission_(request);
  checkSubmitRate_();
  const id = `${Date.now()}-${Utilities.getUuid().slice(0, 8)}`;
  const submittedAt = formatTimestamp_(new Date());
  let photoUrl = "";
  let internalNote = review.photoDiscarded
    ? "Foto descartada: autorização de imagem não marcada."
    : "";

  if (review.photo) {
    try {
      photoUrl = saveReviewPhoto_(review.photo, id, review.patient);
    } catch (error) {
      internalNote = `Foto não salva: ${String(error.message || error).slice(0, 400)}`;
      console.error("Falha ao salvar foto da avaliação:", error);
    }
  }

  const sheet = getReviewsSheet_();
  const row = [
    id,
    submittedAt,
    "Pendente",
    review.rating,
    safeCellText_(review.tutor),
    safeCellText_(review.patient),
    review.serviceType,
    safeCellText_(review.comment),
    photoUrl,
    "",
    "",
    internalNote,
    `${review.consentVersion} ${submittedAt}`,
    review.photoConsent,
    safeCellText_(review.email),
  ];

  let rowNumber;
  const appendLock = LockService.getScriptLock();
  appendLock.waitLock(10000);
  try {
    sheet.appendRow(row);
    rowNumber = sheet.getLastRow();
  } catch (error) {
    if (photoUrl) trashPhotoFromUrl_(photoUrl);
    throw new Error("Não foi possível gravar a avaliação na planilha.");
  } finally {
    appendLock.releaseLock();
  }

  let notificationSent = true;
  try {
    sendPendingReviewEmail_(review, id, submittedAt, photoUrl);
  } catch (error) {
    notificationSent = false;
    try {
      appendInternalNote_(
        rowNumber,
        `Aviso por e-mail não enviado: ${String(error.message || error).slice(0, 350)}`,
      );
    } catch (noteError) {
      console.error("Falha ao registrar erro do e-mail na planilha:", noteError);
    }
    console.error("Falha ao enviar aviso de nova avaliação:", error);
  }

  return jsonOutput_({ ok: true, id: id, notificationSent: notificationSent });
}

function verifyTurnstile_(token) {
  let secret = PropertiesService.getScriptProperties().getProperty("VR_TURNSTILE_SECRET");
  
  // Fallback para Config Sheet com log de aviso (não deruba ambiente)
  if (!secret) {
    console.warn("VR_TURNSTILE_SECRET não encontrado em ScriptProperties; lendo de Config Sheet (DEPRECATED)");
    secret = getConfigValue_("TURNSTILE_SECRET");
  }
  
  if (!secret) {
    console.error("TURNSTILE_SECRET não está configurado em ScriptProperties nem na aba Config.");
    throw new Error("A verificação de segurança não está configurada. Tente novamente mais tarde.");
  }
  if (typeof token !== "string" || !token || token.length > 2048) return false;

  let response;
  try {
    response = UrlFetchApp.fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "post",
      payload: { secret: secret, response: token },
      muteHttpExceptions: true,
    });
  } catch (error) {
    console.error("Falha ao consultar a verificação de segurança:", error);
    throw new Error("Não foi possível consultar a verificação de segurança. Tente novamente.");
  }
  if (response.getResponseCode() !== 200) {
    console.error("Resposta HTTP inesperada na verificação de segurança:", response.getResponseCode());
    throw new Error("Não foi possível consultar a verificação de segurança. Tente novamente.");
  }
  let result;
  try {
    result = JSON.parse(response.getContentText());
  } catch (error) {
    console.error("Resposta inválida na verificação de segurança:", error);
    throw new Error("Não foi possível consultar a verificação de segurança. Tente novamente.");
  }
  if (!result || typeof result.success !== "boolean") {
    throw new Error("Resposta inválida da verificação de segurança.");
  }
  return result.success;
}

function checkSubmitRate_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let shouldAlert = false;
  try {
    const cache = CacheService.getScriptCache();
    
    // Verificação 1: Rajada curta (máx 3 avaliações em 2 minutos)
    const now = new Date();
    const burstWindow = Utilities.formatDate(now, TIME_ZONE_, "yyyyMMddHH");
    const burstBucket = Math.floor(Number(Utilities.formatDate(now, TIME_ZONE_, "mm")) / 2);
    const burstKey = `VR_BURST_${burstWindow}_${burstBucket}`;
    const burstCount = Number(cache.get(burstKey) || 0);
    if (burstCount >= 3) {
      throw new Error("Muitas avaliações em sequência. Aguarde 2 minutos antes de enviar nova.");
    }
    
    // Verificação 2: Limite por hora (máx 40 avaliações)
    const hourlyKey = "VR_SUBMIT_" + Utilities.formatDate(now, TIME_ZONE_, "yyyyMMddHH");
    const hourlyCount = Number(cache.get(hourlyKey) || 0);
    if (hourlyCount >= RATE_LIMIT_PER_HOUR_) {
      throw new Error("Limite de avaliações por hora atingido. Tente novamente mais tarde.");
    }
    
    // Ambas verificações passaram, incrementa ambos contadores
    cache.put(burstKey, String(burstCount + 1), 120); // 2 minutos
    cache.put(hourlyKey, String(hourlyCount + 1), 3600); // 1 hora
    
    shouldAlert = hourlyCount + 1 === ALERT_THRESHOLD_;
  } finally {
    lock.releaseLock();
  }
  if (shouldAlert) {
    try {
      const recipients = String(getConfigValue_("ADMIN_EMAILS") || "")
        .split(",").map((email) => email.trim()).filter(Boolean);
      if (!recipients.length) throw new Error("ADMIN_EMAILS não está preenchido.");
      const email = {
        to: recipients[0],
        subject: "[Vet na Rota] Alerta de avaliações",
        body: `${ALERT_THRESHOLD_} avaliações passaram pela verificação de segurança nesta hora.`,
      };
      if (recipients.length > 1) email.bcc = recipients.slice(1).join(",");
      MailApp.sendEmail(email);
    } catch (error) {
      console.error("Falha ao enviar alerta de avaliações:", error);
    }
  }
}

function validateSubmission_(request) {
  const rating = Number(request.rating);
  const tutor = typeof request.tutor === "string" ? request.tutor.trim() : "";
  const email = typeof request.email === "string" ? request.email.trim() : "";
  const patient = typeof request.patient === "string" ? request.patient.trim() : "";
  const serviceType = typeof request.serviceType === "string"
    ? request.serviceType
    : "";
  const comment = typeof request.comment === "string"
    ? request.comment.trim()
    : "";
  const photo = typeof request.photo === "string" ? request.photo : "";
  const consent = request.consent === true || String(request.consent) === "true";
  const consentVersion = String(request.consentVersion || "");
  const photoConsent = request.photoConsent === true || String(request.photoConsent) === "true";

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Selecione uma nota válida de 1 a 5.");
  }
  if (!tutor) throw new Error("Informe o nome do tutor.");
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("Informe um e-mail válido.");
  }
  if (!patient) throw new Error("Informe o nome do paciente.");
  if (!SERVICE_TYPES_.includes(serviceType)) {
    throw new Error("Selecione um tipo de atendimento válido.");
  }
  if (comment.length > 150) {
    throw new Error("O comentário deve ter no máximo 150 caracteres.");
  }
  if (!consent) throw new Error("Confirme a autorização para publicar.");
  if (consentVersion !== "v1-2026-12") {
    throw new Error("Atualize a página para confirmar a versão atual da autorização.");
  }

  return {
    rating: rating,
    tutor: tutor,
    email: email,
    patient: patient,
    serviceType: serviceType,
    comment: comment,
    consentVersion: consentVersion,
    photo: photoConsent ? photo : "",
    photoConsent: photoConsent,
    photoDiscarded: Boolean(photo && !photoConsent),
  };
}

function saveReviewPhoto_(dataUrl, reviewId, patientName) {
  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i,
  );
  if (!match) throw new Error("Formato de foto inválido; use JPG, PNG ou WEBP.");

  const mimeType = match[1].toLowerCase();
  const bytes = Utilities.base64Decode(match[2].replace(/\s/g, ""));
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES_) {
    throw new Error("A foto deve ter no máximo 8 MB.");
  }
  if (!matchesImageSignature_(bytes, mimeType)) {
    throw new Error("O conteúdo enviado não é uma imagem válida.");
  }

  const folderId = getConfigValue_("ID_DA_PASTA_FOTOS");
  if (!folderId) throw new Error("Configure ID_DA_PASTA_FOTOS na aba Config.");

  const extension = mimeType === "image/jpeg"
    ? "jpg"
    : mimeType.split("/")[1];
  const filename = `${reviewId}-${slugify_(patientName)}.${extension}`;
  const folder = DriveApp.getFolderById(folderId);
  const file = folder.createFile(Utilities.newBlob(bytes, mimeType, filename));

  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.getId())}&sz=w800`;
}

function setPhotoSharing_(url, liberar) {
  if (!url) return;
  const match = String(url).match(/[?&]id=([^&]+)/);
  if (!match) throw new Error("URL da foto inválida.");
  try {
    const file = DriveApp.getFileById(decodeURIComponent(match[1]));
    file.setSharing(
      liberar ? DriveApp.Access.ANYONE_WITH_LINK : DriveApp.Access.PRIVATE,
      DriveApp.Permission.VIEW,
    );
  } catch (error) {
    console.error("Falha ao ajustar compartilhamento da foto:", error);
    throw new Error("Não foi possível ajustar o compartilhamento da foto.");
  }
}

function sendPendingReviewEmail_(review, id, submittedAt, photoUrl) {
  // Edite os destinatários na coluna ADMIN_EMAILS da aba Config.
  const config = getConfig_();
  const recipients = String(config.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);
  if (!recipients.length) throw new Error("ADMIN_EMAILS não está preenchido.");
  recipients.forEach((email) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("ADMIN_EMAILS contém um endereço inválido.");
    }
  });

  const appUrl = ScriptApp.getService().getUrl();
  if (!appUrl) throw new Error("Publique o projeto como Web App primeiro.");

  const approveUrl = createDecisionUrl_(appUrl, "aprovar", id);
  const rejectUrl = createDecisionUrl_(appUrl, "recusar", id);
  const clinicName = String(config.NOME_CLINICA || "Vet na Rota");
  const photoReviewUrl = photoUrl
    ? photoUrl.replace("/thumbnail?", "/open?").replace(/&sz=w800$/, "")
    : "";
  const photoHtml = photoUrl
    ? `<p style="margin:22px 0"><a href="${escapeHtml_(photoReviewUrl)}">Abrir foto no Google Drive</a> (acesso restrito)</p>`
    : "";
  const commentHtml = review.comment
    ? `<blockquote style="margin:24px 0;padding:4px 0 4px 18px;border-left:3px solid #264E36;color:#264E36;font-family:Georgia,serif;font-size:18px;line-height:1.55">“${escapeHtml_(review.comment)}”</blockquote>`
    : "<p style=\"color:#52665a\">Nenhum comentário enviado.</p>";
  const stars = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
  const htmlBody = `
    <div style="margin:0;background:#E8EFE3;padding:28px 12px;color:#264E36;font-family:Arial,sans-serif">
      <div style="max-width:680px;margin:0 auto 18px;background:#fff;border-radius:12px;padding:18px 22px">
        <strong style="font-size:16px">${escapeHtml_(clinicName)}</strong>
        <span style="float:right;color:#5a6c61;font-size:13px">para administradores</span>
      </div>
      <div style="max-width:680px;margin:0 auto;background:#fff;border-radius:18px;padding:28px">
        <div style="background:#E8EFE3;border-radius:14px;padding:26px">
          <p style="margin:0 0 10px;color:#527060;font-size:13px;font-weight:bold;letter-spacing:1.4px">NOVA AVALIAÇÃO</p>
          <h1 style="margin:0;color:#174735;font-family:Georgia,serif;font-size:34px;line-height:1.2">Uma avaliação aguardando aprovação</h1>
          <p style="margin:12px 0 24px;color:#52665a;font-size:17px">Revise e escolha publicar ou recusar.</p>
          <table role="presentation" style="width:100%;border-collapse:collapse;background:rgba(255,255,255,.32);border-radius:12px;overflow:hidden">
            <tr><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4;color:#607267">Nota</td><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4;color:#E8AC75;font-size:21px">${stars}</td></tr>
            <tr><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4;color:#607267">Tutor</td><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4">${escapeHtml_(review.tutor)}</td></tr>
            <tr><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4;color:#607267">Paciente</td><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4">${escapeHtml_(review.patient)}</td></tr>
            <tr><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4;color:#607267">Atendimento</td><td style="padding:12px 14px;border-bottom:1px solid #d6e0d4">${escapeHtml_(review.serviceType)}</td></tr>
            <tr><td style="padding:12px 14px;color:#607267">Enviada em</td><td style="padding:12px 14px">${escapeHtml_(formatDateForDisplay_(submittedAt))}</td></tr>
          </table>
          ${photoHtml}
          ${commentHtml}
          <h2 style="margin:26px 0 14px;color:#174735;font-size:21px">Publicar esta avaliação no site?</h2>
          <div style="margin:0 0 24px">
            <a href="${escapeHtml_(approveUrl)}" style="display:inline-block;min-width:190px;margin:0 12px 10px 0;padding:16px 22px;border-radius:999px;background:#264E36;color:#fff;text-align:center;text-decoration:none;font-weight:bold">Aprovar</a>
            <a href="${escapeHtml_(rejectUrl)}" style="display:inline-block;min-width:190px;padding:16px 22px;border:1px solid #8E2F2F;border-radius:999px;background:#fff;color:#8E2F2F;text-align:center;text-decoration:none;font-weight:bold">Recusar</a>
          </div>
          <hr style="border:0;border-top:1px solid #d6e0d4;margin:28px 0 16px">
          <p style="margin:0;color:#607267;font-size:13px;line-height:1.6">A avaliação só aparece no site depois de aprovada.<br>Você recebeu este e-mail porque é administrador do site.</p>
        </div>
      </div>
    </div>`;
  const plainBody = [
    "Uma avaliação aguarda aprovação.",
    `Nota: ${review.rating}/5`,
    `Tutor: ${review.tutor}`,
    `Paciente: ${review.patient}`,
    `Atendimento: ${review.serviceType}`,
    `Data: ${formatDateForDisplay_(submittedAt)}`,
    `Comentário: ${review.comment || "Nenhum comentário enviado."}`,
    ...(photoReviewUrl ? [`Foto (acesso restrito): ${photoReviewUrl}`] : []),
    `Aprovar: ${approveUrl}`,
    `Recusar: ${rejectUrl}`,
    "A avaliação só aparece no site depois de aprovada.",
  ].join("\n");

  const email = {
    to: recipients[0],
    subject: "[Vet na Rota] Nova avaliação aguardando aprovação",
    body: plainBody,
    htmlBody: htmlBody,
    name: clinicName,
  };
  if (recipients.length > 1) email.bcc = recipients.slice(1).join(",");
  MailApp.sendEmail(email);
}

function createDecisionUrl_(baseUrl, action, id) {
  const expiresAt = Date.now() + APPROVAL_LINK_TTL_MS_;
  const signature = signApprovalAction_(id, action, expiresAt);
  
  // Gerar token descartável (one-time-use)
  const oneTimeToken = Utilities.getUuid();
  PropertiesService.getScriptProperties()
    .setProperty(`VR_APPROVAL_TOKEN_${action}_${id}`, oneTimeToken);
  
  return `${baseUrl}?action=${encodeURIComponent(action)}&id=${encodeURIComponent(id)}&exp=${expiresAt}&sig=${encodeURIComponent(signature)}&token=${encodeURIComponent(oneTimeToken)}`;
}

function signApprovalAction_(id, action, expiresAt) {
  const secret = PropertiesService.getScriptProperties().getProperty("VR_SEGREDO");
  if (!secret) throw new Error("VR_SEGREDO não está configurado nas propriedades do script.");

  const payload = `${action}:${id}:${expiresAt}`;
  const digest = Utilities.computeHmacSha256Signature(
    payload,
    secret,
    Utilities.Charset.UTF_8,
  );
  return Utilities.base64EncodeWebSafe(digest).replace(/=+$/, "");
}

function verifyApprovalSignature_(id, action, expiresAt, receivedSignature, oneTimeToken) {
  if (
    !id ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now() ||
    !receivedSignature
  ) {
    return false;
  }

  // Verificar token descartável (one-time-use)
  if (oneTimeToken) {
    const storedToken = PropertiesService.getScriptProperties()
      .getProperty(`VR_APPROVAL_TOKEN_${action}_${id}`);
    if (!storedToken || storedToken !== oneTimeToken) {
      return false; // Token não existe ou já foi usado
    }
  }

  try {
    const expected = signApprovalAction_(id, action, expiresAt);
    return constantTimeEquals_(expected, receivedSignature);
  } catch (error) {
    return false;
  }
}

// A exclusão definitiva também pode ser feita na planilha: mude Status para "Excluído".
function changeReviewStatus_(id, nextStatus, allowUndo) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getReviewsSheet_();
    const rowNumber = findReviewRow_(sheet, String(id || ""));
    if (!rowNumber) {
      throw new Error("A avaliação não foi encontrada.");
    }

    const currentStatus = String(sheet.getRange(rowNumber, 3).getValue());
    if (currentStatus === nextStatus) {
      setPhotoSharing_(String(sheet.getRange(rowNumber, 9).getValue() || ""), nextStatus === "Aprovado");
      return {
        ok: true,
        title: nextStatus === "Aprovado" ? "Avaliação já aprovada" : "Avaliação já recusada",
        message: nextStatus === "Aprovado"
          ? "Esta avaliação já foi aprovada e está publicada no site."
          : "Esta avaliação já foi recusada e não será publicada.",
      };
    }

    const allowed = (
      (nextStatus === "Aprovado" || nextStatus === "Recusado") &&
      currentStatus === "Pendente"
    ) || (
      nextStatus === "Excluído" &&
      currentStatus === "Aprovado"
    ) || (
      nextStatus === "Aprovado" &&
      currentStatus === "Excluído" &&
      allowUndo === true
    );
    if (!allowed) {
      return {
        ok: false,
        title: "Status não alterado",
        message: "Esta avaliação não está em um estado que permita essa ação.",
      };
    }

    const timestamp = formatTimestamp_(new Date());
    const fotoUrl = String(sheet.getRange(rowNumber, 9).getValue() || "");
    if (nextStatus !== "Aprovado") setPhotoSharing_(fotoUrl, false);
    sheet.getRange(rowNumber, 3).setValue(nextStatus);
    sheet.getRange(rowNumber, 10).setValue(nextStatus === "Aprovado" ? timestamp : "");
    sheet.getRange(rowNumber, 11).setValue(nextStatus === "Recusado" ? timestamp : "");
    if (nextStatus === "Aprovado") setPhotoSharing_(fotoUrl, true);

    const messages = {
      Aprovado: {
        title: "Avaliação aprovada e publicada no site",
        message: "Avaliação aprovada e publicada no site.",
      },
      Recusado: {
        title: "Avaliação recusada",
        message: "Avaliação recusada, não será publicada.",
      },
      Excluído: {
        title: "Avaliação excluída",
        message: "A avaliação deixou de aparecer no site.",
      },
    };
    return Object.assign({ ok: true }, messages[nextStatus]);
  } finally {
    lock.releaseLock();
  }
}

function shortTutorName_(value) {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

function getApprovedReviews_() {
  const sheet = getReviewsSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  return sheet
    .getRange(2, 1, lastRow - 1, REVIEW_HEADERS_.length)
    .getValues()
    .filter((row) => String(row[2]) === "Aprovado")
    .map((row) => ({
      id: String(row[0]),
      nota: Number(row[3]),
      nomeTutor: shortTutorName_(String(row[4])),
      nomePaciente: String(row[5]),
      tipoAtendimento: String(row[6]),
      comentario: String(row[7]),
      fotoUrl: String(row[8] || ""),
      data: String(row[1]),
    }))
    .sort((a, b) => Date.parse(b.data) - Date.parse(a.data));
}

function syncPhotoSharingWithStatus() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) {
    console.log("Outra sincronização em andamento. Saindo.");
    return;
  }
  try {
    const sheet = getReviewsSheet_();
    const lastRow = sheet.getLastRow();
    const rows = lastRow < 2 ? [] : sheet.getRange(2, 1, lastRow - 1, 9).getValues();
    let failed = false;
    rows.forEach((row) => {
      const url = String(row[8] || "");
      if (!url) return;
      try {
        const match = url.match(/[?&]id=([^&]+)/);
        if (!match) throw new Error("URL da foto inválida.");
        const file = DriveApp.getFileById(decodeURIComponent(match[1]));
        const shouldBePublic = String(row[2]) === "Aprovado";
        const desiredAccess = shouldBePublic
          ? DriveApp.Access.ANYONE_WITH_LINK
          : DriveApp.Access.PRIVATE;
        if (file.getSharingAccess() !== desiredAccess) {
          setPhotoSharing_(url, shouldBePublic);
        }
      } catch (error) {
        failed = true;
        console.error("Falha ao sincronizar foto:", error);
      }
    });
    privatizeOrphanReviewPhotos_(rows);
    if (failed) throw new Error("Não foi possível sincronizar todas as fotos. Confira os registros.");
  } finally {
    lock.releaseLock();
  }
}

function privatizeOrphanReviewPhotos_(rows) {
  const photoIds = new Set(rows.map((row) => {
    const url = String(row[8] || "");
    if (!url) return "";
    const match = url.match(/[?&]id=([^&]+)/);
    if (!match) throw new Error("URL de foto inválida; a verificação de fotos sem registro foi interrompida.");
    return decodeURIComponent(match[1]);
  }));
  const folderId = getConfigValue_("ID_DA_PASTA_FOTOS");
  if (!folderId) throw new Error("Configure ID_DA_PASTA_FOTOS na aba Config.");
  const files = DriveApp.getFolderById(folderId).getFiles();
  let failed = false;
  while (files.hasNext()) {
    const file = files.next();
    if (!/^\d{13}-[0-9a-f]{8}-.+\.(?:jpg|png|webp)$/i.test(file.getName()) ||
        photoIds.has(file.getId()) || file.isTrashed()) continue;
    try {
      if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) {
        file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW);
      }
    } catch (error) {
      failed = true;
      console.error("Falha ao restringir foto sem registro:", error);
    }
  }
  if (failed) throw new Error("Não foi possível restringir todas as fotos sem registro.");
}

function installStatusSyncTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === "syncPhotoSharingWithStatus")
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger("syncPhotoSharingWithStatus")
    .forSpreadsheet(getSpreadsheet_())
    .onChange()
    .create();
  ScriptApp.newTrigger("syncPhotoSharingWithStatus")
    .forSpreadsheet(getSpreadsheet_())
    .onEdit()
    .create();
}

function purgeExpiredPendingReviews() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getReviewsSheet_();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      privatizeOrphanReviewPhotos_([]);
      return;
    }
    const limit = Date.now() - 365 * 24 * 60 * 60 * 1000;
    const rows = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
    let failed = false;
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      const row = rows[index];
      if (String(row[2]) === "Aprovado") continue;
      if ((String(row[2]) === "Excluído" || String(row[2]) === "Recusado") && row[8]) {
        try {
          setPhotoSharing_(String(row[8]), false);
        } catch (error) {
          failed = true;
          console.error("Falha ao restringir foto de avaliação recusada ou excluída:", error);
          continue;
        }
      }
      const age = new Date(row[1]).getTime();
      if (Number.isNaN(age)) {
        console.error("Data inválida ao verificar avaliação para expurgo:", row[0]);
        failed = true;
        continue;
      }
      if (age > limit) continue;
      const currentRow = sheet.getRange(index + 2, 1, 1, 9).getValues()[0];
      if (String(currentRow[0]) !== String(row[0]) ||
          String(currentRow[2]) !== String(row[2]) ||
          String(currentRow[8] || "") !== String(row[8] || "")) {
        console.error("Avaliação alterada durante o expurgo:", row[0]);
        failed = true;
        continue;
      }
      const fotoUrl = String(row[8] || "");
      if (fotoUrl && !trashPhotoFromUrl_(fotoUrl)) {
        failed = true;
        continue;
      }
      sheet.deleteRow(index + 2);
    }
    privatizeOrphanReviewPhotos_(rows);
    if (failed) throw new Error("Não foi possível expurgar todas as avaliações. Confira os registros.");
  } finally {
    lock.releaseLock();
  }
}

function alertOlderPendingReviews() {
  try {
    const recipients = String(getConfigValue_("ADMIN_EMAILS") || "")
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
    if (!recipients.length) return;

    const sheet = getReviewsSheet_();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return;

    const now = new Date();
    const todayKey = Utilities.formatDate(now, TIME_ZONE_, "yyyy-MM-dd");
    const cutoff = now.getTime() - 3 * 24 * 60 * 60 * 1000;
    const properties = PropertiesService.getScriptProperties();
    const oldPending = sheet
      .getRange(2, 1, lastRow - 1, REVIEW_HEADERS_.length)
      .getValues()
      .filter((row) => {
        if (String(row[2]) !== "Pendente") return false;
        const submittedAt = new Date(row[1]).getTime();
        const alertKey = `VR_PENDING_ALERT_${String(row[0])}`;
        return submittedAt < cutoff && properties.getProperty(alertKey) !== todayKey;
      });

    if (!oldPending.length) return;

    const clinicName = getConfigValue_("NOME_CLINICA") || "Vet na Rota";
    const lines = oldPending.map((row) =>
      `${row[0]} — ${row[4]} / ${row[5]}, enviada em ${formatDateForDisplay_(row[1])}`,
    );
    const body = [
      `${oldPending.length} avaliação(ões) aguardam aprovação há mais de 3 dias:`,
      "",
      ...lines,
    ].join("\n");
    const email = {
      to: recipients[0],
      subject: `[${clinicName}] Avaliações aguardando aprovação há mais de 3 dias`,
      body: body,
    };
    if (recipients.length > 1) email.bcc = recipients.slice(1).join(",");
    MailApp.sendEmail(email);

    oldPending.forEach((row) => {
      properties.setProperty(`VR_PENDING_ALERT_${String(row[0])}`, todayKey);
    });
  } finally {
    purgeExpiredPendingReviews();
  }
}

function parseRequest_(e) {
  const contents = e && e.postData && e.postData.contents;
  if (!contents) throw new Error("Requisição vazia.");
  try {
    const request = JSON.parse(contents);
    if (!request || typeof request !== "object" || Array.isArray(request)) {
      throw new Error("Formato inválido.");
    }
    return request;
  } catch (error) {
    throw new Error("Não foi possível ler os dados enviados.");
  }
}

function getReviewsSheet_() {
  const sheet = getSpreadsheet_().getSheetByName(REVIEW_SHEET_NAME_);
  if (!sheet) throw new Error("A aba Avaliações não existe. Execute setupReviewsSpreadsheet().");
  return sheet;
}

function getSpreadsheet_() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty(
    SPREADSHEET_ID_PROPERTY_,
  );
  if (spreadsheetId) return SpreadsheetApp.openById(spreadsheetId);

  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (activeSpreadsheet) return activeSpreadsheet;
  throw new Error("Execute setupReviewsSpreadsheet() para vincular a planilha.");
}

function getOrCreateSheet_(spreadsheet, name) {
  let sheet = spreadsheet.getSheetByName(name);
  if (sheet) return sheet;

  const emptySheet = spreadsheet
    .getSheets()
    .find((candidate) =>
      !spreadsheet.getSheetByName(name) &&
      candidate.getLastRow() === 0 &&
      candidate.getLastColumn() === 0,
    );
  if (emptySheet) {
    emptySheet.setName(name);
    return emptySheet;
  }
  return spreadsheet.insertSheet(name);
}

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    return;
  }

  if (sheet.getLastColumn() > headers.length) {
    throw new Error(`A aba ${sheet.getName()} contém colunas além das esperadas.`);
  }
  const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (current.map(String).join("\u001f") !== headers.join("\u001f")) {
    throw new Error(`O cabeçalho da aba ${sheet.getName()} não corresponde ao formato esperado.`);
  }
}

function getConfig_() {
  const sheet = getSpreadsheet_().getSheetByName(CONFIG_SHEET_NAME_);
  if (!sheet || sheet.getLastRow() < 2) {
    throw new Error("A aba Config não está configurada.");
  }

  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  return values.reduce((config, row) => {
    const key = String(row[0] || "").trim();
    if (key) config[key] = String(row[1] || "").trim();
    return config;
  }, {});
}

function getConfigValue_(key) {
  return getConfig_()[key] || "";
}

function setConfigValue_(key, value) {
  const sheet = getSpreadsheet_().getSheetByName(CONFIG_SHEET_NAME_);
  if (!sheet) throw new Error("A aba Config não existe.");

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat();
    const index = keys.findIndex((candidate) => String(candidate).trim() === key);
    if (index >= 0) {
      sheet.getRange(index + 2, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value]);
}

function findReviewRow_(sheet, id) {
  if (!id || sheet.getLastRow() < 2) return 0;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  const index = ids.findIndex((row) => String(row[0]) === id);
  return index < 0 ? 0 : index + 2;
}

function appendInternalNote_(rowNumber, note) {
  const sheet = getReviewsSheet_();
  const cell = sheet.getRange(rowNumber, 12);
  const current = String(cell.getValue() || "");
  cell.setValue([current, note].filter(Boolean).join(" | ").slice(0, 500));
}

function jsonOutput_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function htmlOutput_(title, bodyHtml) {
  const clinicName = escapeHtml_(getConfigValue_("NOME_CLINICA") || "Vet na Rota");
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml_(title)}</title><body style="margin:0;padding:32px 16px;background:#E8EFE3;color:#264E36;font-family:Arial,sans-serif"><main style="max-width:680px;margin:auto;padding:32px;border-radius:18px;background:#fff"><p style="font-weight:bold">${clinicName}</p><h1 style="font-family:Georgia,serif">${escapeHtml_(title)}</h1><div style="line-height:1.6">${bodyHtml}</div></main></body></html>`;
  return HtmlService.createHtmlOutput(html);
}

function formatTimestamp_(date) {
  return Utilities.formatDate(date, TIME_ZONE_, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function formatDateForDisplay_(dateValue) {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(date.getTime())) return String(dateValue || "");
  return Utilities.formatDate(date, TIME_ZONE_, "dd/MM/yyyy HH:mm");
}

function safeCellText_(value) {
  const text = String(value || "");
  return /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
}

function slugify_(value) {
  const slug = String(value || "paciente")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "paciente";
}

function matchesImageSignature_(bytes, mimeType) {
  const byteAt = (index) => bytes[index] & 0xff;
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 &&
      byteAt(0) === 0xff &&
      byteAt(1) === 0xd8 &&
      byteAt(2) === 0xff;
  }
  if (mimeType === "image/png") {
    return bytes.length >= 8 &&
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
        .every((value, index) => byteAt(index) === value);
  }
  if (mimeType === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode.apply(null, bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode.apply(null, bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

function escapeHtml_(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function constantTimeEquals_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function trashPhotoFromUrl_(url) {
  const match = String(url).match(/[?&]id=([^&]+)/);
  if (!match) {
    console.error("Não foi possível remover foto: URL inválida.");
    return false;
  }
  try {
    DriveApp.getFileById(decodeURIComponent(match[1])).setTrashed(true);
    return true;
  } catch (error) {
    console.error("Não foi possível remover foto sem avaliação:", error);
    return false;
  }
}
