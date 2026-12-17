/**
 * Cartes de masters partagées entre index.html (catalogue) et carte.html (carte des masters)
 * Expose window.MAINAPP.cards
 */
(function () {
  window.MAINAPP = window.MAINAPP || {};
  window.MAINAPP.cards = {};

  /**
   * Génère le code HTML d'une carte de Master conforme à la maquette Figma
   * @param {Object} master - Formation regroupée (vizDataPreprocessor.grouperParcoursParFormation) : une carte par formation,
   *                          tous ses parcours étant transmis à la page détail
   * @returns {string} Markup HTML de l'élément article
   */
  window.MAINAPP.cards.renderMasterCard = function (master) {
    var { network } = window.MAINAPP;
    var ifcs = master.ifcs || [master.ifc];
    var lienDetail = 'master.html?' + ifcs.map(function (ifc) { return 'ifc=' + encodeURIComponent(ifc); }).join('&');
    var badgeParcours = ifcs.length > 1
      ? `<span class="card-parcours-badge">${ifcs.length} parcours</span>`
      : '';
    var logoUrl = network.getLogoUrl(master.eta_uai);
    var logoImg = logoUrl
      ? `<img src="${logoUrl}" alt="Logo ${master.eta_nom}" class="card-logo-img card-logo-etab" width="334" height="138" loading="lazy">`
      : `<img src="assets/card-placeholder.svg" alt="" class="card-logo-img" width="334" height="138">`;
    return `
      <article class="master-card" data-ifc="${ifcs[0]}">
        <div class="card-logo-container">
          ${logoImg}
          ${badgeParcours}
        </div>
        <div class="card-mention-secteur">
          <div class="card-field">
            <span class="field-label">MENTION</span>
            <span class="field-value">${master.mention || "Intitulé de la mention"}</span>
          </div>
          <div class="card-field">
            <span class="field-label">SECTEUR DISCIPLINAIRE</span>
            <span class="field-value">${master.secteurDisciplinaire || "Nom du secteur disciplinaire"}</span>
          </div>
        </div>
        <div class="card-localisation-box">
          <div class="card-localisation-row">
            <div class="card-loc-field">
              <span class="field-label">ACADÉMIE</span>
              <span class="field-value">${master.acad || "Nom de l\u2019académie"}</span>
            </div>
            <div class="card-loc-field">
              <span class="field-label">VILLE</span>
              <span class="field-value">${master.ville || "Nom de la ville"}</span>
            </div>
            <div class="card-loc-field">
              <span class="field-label">RÉGION</span>
              <span class="field-value">${master.region || "Nom de la région"}</span>
            </div>
          </div>
        </div>
        <a href="${lienDetail}" class="btn-more">En savoir plus</a>
      </article>
    `;
  };
}());
