/**
 * master.js : point d'entrée de la page master.html (détails d'une formation).
 * Lit l'identifiant IFC dans l'URL (master.html?ifc=...), charge la formation et ses statistiques de candidatures
 * via MAINAPP.network, les met en forme via MAINAPP.vizDataPreprocessor et affiche l'histogramme via MAINAPP.viz.
 * Composant : Orchestrator (page détail)
 */

// garantie de ne pas polluer l'espace de noms de notre environnement javascript par l'encapsulation de tout notre script dans l'exécution d'une fonction anonyme
(function () {

  /**
   * Remplit le texte d'un élément par son id (textContent : aucune injection HTML possible)
   * @param {string} id - id de l'élément
   * @param {string} texte - texte à afficher
   */
  function setText(id, texte) {
    var el = document.getElementById(id);
    if (el) {
      el.textContent = texte;
    }
  }

  /**
   * Affiche un message d'état (erreur, formation introuvable...) à la place du contenu
   * @param {string} message
   */
  function afficherMessage(message) {
    var statusEl = document.getElementById('master-status');
    var contentEl = document.getElementById('master-content');
    if (contentEl) contentEl.hidden = true;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.innerHTML = '';
      var p = document.createElement('p');
      p.textContent = message;
      var lien = document.createElement('a');
      lien.href = 'index.html#catalogue';
      lien.className = 'btn-all-masters master-status-btn';
      lien.textContent = 'Revenir au catalogue';
      statusEl.appendChild(p);
      statusEl.appendChild(lien);
    }
  }

  /**
   * Affiche le logo de l'établissement, ou le bloc "logo" de la maquette si l'image est indisponible
   * @param {Object} formation - formation normalisée
   */
  function afficherLogo(formation) {
    var { network } = window.MAINAPP;
    var img = document.getElementById('master-logo-img');
    var fallback = document.getElementById('master-logo-fallback');
    var url = network.getLogoUrl(formation.eta_uai);
    if (!img || !url) return;

    img.alt = 'Logo ' + formation.eta_nom;
    img.addEventListener('load', function () {
      img.hidden = false;
      if (fallback) fallback.hidden = true;
    });
    img.addEventListener('error', function () {
      img.hidden = true;
      if (fallback) fallback.hidden = false;
    });
    img.src = url;
  }

  // Parcours de la formation affichée et réponse brute des candidatures de tous ses parcours (general + experience)
  var PARCOURS = [];
  var STATS_PAR_PARCOURS = null;

  /**
   * Remplit l'en-tête et les informations communes à tous les parcours
   * @param {Object} formation - formation regroupée (vizDataPreprocessor.grouperParcoursParFormation)
   */
  function afficherFormation(formation) {
    document.title = formation.mention + ' — M2Droit';

    setText('master-title', formation.mention);
    setText('master-subtitle', [formation.eta_nom, formation.ville, formation.acad, formation.region].join(', '));

    setText('badge-alternance', formation.alternance ? 'Oui' : 'Non');
    setText('badge-prix', formation.prix_annee);

    setText('info-etablissement', formation.eta_nom);
    setText('info-mention', formation.mention);
    setText('info-secteur', formation.secteurDisciplinaire);
    setText('info-uai', formation.eta_uai || 'Non renseigné');

    afficherLogo(formation);
    initChoixParcours(formation.parcoursListe);

    document.getElementById('master-status').hidden = true;
    document.getElementById('master-content').hidden = false;
  }

  /**
   * Prépare le sélecteur de parcours (affiché seulement s'il y a plusieurs parcours)
   * @param {Array<{ifc: string, parcours: string}>} parcoursListe
   */
  function initChoixParcours(parcoursListe) {
    PARCOURS = parcoursListe;
    var bloc = document.getElementById('parcours-choix');
    var select = document.getElementById('parcours-select');
    var resume = document.getElementById('parcours-resume');

    if (select && parcoursListe.length > 1) {
      var tous = document.createElement('option');
      tous.value = '';
      tous.textContent = 'Tous les parcours (' + parcoursListe.length + ')';
      select.appendChild(tous);
      parcoursListe.forEach(function (p) {
        var option = document.createElement('option');
        option.value = p.ifc;
        option.textContent = p.parcours;
        select.appendChild(option);
      });
      select.addEventListener('change', function () {
        afficherParcours(select.value);
      });
      setText('parcours-resume', 'Cette formation propose ' + parcoursListe.length + ' parcours.');
      if (bloc) bloc.hidden = false;
    } else if (resume) {
      resume.textContent = '';
    }

    afficherParcours(parcoursListe.length === 1 ? parcoursListe[0].ifc : '');
  }

  /**
   * Met à jour les informations et l'histogramme pour un parcours, ou pour l'ensemble des parcours
   * @param {string} ifc - IFC du parcours choisi, ou '' pour tous les parcours
   */
  function afficherParcours(ifc) {
    var choisi = PARCOURS.find(function (p) { return p.ifc === ifc; });
    if (choisi) {
      setText('info-parcours', choisi.parcours);
      setText('info-ifc', choisi.ifc);
    } else {
      setText('info-parcours', PARCOURS.length + ' parcours (voir la liste ci-dessus)');
      setText('info-ifc', PARCOURS.map(function (p) { return p.ifc; }).join(', '));
    }
    afficherHistogramme(ifc);
  }

  /**
   * Affiche un message à la place de l'amphithéâtre
   * @param {string} texte
   */
  function messageGraphique(texte) {
    var chartEl = document.getElementById('master-chart');
    var captionEl = document.getElementById('master-chart-caption');
    var filiereBloc = document.getElementById('filiere-choix');
    if (!chartEl) return;
    chartEl.replaceChildren();
    var p = document.createElement('p');
    p.className = 'master-chart-message';
    p.textContent = texte;
    chartEl.appendChild(p);
    if (captionEl) captionEl.textContent = '';
    if (filiereBloc) filiereBloc.hidden = true;
  }

  // Données de l'amphithéâtre pour le parcours affiché, et formation précédente choisie
  var AMPHI_DATA = null;
  var FILIERE_CHOISIE = 'toutes';

  /**
   * Prépare l'amphithéâtre d'un parcours, ou de l'ensemble des parcours
   * (rien tant que les statistiques ne sont pas chargées)
   * @param {string} ifc - IFC du parcours, ou '' pour tous les parcours
   */
  function afficherHistogramme(ifc) {
    var { vizDataPreprocessor, viz } = window.MAINAPP;
    var chartEl = document.getElementById('master-chart');
    var select = document.getElementById('filiere-select');
    if (!chartEl || !STATS_PAR_PARCOURS) return;

    AMPHI_DATA = vizDataPreprocessor.prepareDataForAmphitheatre(STATS_PAR_PARCOURS, ifc ? [ifc] : null);
    if (!AMPHI_DATA) {
      messageGraphique(ifc
        ? 'Aucune statistique de candidature disponible pour ce parcours.'
        : 'Aucune statistique de candidature disponible pour cette formation.');
      return;
    }

    // Liste des formations précédentes ayant des candidats (on garde le choix s'il existe encore)
    if (select) {
      select.replaceChildren();
      AMPHI_DATA.filieres.forEach(function (f) {
        var option = document.createElement('option');
        option.value = f.cle;
        option.textContent = f.libelle + ' (' + f.nb.toLocaleString('fr-FR') + ' candidats)';
        select.appendChild(option);
      });
      if (!AMPHI_DATA.filieres.some(function (f) { return f.cle === FILIERE_CHOISIE; })) {
        FILIERE_CHOISIE = 'toutes';
      }
      select.value = FILIERE_CHOISIE;
      document.getElementById('filiere-choix').hidden = false;
    }

    if (!chartEl.querySelector('canvas')) {
      viz.createAmphitheatre(chartEl);
    }
    afficherFiliere();
  }

  /**
   * Redessine l'amphithéâtre et met à jour la légende pour la formation précédente choisie
   */
  function afficherFiliere() {
    var { viz } = window.MAINAPP;
    if (!AMPHI_DATA) return;
    var filiere = AMPHI_DATA.filieres.find(function (f) { return f.cle === FILIERE_CHOISIE; }) || AMPHI_DATA.filieres[0];

    viz.updateAmphitheatre(filiere);

    var pastille = document.getElementById('amphi-pastille');
    if (pastille) pastille.style.backgroundColor = viz.couleurPourTaux(filiere.taux);
    setText('amphi-taux', filiere.taux + ' %');
    setText('amphi-resume', 'Sur 100 candidats, ' + filiere.taux + ' reçoivent une proposition d’admission.');

    var legende = 'Données Mon Master, campagne ' + AMPHI_DATA.annee + ' : '
      + filiere.prop.toLocaleString('fr-FR') + ' propositions pour '
      + filiere.nb.toLocaleString('fr-FR') + ' candidats, ramenées à 100 places.';
    if (filiere.nb < 20) {
      legende += ' Attention : effectif faible, taux peu représentatif.';
    }
    if (PARCOURS.length > 1 && !document.getElementById('parcours-select').value) {
      legende += ' Total des ' + PARCOURS.length + ' parcours (une même personne peut candidater à plusieurs parcours).';
    }
    setText('master-chart-caption', legende);
  }

  /**
   * Charge en une requête les candidatures (chiffres globaux et par formation précédente) de tous les parcours
   * @param {Array<string>} ifcs - IFC des parcours de la formation
   */
  function chargerStatistiques(ifcs) {
    var { network } = window.MAINAPP;
    var select = document.getElementById('parcours-select');
    var filiereSelect = document.getElementById('filiere-select');

    if (filiereSelect) {
      filiereSelect.addEventListener('change', function () {
        FILIERE_CHOISIE = filiereSelect.value;
        afficherFiliere();
      });
    }

    network.loadCandidaturesDetailleesByIfcs(ifcs)
      .then(function (reponse) {
        STATS_PAR_PARCOURS = reponse;
        afficherHistogramme(select && PARCOURS.length > 1 ? select.value : (PARCOURS[0] ? PARCOURS[0].ifc : ''));
      })
      .catch(function (err) {
        console.error('[M2Droit] Erreur chargement statistiques :', err);
        messageGraphique('Statistiques indisponibles pour le moment.');
      });
  }

  /**
   * Gère le lien "Retour aux résultats" : revient à la page précédente si elle est le catalogue,
   * pour retrouver la liste et la position de défilement telles que l'utilisateur les a laissées.
   */
  function initRetour() {
    var backLink = document.getElementById('back-link');
    if (!backLink) return;
    backLink.addEventListener('click', function (e) {
      var vientDuCatalogue = document.referrer
        && new URL(document.referrer).origin === window.location.origin
        && /(\/|index\.html|carte\.html)$/.test(new URL(document.referrer).pathname);
      if (vientDuCatalogue && window.history.length > 1) {
        e.preventDefault();
        window.history.back();
      }
    });
  }

  /**
   * Ouverture / fermeture de la modal RGPD (même comportement que sur l'accueil)
   */
  function initRgpd() {
    var rgpdLink = document.getElementById('rgpd-link');
    var rgpdModal = document.getElementById('rgpd-modal');
    var rgpdCloseBtn = document.getElementById('rgpd-close-btn');
    if (!rgpdLink || !rgpdModal) return;

    rgpdLink.addEventListener('click', function (e) {
      e.preventDefault();
      rgpdModal.classList.add('active');
    });
    if (rgpdCloseBtn) {
      rgpdCloseBtn.addEventListener('click', function () {
        rgpdModal.classList.remove('active');
      });
    }
    rgpdModal.addEventListener('click', function (e) {
      if (e.target === rgpdModal) rgpdModal.classList.remove('active');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') rgpdModal.classList.remove('active');
    });
  }

  /**
   * Fonction main() de la page détail.
   * L'URL contient un paramètre "ifc" par parcours de la formation (master.html?ifc=A&ifc=B...),
   * transmis par la carte du catalogue ; un seul IFC reste accepté (lien direct vers un parcours).
   */
  function main() {
    var { network, vizDataPreprocessor } = window.MAINAPP;

    initRetour();
    initRgpd();

    var ifcs = Array.from(new Set(
      new URLSearchParams(window.location.search).getAll('ifc')
        .flatMap(function (v) { return v.split(','); })
        .map(function (v) { return v.trim(); })
        .filter(Boolean)
    ));
    if (ifcs.length === 0) {
      afficherMessage('Aucune formation n\u2019a été sélectionnée.');
      return;
    }

    // Charger tous les parcours en parallèle (un parcours introuvable est ignoré)
    Promise.all(ifcs.map(function (ifc) { return network.loadFormationByIfc(ifc); }))
      .then(function (rawFormations) {
        var formations = rawFormations
          .map(function (raw) { return vizDataPreprocessor.formatFormationItem(raw); })
          .filter(function (f) { return f && f.ifc; });
        var groupes = vizDataPreprocessor.grouperParcoursParFormation(formations);
        if (groupes.length === 0) {
          afficherMessage('Cette formation est introuvable.');
          return;
        }
        // Tous les parcours d'une carte appartiennent à la même formation : on affiche le premier groupe
        var formation = groupes[0];
        afficherFormation(formation);
        chargerStatistiques(formation.ifcs);
      })
      .catch(function (err) {
        console.error('[M2Droit] Erreur chargement formation :', err);
        afficherMessage('Erreur lors du chargement de la formation. Vérifiez votre connexion et rechargez la page.');
      });
  }

  document.addEventListener('DOMContentLoaded', main);

}());
