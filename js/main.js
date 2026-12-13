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

// Feriados (AAAA-MM-DD) tratados como fora do horário comercial.
// Para incluir feriados municipais de Belém e Ananindeua, acrescente as datas nesta lista.
const FERIADOS_FIXOS = [
  "2026-01-01", "2026-04-21", "2026-05-01", "2026-08-15", "2026-09-07",
  "2026-10-12", "2026-11-02", "2026-11-15", "2026-11-20", "2026-12-25",
  "2027-01-01", "2027-04-21", "2027-05-01", "2027-08-15", "2027-09-07",
  "2027-10-12", "2027-11-02", "2027-11-15", "2027-11-20", "2027-12-25",
  "2028-01-01", "2028-04-21", "2028-05-01", "2028-08-15", "2028-09-07",
  "2028-10-12", "2028-11-02", "2028-11-15", "2028-11-20", "2028-12-25",
];

const toIsoDate = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// Feriados móveis a partir da Páscoa (algoritmo de Meeus/Jones/Butcher).
function feriadosMoveis(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [-48, -47, -2, 60].map((offset) =>
    toIsoDate(new Date(year, month, day + offset)),
  );
}

const FERIADOS = new Set([
  ...FERIADOS_FIXOS,
  ...feriadosMoveis(2026),
  ...feriadosMoveis(2027),
  ...feriadosMoveis(2028),
]);
const isFeriado = (date) => FERIADOS.has(toIsoDate(date));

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
  const wasOpen = !mobileMenu.hidden;
  mobileMenu.hidden = !open;
  menuBackdrop.hidden = !(open && mobileMenuMedia.matches);
  document.body.classList.toggle("vn-home-menu-open", open && mobileMenuMedia.matches);
  burger.setAttribute("aria-expanded", String(open));
  if (open && mobileMenuMedia.matches) {
    mobileMenu.setAttribute("role", "dialog");
    mobileMenu.setAttribute("aria-modal", "true");
    mobileMenu.setAttribute("aria-label", "Menu de navegação");
    menuClose.focus({ preventScroll: true });
  } else {
    mobileMenu.removeAttribute("role");
    mobileMenu.removeAttribute("aria-modal");
    if (wasOpen && !open) burger.focus({ preventScroll: true });
  }
}
burger.addEventListener("click", () => setMenuOpen(mobileMenu.hidden));
menuClose.addEventListener("click", () => {
  setMenuOpen(false);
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
  } else if (e.key === "Tab" && !mobileMenu.hidden && mobileMenuMedia.matches) {
    const items = [...mobileMenu.querySelectorAll("button, a[href]")];
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !mobileMenu.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !mobileMenu.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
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

const maskCep = (value) =>
  onlyDigits(value)
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, "$1-$2");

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
          <option value="">Selecione</option><option>Cão</option><option>Gato</option>
        </select></div>
      <div class="vn-field">      <label for="pet${i}-sexo">Sexo <span class="req">*</span></label>
              <select id="pet${i}-sexo" required>
          <option value="">Selecione</option><option>Macho</option><option>Fêmea</option>
        </select></div>
      <div class="vn-field"><label for="pet${i}-raca">Raça</label>
        <input id="pet${i}-raca" type="text" placeholder="Ex.: Labrador ou SRD"></div>
      <div class="vn-field"><label for="pet${i}-idade">Idade</label>
        <input id="pet${i}-idade" type="text" placeholder="Ex.: 4 anos"></div>
      <div class="vn-field"><label for="pet${i}-temperamento">Temperamento <span class="req">*</span></label>
        <select id="pet${i}-temperamento" required disabled>
          <option value="">Selecione a espécie primeiro</option>
        </select>
        <a class="help" href="temperamento.html" target="_blank" rel="noopener">Não sabe qual marcar? Veja as descrições</a>
        <div class="vn-field" hidden>
          <label for="pet${i}-outro-temperamento">Informe o temperamento <span class="req">*</span></label>
          <input id="pet${i}-outro-temperamento" type="text" maxlength="20" disabled>
        </div></div>
      <div class="vn-field full"><label for="pet${i}-tipo-atendimento">Tipo de atendimento <span class="req">*</span></label>
        <select id="pet${i}-tipo-atendimento" required>
          <option value="">Selecione</option>
          <option>Consulta geral</option>
          <option>Consulta pediátrica</option>
          <option>Consulta geriátrica</option>
          <option>Consulta de endocrinologia</option>
          <option>Vacinação</option>
          <option>Coleta de exames</option>
          <option>Microchip e atestado de viagem</option>
          <option>Curativo e aplicação de medicamento</option>
        </select></div>
      <div class="vn-field full"><label for="pet${i}-obs">Motivo da consulta</label>
        <textarea id="pet${i}-obs" rows="2" placeholder="Ex.: Check-up de rotina, vômito, vacinação pendente..."></textarea></div>
    </div>
  </div>`;

const TEMPERAMENTOS = new Map([
  ["Cão", [
    "Dócil / Amigável",
    "Tímido / Medroso",
    "Ansioso / Agitado",
    "Reativo / Defensivo",
    "Agressivo",
    "Outro",
  ]],
  ["Gato", [
    "Dócil / Sociável",
    "Assustado / Esquivo",
    "Estressado / Vocal",
    "Defensivo / Reativo",
    "Arisco / Feral",
    "Intolerante à manipulação",
    "Outro",
  ]],
]);

function atualizarOutroTemperamento(field, clearValue = false) {
  const input = $(field.id.replace(/-temperamento$/, "-outro-temperamento"));
  const wrapper = input.closest(".vn-field");
  const show = field.value === "Outro";
  wrapper.hidden = !show;
  input.disabled = !show;
  input.required = show;
  if (clearValue) input.value = "";
  if (!show) wrapper.classList.remove("err");
}

function atualizarTemperamento(species, previousValue = "", clearCustom = false) {
  const field = $(species.id.replace(/-especie$/, "-temperamento"));
  const options = TEMPERAMENTOS.get(species.value);
  field.innerHTML = "";
  field.disabled = !options;
  field.appendChild(new Option(options ? "Selecione" : "Selecione a espécie primeiro", ""));
  if (options) {
    options.forEach((option) => field.appendChild(new Option(option, option)));
    if (options.includes(previousValue)) field.value = previousValue;
  }
  atualizarOutroTemperamento(field, clearCustom);
}

// Redesenha os blocos conforme a quantidade escolhida, preservando o que já foi digitado.
function renderPets() {
  const count = Math.max(1, parseInt(petCountSelect.value, 10) || 1);
  if (!petCountSelect.value) petCountSelect.value = "1";
  const previous = new Map([
    ...petBlocks.querySelectorAll("input, select, textarea"),
  ].map((f) => [f.id, f.value]));
  petBlocks.innerHTML = Array.from({ length: count }, (_, i) =>
    petFieldsHtml(i),
  ).join("");
  previous.forEach((value, id) => {
    const field = $(id);
    if (field && !field.matches('select[id$="-temperamento"]')) field.value = value;
  });
  petBlocks.querySelectorAll('select[id$="-especie"]').forEach((species) => {
    const id = species.id.replace(/-especie$/, "-temperamento");
    atualizarTemperamento(species, previous.get(id));
  });
}
petCountSelect.addEventListener("change", renderPets);
petBlocks.addEventListener("change", (event) => {
  if (event.target.matches('select[id$="-especie"]')) {
    atualizarTemperamento(event.target, "", true);
  } else if (event.target.matches('select[id$="-temperamento"]')) {
    atualizarOutroTemperamento(event.target);
  }
});

// Lê os dados de todos os pets do formulário.
function getPets() {
  const count = Math.max(1, parseInt(petCountSelect.value, 10) || 1);
  return Array.from({ length: count }, (_, i) => ({
    nome: $(`pet${i}-nome`).value.trim(),
    especie: $(`pet${i}-especie`).value,
    sexo: $(`pet${i}-sexo`).value,
    raca: $(`pet${i}-raca`).value.trim(),
    idade: $(`pet${i}-idade`).value.trim(),
    temperamento: ($(`pet${i}-temperamento`).value === "Outro"
      ? $(`pet${i}-outro-temperamento`).value
      : $(`pet${i}-temperamento`).value).trim(),
    tipo_atendimento: $(`pet${i}-tipo-atendimento`).value,
    obs: $(`pet${i}-obs`).value.trim(),
  }));
}

/* 5.3 Calendário e horários -------------------------------------------------- */
const DATAS_FECHADAS_FIXAS = new Set(["01-01", "12-24", "12-25", "12-31"]);
const AVISO_RECESSO =
  "Não atendemos em 24/12, 25/12, 31/12 e 1º/1 por recesso, na Trasladação e no Círio de Nazaré. Escolha outra data.";

function isDataFechada(date) {
  if (DATAS_FECHADAS_FIXAS.has(toIsoDate(date).slice(5))) return true;
  if (date.getMonth() !== 9) return false;

  const primeiroDeOutubro = new Date(date.getFullYear(), 9, 1);
  const primeiroDomingo = 1 + ((7 - primeiroDeOutubro.getDay()) % 7);
  const diaCirio = primeiroDomingo + 7;
  return date.getDate() === diaCirio - 1 || date.getDate() === diaCirio;
}

const today = new Date();
today.setHours(0, 0, 0, 0); // meia-noite de hoje, para comparar só a data
let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1); // 1º dia do mês exibido

const isSameDay = (a, b) => a && b && a.getTime() === b.getTime();

// Feriado tem prioridade sobre domingo; ambos continuam permitindo o envio.
const closedDayKind = (date) =>
  !date ? null : isFeriado(date) ? "feriado" : date.getDay() === 0 ? "domingo" : null;

const NOTICE_TEXT = {
  domingo:
    "Domingos estão fora do horário regular de atendimento. Você pode enviar a solicitação normalmente: a equipe vai analisar a disponibilidade e responder pelo ",
  feriado:
    "Esta data é feriado e está fora do horário comercial (segunda a sábado, das 8h às 19h). Você pode enviar a solicitação normalmente: a equipe vai analisar a disponibilidade e responder pelo ",
};
const noticeHtml = (kind) =>
  `${NOTICE_TEXT[kind]}<a href="https://wa.me/${WHATSAPP_NUMBER}" target="_blank" rel="noopener">WhatsApp</a>.`;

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
    const dataFechada = isDataFechada(date);
    // Dias passados e datas de recesso não podem ser selecionados.
    button.disabled = date < today || dataFechada;
    if (dataFechada) {
      button.title = "Não há atendimento nesta data por recesso.";
      button.setAttribute("aria-label", `${day} de ${MONTH_NAMES[month]} — sem atendimento por recesso`);
    }
    if (isSameDay(selectedDate, date)) {
      button.classList.add("sel");
      button.setAttribute("aria-pressed", "true");
    }
    button.addEventListener("click", () => {
      if (dataFechada) return;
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
  const closedKind = closedDayKind(selectedDate);
  if (closedKind) {
    sundayNotice.innerHTML = noticeHtml(closedKind);
    sundayNotice.classList.add("show");
  } else {
    sundayNotice.classList.remove("show");
  }
  if (!selectedDate) return;
  if (closedKind) return;

  const isSaturday = selectedDate.getDay() === 6;
  const agora = new Date();
  const currentDay = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const slots = (isSaturday
    ? TIME_SLOTS.filter((t) => parseInt(t, 10) < SATURDAY_LIMIT_HOUR)
    : TIME_SLOTS).filter((time) => {
    if (!isSameDay(selectedDate, currentDay)) return true;
    const [hour, minute] = time.split(":").map(Number);
    return new Date(currentDay.getFullYear(), currentDay.getMonth(), currentDay.getDate(), hour, minute) > agora;
  });

  if (!slots.length && isSameDay(selectedDate, currentDay)) {
    const notice = document.createElement("p");
    notice.textContent = "Não há mais horários disponíveis hoje. Escolha outro dia ou combine pelo WhatsApp.";
    box.appendChild(notice);
  }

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
  other.addEventListener("click", () => {
    selectedTime = null;
    box.querySelectorAll(".vn-time").forEach((button) => {
      button.classList.remove("sel");
      button.setAttribute("aria-pressed", "false");
    });
    afterHours.classList.add("show");
  });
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

// Regras extras por campo, além de "obrigatório". Retorna true se o valor é válido.
const FIELD_RULES = {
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
    if (isDataFechada(selectedDate)) {
      showToast(AVISO_RECESSO, "error");
      return false;
    }
    const now = new Date();
    const currentDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (selectedDate < currentDay ||
        (selectedTime && new Date(`${toIsoDate(selectedDate)}T${selectedTime}:00`) <= now)) {
      selectedTime = null;
      renderTimes();
      showToast("Escolha um dia e horário que ainda não tenham passado.", "error");
      return false;
    }
    // Se escolheu "Outro horário", o horário é combinado depois pelo WhatsApp.
    const isSunday = closedDayKind(selectedDate) !== null;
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

// Bloco extra da mensagem quando o pedido é fora de segunda a sábado, das 8h às 19h.
function foraDoHorarioLines() {
  if (!selectedDate) return [];
  const date = selectedDate.toLocaleDateString("pt-BR");
  const hour = selectedTime ? parseInt(selectedTime, 10) : null;
  let motivo = null;
  if (isFeriado(selectedDate)) {
    motivo = `feriado (${date})`;
  } else if (selectedDate.getDay() === 0) {
    motivo = "domingo";
  } else if (
    afterHours.classList.contains("show") ||
    (hour !== null && (hour < 8 || hour >= 19))
  ) {
    motivo = "fora da faixa de atendimento";
  }
  if (!motivo) return [];
  return [
    "",
    `FORA DO HORÁRIO COMERCIAL — ${motivo}`,
    `Horário solicitado: ${selectedTime ? `${date} às ${selectedTime}` : `${date} (horário a combinar)`}`,
    "Solicitação sujeita à análise e confirmação da equipe.",
    "",
  ];
}

function renderSummary() {
  const pets = getPets()
    .map((pet, i) => {
      const lines = [
        `Pet ${i + 1}`,
        pet.nome && `Nome: ${pet.nome}`,
        pet.especie && `Espécie: ${pet.especie}`,
        pet.sexo && `Sexo: ${pet.sexo}`,
        pet.raca && `Raça: ${pet.raca}`,
        pet.idade && `Idade: ${pet.idade}`,
        pet.temperamento && `Temperamento: ${pet.temperamento}`,
        pet.tipo_atendimento && `Tipo de atendimento: ${pet.tipo_atendimento}`,
        pet.obs && `Motivo da consulta: ${pet.obs}`,
      ].filter(Boolean);
      return lines.map(escapeHtml).join("<br>");
    })
    .join("<br><br>");
  const closedKind = closedDayKind(selectedDate);
  const sundayNotice = closedKind
    ? `<dt>${closedKind === "feriado" ? "Aviso de feriado" : "Aviso de domingo"}</dt><dd>${noticeHtml(closedKind)}</dd>`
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
  $("btnNextLabel").textContent =
    n === TOTAL_STEPS ? "Abrir WhatsApp com meus dados" : "Continuar";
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
  if (!validateStep(3)) {
    goToStep(3);
    return;
  }

  const lines = [
    "Olá! Gostaria de agendar um atendimento domiciliar pela Vet na Rota.",
    "",
    `Tutor: ${valueOf("f-nome")}`,
    `WhatsApp: ${valueOf("f-whats")}`,
    `E-mail: ${valueOf("f-email")}`,
    `Endereço: ${valueOf("f-logradouro")}, ${valueOf("f-numero")}${$("f-comp").value.trim() ? " " + $("f-comp").value.trim() : ""} — ${valueOf("f-bairro")}, ${valueOf("f-cidade")}, CEP ${valueOf("f-cep")}`,
    "",
    "Pets:",
    getPets()
      .map((p, i) =>
        [
          `Pet ${i + 1}`,
          p.nome && `Nome: ${p.nome}`,
          p.especie && `Espécie: ${p.especie}`,
          p.sexo && `Sexo: ${p.sexo}`,
          p.raca && `Raça: ${p.raca}`,
          p.idade && `Idade: ${p.idade}`,
          p.temperamento && `Temperamento: ${p.temperamento}`,
          p.tipo_atendimento && `Tipo de atendimento: ${p.tipo_atendimento}`,
          p.obs && `Motivo da consulta: ${p.obs}`,
        ]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n"),
    "",
    `Preferência de atendimento: ${getPreference()}`,
    `Data e horário: ${getDateText()}`,
    ...foraDoHorarioLines(),
    `Observações: ${valueOf("f-obs")}`,
  ];

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  window.open(url, "_blank", "noopener");
  showToast(
    "Seus dados foram preparados. Conclua o envio no WhatsApp para a solicitação chegar até nós. Se a aba do WhatsApp não abriu, libere pop-ups para este site ou use o botão de WhatsApp na seção de contato.",
  );
});

/* INICIALIZAÇÃO -------------------------------------------------------------- */
renderPets();
renderCalendar();
renderTimes();
setStep(1);
