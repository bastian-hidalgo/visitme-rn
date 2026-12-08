"use strict";

const cases = {
  both: { reservation: true, parcels: true, label: "Con actividad" },
  reservation: { reservation: true, parcels: false, label: "Solo reserva" },
  parcels: { reservation: false, parcels: true, label: "Solo encomiendas" },
  empty: { reservation: false, parcels: false, label: "Sin reservas ni encomiendas" },
};

const dashboardConcepts = [
  { key: "arrival", name: "A casa", thesis: "La portada responde a lo que tienes pendiente.", render: arrival },
  { key: "plans", name: "Tu próximo plan", thesis: "La hora y el lugar comparten la misma escena.", render: plans },
  { key: "welcome", name: "Bienvenidas", thesis: "El departamento es el destino del pase.", render: welcome },
  { key: "neighbors", name: "Entre vecinos", thesis: "Cada fecha pertenece a su aviso.", render: neighbors },
];

const arrivalPalettes = [
  { key: "arrival porcelain", name: "Porcelana", thesis: "Blanco neutro y azul tinta.", render: arrival },
  { key: "arrival limestone", name: "Caliza", thesis: "Gris mineral cálido y verde pizarra.", render: arrival },
  { key: "arrival mist", name: "Bruma azul", thesis: "Azul tenue y acentos cobalto.", render: arrival },
  { key: "arrival ink", name: "Tinta", thesis: "Azul noche y controles claros.", render: arrival },
];

const concepts = document.body.dataset.collection === "arrival" ? arrivalPalettes : dashboardConcepts;

const showcase = document.querySelector("#propuestas");
const dialog = document.querySelector("#detail");
const noticeInput = document.querySelector("#notice");
const artworkInput = document.querySelector("#artwork");
let detailTrigger;
let scenario = cases.both;

function button(action, label, iconName, className = "") {
  return `<button type="button" class="action ${className}" data-action="${action}">${icon(iconName)}<span>${label}</span></button>`;
}

function directActions() {
  return `<div class="quick-actions">${button("invite", "Invitar visita", "qr", "primary")}${button("spaces", "Reservar espacio", "calendar")}</div>`;
}

function row({ action, symbol, title, subtitle }) {
  return `<button type="button" class="row" data-action="${action}">
    <span class="row-symbol">${icon(symbol)}</span>
    <span class="row-copy"><strong>${title}</strong><small>${subtitle}</small></span>
    <span class="row-arrow">${icon("chevron")}</span>
  </button>`;
}

function reservationRow() {
  return row({ action: "reservation", symbol: "calendar", title: "Quincho Terraza", subtitle: "Hoy · 19:00 a 21:00" });
}

function parcelRow(subtitle = "En conserjería") {
  return row({ action: "parcels", symbol: "box", title: "2 encomiendas por retirar", subtitle });
}

function quietLine(symbol, text) {
  return `<div class="quiet-line">${icon(symbol)}<span>${text}</span></div>`;
}

function noticeRow() {
  return row({ action: "notice", symbol: "bell", title: "Mantención del ascensor", subtitle: "Mañana · Torre A" });
}

function openItems({ reservation, parcels }) {
  return `${parcels ? parcelRow() : ""}
    ${reservation ? reservationRow() : ""}
    ${!reservation && !parcels ? quietLine("check", "Sin reservas próximas ni encomiendas por retirar.") : ""}`;
}

function arrival({ reservation, parcels }) {
  const scene = parcels
    ? `<button type="button" class="arrival-scene art-panel" data-action="parcels" aria-label="Ver 2 encomiendas por retirar">
        <span class="arrival-copy"><span class="scene-label">En conserjería</span><strong class="scene-number">2</strong><span class="scene-title">encomiendas<br>por retirar</span><span class="scene-link">Ver entregas ${icon("arrow")}</span></span>
      </button>`
    : reservation
      ? `<button type="button" class="arrival-scene art-panel" data-action="reservation">
          <span class="arrival-copy"><span class="scene-label">Próxima reserva</span><strong class="scene-number scene-time">19:00</strong><span class="scene-title">Quincho<br>Terraza</span><span class="scene-link">Ver reserva ${icon("arrow")}</span></span>
        </button>`
      : `<div class="arrival-scene art-panel">
          <div class="arrival-copy arrival-clear"><span class="scene-status">${icon("check")}</span><strong class="scene-title">Al día en tu<br>departamento</strong><p>Sin reservas próximas ni encomiendas por retirar.</p></div>
        </div>`;

  return `<div class="identity-heading"><h3>Hola, Sofía<span>.</span></h3><p>Miércoles 18 de noviembre</p></div>
    ${scene}
    ${directActions()}
    ${reservation && parcels ? `<section class="scene-secondary"><h4>Tu próxima reserva</h4>${reservationRow()}</section>` : ""}
    ${noticeInput.checked ? `<div class="scene-notice">${noticeRow()}</div>` : ""}`;
}

function plans({ reservation, parcels }) {
  const days = [["Lu", 16], ["Ma", 17], ["Mi", 18], ["Ju", 19], ["Vi", 20]];
  return `<div class="identity-heading"><h3>Tu agenda</h3><p>Noviembre de 2026</p></div>
    <div class="plan-dates" aria-label="Del lunes 16 al viernes 20 de noviembre">
      ${days.map(([day, date]) => `<div ${date === 18 ? 'aria-current="date"' : ""}><small>${day}</small><b>${date}</b></div>`).join("")}
    </div>
    ${reservation ? `<button type="button" class="plan-scene art-panel" data-action="reservation">
      <span class="plan-copy"><span class="scene-label">Hoy · Confirmada</span><strong class="scene-number scene-time">19:00</strong><span class="scene-title">Quincho<br>Terraza</span><span class="scene-link">Hasta las 21:00 ${icon("arrow")}</span></span>
    </button>` : `<div class="plan-scene art-panel">
      <div class="plan-copy plan-clear"><span class="scene-status">${icon("calendar")}</span><strong class="scene-title">Sin reservas<br>próximas</strong>${button("spaces", "Ver espacios", "arrow", "scene-action")}</div>
    </div>`}
    <section class="scene-secondary plan-secondary">
      <h4>En conserjería</h4>
      ${parcels ? parcelRow("Última entrega · 14:20") : quietLine("box", "Sin encomiendas por retirar")}
    </section>
    ${reservation ? directActions() : `<div class="plan-invite">${button("invite", "Invitar visita", "qr", "primary")}</div>`}
    ${noticeInput.checked ? `<div class="scene-notice">${noticeRow()}</div>` : ""}`;
}

function welcome(state) {
  return `<div class="gate-scene art-panel">
    <div class="gate-copy">
      <h3>¿Viene<br>alguien?</h3>
      <div class="gate-ticket"><span>Pase de visita</span><strong>Depto 402</strong><small>Validación en conserjería</small></div>
      ${button("invite", "Invitar visita", "qr", "primary")}
    </div>
  </div>
  <section class="gate-personal scene-secondary">
    <h4>Tu departamento</h4>
    ${openItems(state)}
    ${button("spaces", "Reservar espacio", "arrow", "inline-action")}
  </section>
  ${noticeInput.checked ? `<div class="scene-notice">${noticeRow()}</div>` : ""}`;
}

function neighbors(state) {
  return `<div class="identity-heading"><h3>Entre vecinos</h3><p>Comunidad Moderna</p></div>
    ${noticeInput.checked ? `<button type="button" class="notice-scene art-panel" data-action="notice">
      <span class="notice-copy"><span class="scene-label">Administración<br>Torre A</span><strong class="scene-title">Mantención del ascensor</strong><span class="scene-link">10:00 a 12:00 ${icon("arrow")}</span></span>
      <span class="notice-date" aria-label="Jueves 19 de noviembre"><b>19</b><small>NOV</small></span>
    </button>` : `<div class="notice-scene notice-clear art-panel"><div class="notice-copy"><span class="scene-status">${icon("bell")}</span><strong class="scene-title">Sin avisos vigentes</strong></div></div>`}
    <section class="scene-secondary neighbors-secondary">
      <h4>Tu departamento</h4>
      ${openItems(state)}
    </section>
    ${directActions()}`;
}

function renderPhone(concept) {
  const { key, name, thesis, render } = concept;
  const tabs = [["home", "Inicio", ""], ["calendar", "Reservas", "reservations"], ["box", "Encomiendas", "parcels"], ["users", "Visitas", "visits"]];
  const headingId = `${key.replaceAll(" ", "-")}-title`;
  return `<article class="concept ${key}" aria-labelledby="${headingId}">
    <header class="concept-heading"><h2 id="${headingId}">${name}</h2><p>${thesis}</p></header>
    <div class="phone">
      <div class="status" aria-hidden="true"><b>16:42</b><span>${icon("signal")}${icon("wifi")}${icon("battery")}</span></div>
      <header class="unit-bar">
        <button type="button" class="unit" data-action="unit" aria-label="Comunidad Moderna, Depto 402. Ver unidad">
          <span class="unit-symbol" aria-hidden="true"><span class="brand-lock"></span></span>
          <span class="unit-copy"><strong>Depto 402</strong><small>Comunidad Moderna</small></span>
          ${icon("down")}
        </button>
        <button type="button" class="chat" data-action="chat" aria-label="Abrir chat de conserjería">${icon("chat")}</button>
      </header>
      <div class="screen-body">${render(scenario)}</div>
      <nav class="phone-nav" aria-label="Navegación de ${name}">
        ${tabs.map(([symbol, label, action]) => action
          ? `<button type="button" data-action="${action}">${icon(symbol)}<span>${label}</span></button>`
          : `<span class="selected-tab" aria-current="page">${icon(symbol)}<span>${label}</span></span>`).join("")}
      </nav>
      <div class="home-indicator" aria-hidden="true"></div>
    </div>
  </article>`;
}

function renderBoard() {
  showcase.innerHTML = concepts.map(renderPhone).join("");
  document.querySelector("#announcement").textContent =
    `${scenario.label}. ${noticeInput.checked ? "Aviso visible" : "Sin aviso"} en las cuatro propuestas.`;
}

const details = {
  unit: () => ["Departamento activo", "<p>Depto 402 · Comunidad Moderna</p>"],
  chat: () => ["Conserjería", "<p>Desde este acceso se abre la conversación con conserjería para tu unidad.</p>"],
  invite: () => ["Invitar visita", "<p>En Visitme, creas una invitación para el Depto 402 y compartes el QR con tu visita. Conserjería lo valida al llegar.</p>"],
  visits: () => ["Visitas", "<p>Consulta las invitaciones de tu unidad o crea una nueva.</p>"],
  spaces: () => ["Espacios comunes", "<p><strong>Quincho Terraza</strong></p><p>El flujo de reservas permite consultar fechas y horarios del espacio.</p>"],
  reservations: () => ["Reservas", scenario.reservation ? "<p><strong>Quincho Terraza</strong></p><p>Hoy · 19:00 a 21:00 · Confirmada</p>" : "<p>Sin reservas próximas.</p>"],
  reservation: () => ["Quincho Terraza", "<p>Miércoles 18 de noviembre · 19:00 a 21:00</p><p>Reserva confirmada · Depto 402</p>"],
  parcels: () => ["Encomiendas", scenario.parcels
    ? "<p>2 por retirar en conserjería.</p><ul><li>Paquete Mercado Libre · Recibido hoy a las 14:20</li><li>Sobre Blue Express · Recibido ayer a las 18:05</li></ul>"
    : "<p>Sin encomiendas por retirar en conserjería.</p>"],
  notice: () => ["Mantención del ascensor principal", "<p>Jueves 19 de noviembre · 10:00 a 12:00</p><p>El ascensor principal de la Torre A estará fuera de servicio durante la mantención.</p>"],
};

document.querySelectorAll('[name="activity"]').forEach((input) => {
  input.addEventListener("change", () => {
    scenario = cases[input.value];
    renderBoard();
  });
});
noticeInput.addEventListener("change", renderBoard);
function updateArtwork() {
  showcase.classList.toggle("show-art", artworkInput.checked);
}
artworkInput.addEventListener("change", updateArtwork);
updateArtwork();

dialog.setAttribute("aria-labelledby", "detail-title");
dialog.querySelector(".close").innerHTML = icon("close");
function closeDetail() {
  dialog.close();
  detailTrigger?.focus();
  detailTrigger = null;
}

dialog.querySelector(".close").addEventListener("click", closeDetail);
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDetail();
});
showcase.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) return;
  const [title, body] = details[trigger.dataset.action]();
  detailTrigger = trigger;
  document.querySelector("#detail-title").textContent = title;
  document.querySelector("#detail-body").innerHTML = body;
  dialog.showModal();
});

renderBoard();

const iconLabels = [
  ["home", "Inicio"], ["qr", "Invitar con QR"], ["users", "Visitas"],
  ["calendar", "Reservas"], ["box", "Encomiendas"], ["bell", "Avisos"], ["chat", "Conserjería"],
];
document.querySelector("#icon-samples").innerHTML = iconLabels.map(([name, label]) =>
  `<li><span>${icon(name)}</span>${label}</li>`).join("");
