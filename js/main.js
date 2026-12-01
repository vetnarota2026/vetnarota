/* =============================================================================
   Vet na Rota — comportamento do site
   -----------------------------------------------------------------------------
   Este arquivo é carregado com "defer" (ver index.html), então roda depois que
   o HTML inteiro já foi lido. Por isso não precisa esperar por DOMContentLoaded.

   Índice
     0. Configurações
     1. Utilitários (avisos, escape de HTML)
     2. Imagens que falham ao carregar
     3. Cabeçalho e menu mobile
     4. Animação ao rolar a página
     4.1 Lightbox das fotos dos pacientes
     5. Formulário de agendamento
        5.1 Máscaras e busca de CEP
        5.2 Blocos de pets
        5.3 Calendário e horários
        5.4 Validação
        5.5 Etapas (stepper) e resumo
        5.6 Envio para o WhatsApp
   ============================================================================= */
"use strict";

/* 0. CONFIGURAÇÕES ----------------------------------------------------------- */

// Número que recebe os agendamentos (código do país + DDD + número, só dígitos).
const WHATSAPP_NUMBER = "5591933003656";

// Horários oferecidos no calendário. Aos sábados só os da manhã (antes das 13h).
const TIME_SLOTS = [
  "08:00",
  "09:30",
  "11:00",
  "13:30",
  "15:00",
  "16:30",
  "18:00",
];
const SATURDAY_LIMIT_HOUR = 13;

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/* 1. UTILITÁRIOS ------------------------------------------------------------- */

// Atalho para document.getElementById.
const $ = (id) => document.getElementById(id);

// Troca caracteres especiais por entidades HTML. Use sempre que for colocar
// texto digitado pelo usuário dentro de innerHTML (evita injeção de HTML).
const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

// Aviso curto no canto da tela. type: "error" | "success" | (vazio = neutro).
function showToast(message, type = "") {
  let box = $("toaster");
  if (!box) {
    box = document.createElement("div");
    box.id = "toaster";
    box.className = "vn-toaster";
    box.setAttribute("role", "status"); // leitores de tela anunciam o aviso
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }
  const toast = document.createElement("div");
  toast.className = `vn-toast ${type}`.trim();
  toast.textContent = message;
  box.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

/* 2. IMAGENS QUE FALHAM AO CARREGAR ------------------------------------------
   Imagens marcadas com o atributo "data-fallback" não mostram o ícone de
   imagem quebrada: ficam ocultas e o contêiner recebe a classe "is-fallback",
   que o CSS usa para exibir um substituto (iniciais da veterinária, logo em texto). */
function handleImageFailure(img) {
  img.classList.add("img-failed");
  if (img.parentElement) img.parentElement.classList.add("is-fallback");
}
document.querySelectorAll("img[data-fallback]").forEach((img) => {
  img.addEventListener("error", () => handleImageFailure(img));
  // A imagem pode ter falhado antes deste script rodar.
  if (img.complete && img.naturalWidth === 0) handleImageFailure(img);
});

/* 3. CABEÇALHO E MENU MOBILE ------------------------------------------------- */
const header = $("header");
const burger = $("burger");
const mobileMenu = $("mobileMenu");
const menuClose = $("menuClose");
const menuBackdrop = $("menuBackdrop");
const mobileMenuMedia = window.matchMedia("(width < 768px)");
let menuIsMobile = mobileMenuMedia.matches;

// Sombra no cabeçalho depois que a página rola um pouco.
const updateHeaderShadow = () =>
  header.classList.toggle("scrolled", window.scrollY > 10);
window.addEventListener("scroll", updateHeaderShadow, { passive: true });
updateHeaderShadow();

function setMenuOpen(open) {
  mobileMenu.hidden = !open;
  menuBackdrop.hidden = !(open && mobileMenuMedia.matches);
  document.body.classList.toggle("vn-home-menu-open", open && mobileMenuMedia.matches);
  burger.setAttribute("aria-expanded", String(open));
  if (open && mobileMenuMedia.matches) menuClose.focus();
}
burger.addEventListener("click", () => setMenuOpen(mobileMenu.hidden));
menuClose.addEventListener("click", () => {
  setMenuOpen(false);
  burger.focus();
});
mobileMenu
  .querySelectorAll("a")
  .forEach((link) => link.addEventListener("click", () => setMenuOpen(false)));
document.addEventListener("click", (e) => {
  if (!mobileMenu.hidden && !mobileMenu.contains(e.target) && !burger.contains(e.target)) {
    setMenuOpen(false);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !mobileMenu.hidden) {
    setMenuOpen(false);
    burger.focus();
  }
});
window.addEventListener("scroll", () => {
  if (mobileMenuMedia.matches && !mobileMenu.hidden) setMenuOpen(false);
}, { passive: true });
window.addEventListener("resize", () => {
  if (menuIsMobile !== mobileMenuMedia.matches) {
    menuIsMobile = mobileMenuMedia.matches;
    setMenuOpen(false);
  }
});
// A rolagem suave até as seções é feita só pelo CSS (scroll-behavior e scroll-padding-top).

/* 4. ANIMAÇÃO AO ROLAR A PÁGINA ----------------------------------------------
   Elementos com a classe "vn-reveal" ganham "in" quando entram na tela. */
const revealItems = document.querySelectorAll(".vn-reveal");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target); // anima só uma vez
        }
      });
    },
    { threshold: 0.12 },
  );
  revealItems.forEach((el) => observer.observe(el));
} else {
  revealItems.forEach((el) => el.classList.add("in")); // navegador antigo: mostra tudo
}

/* 4.1 LIGHTBOX DAS FOTOS DOS PACIENTES ----------------------------------------
   Um único <dialog id="lightbox"> reaproveitado: recebe o src (data-full) e o
   alt da foto clicada. O diálogo nativo cuida do Esc e do foco. */
const lightbox = $("lightbox");
const lightboxImage = $("lightbox-image");
let lightboxTrigger = null;

document.querySelectorAll(".vn-patient-photo").forEach((button) => {
  button.addEventListener("click", () => {
    lightboxTrigger = button;
    lightboxImage.src = button.dataset.full;
    lightboxImage.alt = `Foto ampliada de ${button.getAttribute("aria-label").replace("Ampliar foto de ", "")}`;
    document.body.classList.add("lightbox-open");
    lightbox.showModal();
    $("lightbox-close").focus();
  });
});
// Fecha ao clicar no fundo, na foto ou no "×".
lightbox.addEventListener("click", () => lightbox.close());
lightbox.addEventListener("close", () => {
  document.body.classList.remove("lightbox-open");
  lightboxImage.removeAttribute("src");
  if (lightboxTrigger) lightboxTrigger.focus();
});

/* 5. FORMULÁRIO DE AGENDAMENTO ----------------------------------------------- */
const form = $("bookingForm");
const btnBack = $("btnBack");
const btnNext = $("btnNext");
const petBlocks = $("petBlocks");
const petCountSelect = $("f-qtd");
const afterHours = $("afterHours");

const TOTAL_STEPS = 4;
let step = 1;
let selectedDate = null; // objeto Date do dia escolhido
let selectedTime = null; // texto "HH:MM" do horário escolhido

/* 5.1 Máscaras e busca de CEP ------------------------------------------------ */
const onlyDigits = (value) => value.replace(/\D/g, "");

const maskCpf = (value) =>
  onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");

const maskCep = (value) =>
  onlyDigits(value)
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, "$1-$2");

$("f-cpf").addEventListener("input", (e) => {
  e.target.value = maskCpf(e.target.value);
});
$("f-cep").addEventListener("input", (e) => {
  e.target.value = maskCep(e.target.value);
});

// Ao sair do campo CEP, consulta o ViaCEP (serviço gratuito dos Correios) e
// preenche rua, bairro e cidade. Se der erro ou o CEP não existir, o cliente
// simplesmente preenche à mão.
$("f-cep").addEventListener("blur", async (e) => {
  const digits = onlyDigits(e.target.value);
  if (digits.length !== 8) return;
  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    if (!response.ok) return;
    const data = await response.json();
    if (data.erro) return;
    if (data.logradouro) $("f-logradouro").value = data.logradouro;
    if (data.bairro) $("f-bairro").value = data.bairro;
    // A cidade é um <select> com só Belém e Ananindeua: só preenche se for uma delas.
    const cityOption = [...$("f-cidade").options].find(
      (o) => o.value === data.localidade,
    );
    if (cityOption) $("f-cidade").value = cityOption.value;
    showToast("Endereço preenchido pelo CEP.");
  } catch (error) {
    // Sem internet ou serviço fora do ar: ignora, o preenchimento manual continua valendo.
  }
});

/* 5.2 Blocos de pets --------------------------------------------------------- */
// HTML de um bloco de pet. "i" é o índice (0, 1, 2...) usado para criar ids únicos.
const petFieldsHtml = (i) => `
  <div class="vn-pet-block">
    <h4>Pet ${i + 1}</h4>
    <div class="vn-form-grid">
      <div class="vn-field"><label for="pet${i}-nome">Nome <span class="req">*</span></label>
        <input id="pet${i}-nome" type="text" required placeholder="Ex.: Thor"></div>
      <div class="vn-field"><label for="pet${i}-especie">Espécie <span class="req">*</span></label>
        <select id="pet${i}-especie" required>
          <option value="">Selecione</option><option>Cão</option><option>Gato</option><option>Outro</option>
        </select></div>
      <div class="vn-field"><label for="pet${i}-raca">Raça</label>
        <input id="pet${i}-raca" type="text" placeholder="Ex.: Labrador ou SRD"></div>
      <div class="vn-field"><label for="pet${i}-idade">Idade</label>
        <input id="pet${i}-idade" type="text" placeholder="Ex.: 4 anos"></div>
      <div class="vn-field"><label for="pet${i}-temperamento">Temperamento</label>
        <input id="pet${i}-temperamento" type="text" placeholder="Ex.: dócil, medroso, reativo"></div>
      <div class="vn-field"><label for="pet${i}-tipo-atendimento">Tipo de atendimento <span class="req">*</span></label>
        <select id="pet${i}-tipo-atendimento" required>
          <option value="">Selecione</option>
          <option>Consulta geral</option>
          <option>Consulta endócrina</option>
          <option>Consulta pediátrica</option>
          <option>Consulta geriátrica</option>
          <option>Vacina</option>
          <option>Microchip</option>
          <option>Atestado de viagem</option>
        </select></div>
      <div class="vn-field full"><label for="pet${i}-obs">Observações</label>
        <textarea id="pet${i}-obs" rows="2" placeholder="Ex.: Toma medicação para diabetes."></textarea></div>
    </div>
  </div>`;

// Redesenha os blocos conforme a quantidade escolhida, preservando o que já foi digitado.
function renderPets() {
  const count = parseInt(petCountSelect.value, 10);
  const previous = [
    ...petBlocks.querySelectorAll("input, select, textarea"),
  ].map((f) => [f.id, f.value]);
  petBlocks.innerHTML = Array.from({ length: count }, (_, i) =>
    petFieldsHtml(i),
  ).join("");
  previous.forEach(([id, value]) => {
    const field = $(id);
    if (field) field.value = value;
  });
}
petCountSelect.addEventListener("change", renderPets);

// Lê os dados de todos os pets do formulário.
function getPets() {
  const count = parseInt(petCountSelect.value, 10);
  return Array.from({ length: count }, (_, i) => ({
    nome: $(`pet${i}-nome`).value.trim(),
    especie: $(`pet${i}-especie`).value,
    raca: $(`pet${i}-raca`).value.trim(),
    idade: $(`pet${i}-idade`).value.trim(),
    temperamento: $(`pet${i}-temperamento`).value.trim(),
    tipo_atendimento: $(`pet${i}-tipo-atendimento`).value,
    obs: $(`pet${i}-obs`).value.trim(),
  }));
}

/* 5.3 Calendário e horários -------------------------------------------------- */
const today = new Date();
today.setHours(0, 0, 0, 0); // meia-noite de hoje, para comparar só a data
let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1); // 1º dia do mês exibido

const isSameDay = (a, b) => a && b && a.getTime() === b.getTime();

function renderCalendar() {
  const grid = $("calGrid");
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  $("calTitle").textContent = `${MONTH_NAMES[month]} de ${year}`;
  // Não deixa voltar para meses que já passaram.
  $("calPrev").disabled =
    year === today.getFullYear() && month === today.getMonth();
  grid.innerHTML = "";

  // Cabeçalho com as iniciais dos dias da semana (Dom a Sáb).
  ["D", "S", "T", "Q", "Q", "S", "S"].forEach((letter) => {
    const cell = document.createElement("div");
    cell.className = "dow";
    cell.textContent = letter;
    grid.appendChild(cell);
  });

  // Células vazias até o dia da semana em que o mês começa.
  for (let i = 0; i < calendarMonth.getDay(); i++) {
    const blank = document.createElement("div");
    blank.className = "vn-day blank";
    grid.appendChild(blank);
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "vn-day";
    button.textContent = day;
    button.setAttribute("aria-label", `${day} de ${MONTH_NAMES[month]}`);
    // Dias passados não podem ser selecionados; domingos permanecem selecionáveis.
    button.disabled = date < today;
    if (isSameDay(selectedDate, date)) {
      button.classList.add("sel");
      button.setAttribute("aria-pressed", "true");
    }
    button.addEventListener("click", () => {
      selectedDate = date;
      selectedTime = null;
      renderCalendar();
      renderTimes();
    });
    grid.appendChild(button);
  }
}

function renderTimes() {
  const box = $("timeSlots");
  box.innerHTML = "";
  afterHours.classList.remove("show");
  const sundayNotice = $("sundayNotice");
  if (selectedDate && selectedDate.getDay() === 0) {
    sundayNotice.classList.add("show");
  } else {
    sundayNotice.classList.remove("show");
  }
  if (!selectedDate) return;
  if (selectedDate.getDay() === 0) return;

  const isSaturday = selectedDate.getDay() === 6;
  const slots = isSaturday
    ? TIME_SLOTS.filter((t) => parseInt(t, 10) < SATURDAY_LIMIT_HOUR)
    : TIME_SLOTS;

  slots.forEach((time) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "vn-time" + (selectedTime === time ? " sel" : "");
    button.textContent = time;
    button.setAttribute("aria-pressed", String(selectedTime === time));
    button.addEventListener("click", () => {
      selectedTime = time;
      renderTimes();
    });
    box.appendChild(button);
  });

  // "Outro horário" não escolhe hora: mostra o aviso para combinar pelo WhatsApp.
  const other = document.createElement("button");
  other.type = "button";
  other.className = "vn-time";
  other.textContent = "Outro horário";
  other.addEventListener("click", () => afterHours.classList.add("show"));
  box.appendChild(other);
}

$("calPrev").addEventListener("click", () => {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() - 1,
    1,
  );
  renderCalendar();
});
$("calNext").addEventListener("click", () => {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    1,
  );
  renderCalendar();
});

/* 5.4 Validação -------------------------------------------------------------- */

// Confere o dígito verificador do CPF (rejeita números inventados como 111.111.111-11).
function isValidCpf(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const checkDigit = (length) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return checkDigit(9) === Number(cpf[9]) && checkDigit(10) === Number(cpf[10]);
}

// Regras extras por campo, além de "obrigatório". Retorna true se o valor é válido.
const FIELD_RULES = {
  "f-cpf": isValidCpf,
  "f-whats": (v) => [10, 11].includes(onlyDigits(v).length), // DDD + 8 ou 9 dígitos
  "f-cep": (v) => onlyDigits(v).length === 8,
  "f-email": (v) => v.trim() === "" || /^\S+@\S+\.\S+$/.test(v.trim()), // opcional, mas se vier precisa ser e-mail
};

// Valida os campos da etapa "n". Marca com a classe "err" os inválidos e
// devolve true se tudo estiver certo.
function validateStep(n) {
  const panel = document.querySelector(`.vn-panel-step[data-panel="${n}"]`);
  let ok = true;

  // Campos de texto/seleção/checkbox (rádios são tratados à parte, abaixo).
  panel.querySelectorAll("input, select, textarea").forEach((field) => {
    if (field.type === "radio") return;
    const value =
      field.type === "checkbox" ? field.checked : field.value.trim();
    let invalid = field.required && !value;
    if (!invalid && FIELD_RULES[field.id])
      invalid = !FIELD_RULES[field.id](field.value);
    const wrapper = field.closest(".vn-field, .vn-check");
    if (wrapper) wrapper.classList.toggle("err", invalid);
    if (invalid) ok = false;
  });

  if (!ok) {
    showToast("Confira os campos destacados.", "error");
    return false;
  }

  // Etapa 3: preferência de atendimento, dia e horário.
  if (n === 3) {
    const hasPreference = !!form.querySelector(
      'input[name="preferencia_atendimento"]:checked',
    );
    $("profOptions").classList.toggle("err", !hasPreference);
    if (!hasPreference) {
      showToast("Escolha uma preferência de atendimento.", "error");
      return false;
    }
    if (!selectedDate) {
      showToast("Escolha um dia no calendário.", "error");
      return false;
    }
    // Se escolheu "Outro horário", o horário é combinado depois pelo WhatsApp.
    const isSunday = selectedDate && selectedDate.getDay() === 0;
    if (!isSunday && !selectedTime && !afterHours.classList.contains("show")) {
      showToast("Escolha um horário.", "error");
      return false;
    }
  }
  return true;
}

/* 5.5 Etapas (stepper) e resumo ---------------------------------------------- */
const getPreference = () => {
  const checked = form.querySelector('input[name="preferencia_atendimento"]:checked');
  return checked ? checked.value : "Não informado";
};

const getDateText = () =>
  selectedDate
    ? `${selectedDate.toLocaleDateString("pt-BR")}${selectedTime ? " às " + selectedTime : ""}`
    : "A combinar";

// Valor de um campo, ou "—" se estiver vazio.
const valueOf = (id) => $(id).value.trim() || "—";

function renderSummary() {
  const pets = getPets()
    .map((pet, i) => {
      const details = [pet.especie, pet.raca, pet.idade, pet.temperamento, pet.tipo_atendimento]
        .filter(Boolean)
        .join(", ");
      return `${i + 1}. ${escapeHtml(pet.nome || "—")} (${escapeHtml(details || "—")})`;
    })
    .join("<br>");
  const sundayNotice = selectedDate && selectedDate.getDay() === 0
    ? `<dt>Aviso de domingo</dt><dd>Domingo é fora do horário de atendimento. <a href="https://wa.me/5591933003656" target="_blank" rel="noopener">Entre em contato pelo WhatsApp</a>.</dd>`
    : "";

  $("summaryBox").innerHTML = `
    <dl>
      <dt>Tutor</dt><dd>${escapeHtml(valueOf("f-nome"))}</dd>
      <dt>WhatsApp</dt><dd>${escapeHtml(valueOf("f-whats"))}</dd>
      <dt>Endereço</dt><dd>${escapeHtml(valueOf("f-logradouro"))}, ${escapeHtml(valueOf("f-numero"))} — ${escapeHtml(valueOf("f-bairro"))}, ${escapeHtml(valueOf("f-cidade"))}</dd>
      <dt>Pets</dt><dd>${pets}</dd>
      <dt>Preferência de atendimento</dt><dd>${escapeHtml(getPreference())}</dd>
      <dt>Data e horário</dt><dd>${escapeHtml(getDateText())}</dd>
      ${sundayNotice}
    </dl>`;
}

function setStep(n) {
  step = n;
  document.querySelectorAll(".vn-panel-step").forEach((panel) => {
    panel.classList.toggle("active", Number(panel.dataset.panel) === n);
  });
  document.querySelectorAll(".vn-step").forEach((indicator) => {
    const k = Number(indicator.dataset.step);
    indicator.classList.toggle("active", k === n);
    indicator.classList.toggle("done", k < n);
    if (k === n) indicator.setAttribute("aria-current", "step");
    else indicator.removeAttribute("aria-current");
  });
  $("progressFill").style.width = `${(n / TOTAL_STEPS) * 100}%`;
  btnBack.classList.toggle("vn-invisible", n === 1);
  btnNext.textContent =
    n === TOTAL_STEPS ? "Enviar agendamento pelo WhatsApp" : "Continuar";
  if (n === TOTAL_STEPS) renderSummary();
}

const goToStep = (n) => {
  setStep(n);
  $("agendar").scrollIntoView({ behavior: "smooth", block: "start" });
};

btnBack.addEventListener("click", () => {
  if (step > 1) goToStep(step - 1);
});

// Clicar numa etapa já concluída volta para ela.
document.querySelectorAll(".vn-step").forEach((indicator) => {
  indicator.addEventListener("click", () => {
    const k = Number(indicator.dataset.step);
    if (k < step) goToStep(k);
  });
});

$("btnReset").addEventListener("click", () => {
  form.reset();
  form.querySelectorAll(".err").forEach((el) => el.classList.remove("err"));
  selectedDate = null;
  selectedTime = null;
  renderPets();
  renderCalendar();
  renderTimes();
  goToStep(1);
  showToast("Formulário limpo.");
});

/* 5.6 Envio para o WhatsApp -------------------------------------------------- */
// O botão principal é um "submit": vale clicar ou apertar Enter.
form.addEventListener("submit", (e) => {
  e.preventDefault(); // evita recarregar a página

  // Etapas 1 a 3: valida e avança.
  if (step < TOTAL_STEPS) {
    if (validateStep(step)) goToStep(step + 1);
    return;
  }

  // Etapa 4: precisa da autorização de contato.
  if (!validateStep(TOTAL_STEPS)) return;

  const lines = [
    "Olá! Gostaria de agendar um atendimento domiciliar pela Vet na Rota.",
    "",
    `Tutor: ${valueOf("f-nome")}`,
    `CPF: ${valueOf("f-cpf")}`,
    `WhatsApp: ${valueOf("f-whats")}`,
    `E-mail: ${valueOf("f-email")}`,
    `Endereço: ${valueOf("f-logradouro")}, ${valueOf("f-numero")}${$("f-comp").value.trim() ? " " + $("f-comp").value.trim() : ""} — ${valueOf("f-bairro")}, ${valueOf("f-cidade")}, CEP ${valueOf("f-cep")}`,
    "",
    "Pets:",
    ...getPets().map(
      (p, i) =>
        `${i + 1}. ${p.nome} — ${p.especie}, raça: ${p.raca || "—"}, idade: ${p.idade || "—"}, temperamento: ${p.temperamento || "—"}, tipo_atendimento: ${p.tipo_atendimento || "—"}` +
        (p.obs ? `, obs: ${p.obs}` : ""),
    ),
    "",
    `Preferência de atendimento: ${getPreference()}`,
    `Data e horário: ${getDateText()}`,
    `Observações: ${valueOf("f-obs")}`,
    ...(selectedDate && selectedDate.getDay() === 0
      ? ["", "Domingo é fora do horário de atendimento. Para agendar um domingo, entre em contato pelo WhatsApp: https://wa.me/5591933003656"]
      : []),
  ];

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  window.open(url, "_blank", "noopener");
  showToast("Agendamento enviado para o WhatsApp.", "success");
});

/* INICIALIZAÇÃO -------------------------------------------------------------- */
renderPets();
renderCalendar();
renderTimes();
setStep(1);
