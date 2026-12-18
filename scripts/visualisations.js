/**
 * visualisations.js : script chargé de fournir toutes les fonctions de base de manipulation des visualisations. 
 */

// garantie de ne pas polluer l'espace de noms de notre environnement javascript par  l'encapsulation de tout notre script dans l'exécution d'une fonction anonyme
(function () {
  /*
  Comme notre code-source est séparé en différents fichiers, nous rassemblons toutes nos fonctions ou autres données qui doivent être accessibles d'un script à l'autre
  dans une structure (un objet) global nommé MAINAPP. Dans chaque script, nous la créeons si elle n'existe pas, puis nous y déclarerons nos fonctions 
  */
  if (!window.MAINAPP) {
    // Création de MAINAPP
    window.MAINAPP = {};
  }
  // Creation dans MAINAPP de l'objet dédié à la gestion des visualisations
  window.MAINAPP.viz = {};

  /*
  Fonctions et données "privées" : on ne les exporte pas dans MAINAPP, elles n'ont pas pour vocations d'être appellées depuis d'autres script
  */

  /*
   * Amphithéâtre des taux d'accès (page master.html) : 100 places, colorées en bordeaux
   * pour les candidats ayant reçu une proposition d'admission, en taupe sinon.
   */
  const CHARTE_AMPHI = {
    primaire: '#38201a',
    fondClair: '#ede8e3',
    boisBureau: '#8c6239',
    nonAdmis: '#a5978b'
  };
  const AMPHI = { canvas: null, tooltip: null, places: [], filiere: null };

  // Nuances de bordeaux selon le taux d'accès (plus foncé = plus sélectif)
  function couleurPourTaux(taux) {
    if (taux < 25) return '#4a0000';
    if (taux < 50) return '#790101';
    if (taux < 75) return '#9e1414';
    return '#bd2828';
  }

  function dessinerAmphitheatre() {
    const { canvas } = AMPHI;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const filiere = AMPHI.filiere;
    ctx.clearRect(0, 0, w, h);
    AMPHI.places = [];

    // Salle : sol, mur du fond, mur gauche, tableau, panneaux bois, fenêtres, escaliers
    ctx.fillStyle = CHARTE_AMPHI.primaire;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = CHARTE_AMPHI.fondClair;
    ctx.fillRect(100, 40, 800, 520);
    ctx.fillStyle = '#8f8175';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(100, 40); ctx.lineTo(100, 560); ctx.lineTo(0, h); ctx.fill();
    ctx.fillStyle = '#241410';
    ctx.strokeStyle = CHARTE_AMPHI.primaire;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(15, 200); ctx.lineTo(85, 210); ctx.lineTo(85, 420); ctx.lineTo(15, 450); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6e472b';
    ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(900, 40); ctx.lineTo(900, 560); ctx.lineTo(w, h); ctx.fill();
    ctx.fillStyle = '#dfd8d2';
    for (let i = 0; i < 4; i++) ctx.fillRect(20 + i * 18, 40 + i * 3, 12, 100);
    ctx.fillStyle = CHARTE_AMPHI.primaire;
    ctx.fillRect(110, 60, 30, 500);
    ctx.fillRect(860, 60, 30, 500);

    // 10 rangées de 10 places ; les places "admises" se remplissent depuis le premier rang
    const rangees = 10;
    const placesParRangee = 10;
    const nbAdmis = filiere ? filiere.taux : 0;
    const couleur = couleurPourTaux(nbAdmis);

    for (let r = rangees - 1; r >= 0; r--) {   // du fond vers l'avant (superposition correcte)
      const progression = r / rangees;
      const y = 520 - progression * 420;
      const echelle = 1 - progression * 0.45;
      const largeur = 650 * echelle;
      const debutX = (w - largeur) / 2;

      ctx.fillStyle = CHARTE_AMPHI.boisBureau;
      ctx.fillRect(debutX, y, largeur, 8 * echelle);

      const ecart = largeur / placesParRangee;
      for (let p = 0; p < placesParRangee; p++) {
        const numero = r * placesParRangee + p + 1;   // 1 à 100, premier rang = 1 à 10
        const admis = numero <= nbAdmis;
        const x = debutX + p * ecart + ecart / 2;
        const rayon = 9 * echelle;
        const yTete = y - 8 * echelle;

        ctx.fillStyle = admis ? couleur : CHARTE_AMPHI.nonAdmis;
        ctx.beginPath(); ctx.arc(x, yTete + 11 * echelle, rayon * 1.3, Math.PI, 0, false); ctx.fill();
        ctx.beginPath(); ctx.arc(x, yTete, rayon, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = admis ? CHARTE_AMPHI.primaire : 'rgba(56, 32, 26, 0.35)';
        ctx.lineWidth = admis ? 1.2 : 0.8;
        ctx.stroke();

        AMPHI.places.push({ x, y: yTete, rayon: rayon * 1.8, numero, admis });
      }
    }

    // Rampe de projecteurs
    ctx.fillStyle = CHARTE_AMPHI.primaire;
    for (let i = 0; i < 6; i++) ctx.fillRect(200 + i * 120, 10, 15, 20);
  }

  function gererSurvolAmphitheatre(e) {
    const { canvas, tooltip, filiere } = AMPHI;
    if (!filiere) return;
    const rect = canvas.getBoundingClientRect();
    const sourisX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const sourisY = (e.clientY - rect.top) * (canvas.height / rect.height);
    const place = AMPHI.places.find((pl) => Math.hypot(sourisX - pl.x, sourisY - pl.y) < pl.rayon);

    if (!place) {
      tooltip.hidden = true;
      return;
    }
    tooltip.replaceChildren();
    const titre = document.createElement('strong');
    titre.textContent = filiere.libelle;
    const statut = document.createElement('span');
    statut.className = place.admis ? 'amphi-tooltip-admis' : 'amphi-tooltip-non';
    statut.textContent = place.admis ? 'Proposition d’admission' : 'Pas de proposition';
    tooltip.append(titre, document.createElement('br'),
      `Taux d’accès : ${filiere.taux} %`, document.createElement('br'),
      statut, ` (place ${place.numero}/100)`);
    tooltip.style.left = `${e.clientX - rect.left + 15}px`;
    tooltip.style.top = `${e.clientY - rect.top - 15}px`;
    tooltip.hidden = false;
  }

  /**
   * Crée l'amphithéâtre (canvas + infobulle) dans un conteneur
   * @param {HTMLElement} conteneur - élément qui reçoit le canvas (positionné en relative par le CSS)
   */
  window.MAINAPP.viz.createAmphitheatre = function (conteneur) {
    conteneur.replaceChildren();
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 700;
    canvas.className = 'amphi-canvas';
    canvas.setAttribute('role', 'img');
    const tooltip = document.createElement('div');
    tooltip.className = 'amphi-tooltip';
    tooltip.hidden = true;
    conteneur.append(canvas, tooltip);

    AMPHI.canvas = canvas;
    AMPHI.tooltip = tooltip;
    canvas.addEventListener('mousemove', gererSurvolAmphitheatre);
    canvas.addEventListener('mouseleave', () => { tooltip.hidden = true; });
    dessinerAmphitheatre();
  };

  /**
   * Redessine l'amphithéâtre pour une formation précédente
   * @param {Object} filiere - { libelle, taux, nb, prop } (vizDataPreprocessor.prepareDataForAmphitheatre)
   */
  window.MAINAPP.viz.updateAmphitheatre = function (filiere) {
    if (!AMPHI.canvas) return;
    AMPHI.filiere = filiere;
    AMPHI.canvas.setAttribute('aria-label',
      `Amphithéâtre de 100 places : ${filiere.taux} reçoivent une proposition d'admission (${filiere.libelle}).`);
    AMPHI.tooltip.hidden = true;
    dessinerAmphitheatre();
  };

  /**
   * Couleur bordeaux associée à un taux d'accès (pour la pastille de légende)
   * @param {number} taux
   * @returns {string}
   */
  window.MAINAPP.viz.couleurPourTaux = couleurPourTaux;

  /**
   * Crée le diagramme en anneau de la typologie des masters par taille de promo (page d'accueil)
   * @param {HTMLElement} chartDom - conteneur du graphique
   * @param {Object} data - résultat de vizDataPreprocessor.prepareDataForTypologiePromos()
   */
  window.MAINAPP.viz.createTypologiePromos = function (chartDom, data) {
    const existant = echarts.getInstanceByDom(chartDom);
    if (existant) existant.dispose();
    const chart = echarts.init(chartDom);
    const nf = new Intl.NumberFormat('fr-FR');
    // Une teinte (bordeaux), du plus foncé (grandes promos) au plus clair (petites promos)
    const couleurs = { grande: '#4a0000', moyenne: '#790101', petite: '#c9877f' };

    chart.setOption({
      textStyle: { fontFamily: "Utendo, -apple-system, 'Segoe UI', Roboto, sans-serif", color: '#38201a' },
      tooltip: {
        trigger: 'item',
        backgroundColor: '#ffffff',
        borderColor: '#a5978b',
        textStyle: { color: '#38201a' },
        formatter: (p) => `${p.name}<br><strong>${nf.format(p.value)} formations</strong> (${p.percent.toLocaleString('fr-FR')} %)`
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        textStyle: { color: '#38201a', fontSize: 14 }
      },
      title: {
        text: nf.format(data.total),
        subtext: 'formations',
        left: 'center',
        textStyle: { fontFamily: "'Stretch Pro', 'Arial Black', sans-serif", fontSize: 28, fontWeight: 'normal', color: '#38201a' },
        subtextStyle: { fontSize: 14, color: '#695a50' }
      },
      series: [{
        name: 'Taille de promo',
        type: 'pie',
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: 10, borderColor: '#ffffff', borderWidth: 2 },
        label: {
          show: true,
          position: 'outside',
          color: '#38201a',
          fontSize: 14,
          formatter: (p) => `${nf.format(p.value)} (${Math.round(p.percent)} %)`
        },
        labelLine: { show: true, lineStyle: { color: '#a5978b' } },
        emphasis: { scale: true, scaleSize: 6 },
        data: data.categories.map((c) => ({
          value: c.nb,
          name: c.libelle,
          itemStyle: { color: couleurs[c.cle] }
        }))
      }]
    });

    // Disposition adaptée à la largeur : anneau plus petit et remonté sur mobile pour laisser la place
    // aux étiquettes extérieures et à la légende (sur plusieurs lignes)
    const adapterDisposition = () => {
      const etroit = chartDom.clientWidth < 600;
      chart.setOption({
        title: { top: etroit ? '27%' : '36%' },
        series: [{
          radius: etroit ? ['32%', '52%'] : ['45%', '72%'],
          center: ['50%', etroit ? '35%' : '44%']
        }],
        legend: { orient: etroit ? 'vertical' : 'horizontal' }
      });
      chart.resize();
    };
    adapterDisposition();
    window.addEventListener('resize', adapterDisposition);
    return chart;
  };

  /**
   * Crée le diagramme en barres horizontales des parcours les plus demandés (page d'accueil)
   * @param {HTMLElement} chartDom - conteneur du graphique
   * @param {Array<Object>} parcours - résultat de vizDataPreprocessor.prepareDataForTopParcours(), du plus demandé au moins demandé
   */
  window.MAINAPP.viz.createTopParcours = function (chartDom, parcours) {
    const existant = echarts.getInstanceByDom(chartDom);
    if (existant) existant.dispose();
    const chart = echarts.init(chartDom);
    const nf = new Intl.NumberFormat('fr-FR');
    // Intitulé raccourci pour l'axe ; l'intitulé complet est dans l'infobulle
    const raccourcir = (texte, max) => (texte.length > max ? `${texte.slice(0, max - 1).trim()}…` : texte);

    chart.setOption({
      textStyle: { fontFamily: "Utendo, -apple-system, 'Segoe UI', Roboto, sans-serif", color: '#38201a' },
      grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'item',
        backgroundColor: '#ffffff',
        borderColor: '#a5978b',
        textStyle: { color: '#38201a' },
        extraCssText: 'max-width: 320px; white-space: normal;',
        formatter: (p) => {
          const d = parcours[p.dataIndex];
          return `<strong>${d.parcours}</strong><br>${d.etablissement} (${d.ville})<br>`
            + `${nf.format(d.candidats)} candidats pour ${nf.format(d.places)} places`;
        }
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#ede8e3' } },
        axisLabel: { color: '#695a50', formatter: (v) => nf.format(v) }
      },
      yAxis: {
        type: 'category',
        inverse: true,   // le plus demandé en haut
        data: parcours.map((d) => d.parcours),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#a5978b' } },
        axisLabel: {
          color: '#38201a',
          fontSize: 12,
          formatter: (v) => raccourcir(v, chartDom.clientWidth < 450 ? 20 : 30)
        }
      },
      series: [{
        type: 'bar',
        data: parcours.map((d) => d.candidats),
        barMaxWidth: 22,
        itemStyle: { color: '#790101', borderRadius: [0, 4, 4, 0] },
        emphasis: { itemStyle: { color: '#4a0000' } },
        label: {
          show: true,
          position: 'right',
          color: '#38201a',
          fontSize: 12,
          formatter: (p) => nf.format(p.value)
        }
      }]
    });

    window.addEventListener('resize', () => chart.resize());
    return chart;
  };

  /**
   * Crée la carte des masters (carte.html) sur le modèle de la démo du cours :
   * fond de carte des régions enregistré avec echarts.registerMap (outre-mer replacé à gauche de la métropole),
   * puis une série "scatter" de pointeurs (image assets/images/marker.png), un par ville
   * (pas d'"effectScatter" comme dans la démo : son onde animée au survol n'est pas souhaitée).
   * La taille d'un pointeur suit le nombre de masters de la ville ; le nom de la ville s'affiche au survol,
   * et le pointeur choisi est agrandi et reste nommé.
   * @param {HTMLElement} chartDom - conteneur de la carte
   * @param {Object} carteFrance - GeoJSON des régions (network.loadCarteFrance)
   * @param {Array<Object>} points - vizDataPreprocessor.prepareDataForCarte(...).points
   * @param {Function} onSelection - appelée avec le point cliqué, ou null quand la sélection est retirée
   *                                 (clic sur le pointeur déjà choisi ou sur le fond de la carte)
   * @returns {{chart: Object, selectionner: Function, zoomer: Function, recentrer: Function}}
   *          selectionner(ville|null) met à jour le pointeur mis en avant ; zoomer(facteur) zoome (> 1) ou dézoome (< 1) ;
   *          recentrer() revient au zoom et au cadrage de départ
   */
  window.MAINAPP.viz.createCarteMasters = function (chartDom, carteFrance, points, onSelection) {
    const existant = echarts.getInstanceByDom(chartDom);
    if (existant) existant.dispose();

    echarts.registerMap('France', carteFrance, window.MAINAPP.vizDataPreprocessor.ZONES_OUTRE_MER);

    const chart = echarts.init(chartDom);
    const RATIO_POINTEUR = 256 / 401; // largeur / hauteur de marker.png
    const CENTRE_Y = 0.55;            // position verticale du centre de la carte dans son cadre
    const maxFormations = Math.max(1, ...points.map((p) => p.formations.length));
    let villeChoisie = null;

    // Hauteur d'un pointeur : de 22 à 40 px selon le nombre de masters (racine carrée : l'aire suit la quantité)
    const hauteurPointeur = (nb) => 22 + 18 * Math.sqrt(nb / maxFormations);

    const donnees = () => points.map((p) => {
      const choisi = p.ville === villeChoisie;
      const h = hauteurPointeur(p.formations.length) * (choisi ? 1.35 : 1);
      return {
        name: p.nom,
        value: p.coord,
        nb: p.formations.length,
        symbolSize: [h * RATIO_POINTEUR, h],
        z: choisi ? 3 : 2,
        // Nom de la ville au-dessus du pointeur : toujours pour la ville choisie, au survol pour les autres
        label: {
          show: choisi,
          position: 'top',
          formatter: p.nom,
          color: '#38201a',
          fontSize: 13,
          backgroundColor: '#ffffff',
          borderColor: '#a5978b',
          borderWidth: 1,
          borderRadius: 4,
          padding: [4, 8]
        },
        emphasis: { label: { show: true } }
      };
    });

    chart.setOption({
      textStyle: { fontFamily: "Utendo, -apple-system, 'Segoe UI', Roboto, sans-serif", color: '#38201a' },
      geo: {
        map: 'France',
        nameProperty: 'nom',
        roam: true,               // déplacement et zoom à la souris
        scaleLimit: { min: 1, max: 15 },
        // La carte remplit le cadre (taille en % du plus petit côté) ; centre un peu bas pour garder
        // la place des pointeurs du nord, quitte à rogner légèrement le bas (La Réunion)
        layoutCenter: ['50%', `${CENTRE_Y * 100}%`],
        layoutSize: '112%',
        itemStyle: { areaColor: '#ffffff', borderColor: '#a5978b', borderWidth: 1 },
        emphasis: { disabled: true },
        select: { disabled: true },
        tooltip: { show: false }
      },
      series: [{
        id: 'villes',
        name: 'Villes',
        type: 'scatter',
        coordinateSystem: 'geo',
        data: donnees(),
        symbol: 'image://assets/images/marker.png?v=2',
        symbolKeepAspect: true,
        symbolOffset: [0, '-50%'], // la pointe de l'image désigne la ville
        itemStyle: { opacity: 1 },  // la série "scatter" est semi-transparente par défaut
        cursor: 'pointer'
      }]
    });

    const selectionner = (ville) => {
      villeChoisie = ville;
      chart.setOption({ series: [{ id: 'villes', data: donnees() }] });
    };

    // Clic sur un pointeur : choisit la ville (ou retire la sélection si elle était déjà choisie)
    let clicSurPointeur = false;
    chart.on('click', { seriesId: 'villes' }, (params) => {
      clicSurPointeur = true;
      const point = points[params.dataIndex];
      if (point.ville === villeChoisie) {
        selectionner(null);
        onSelection(null);
      } else {
        selectionner(point.ville);
        onSelection(point);
      }
    });

    // Clic ailleurs que sur un pointeur (région ou mer), sans glisser-déplacer : retire la sélection.
    // La vérification est différée pour laisser l'écouteur des pointeurs (ci-dessus) traiter le même clic d'abord.
    const zr = chart.getZr();
    let depart = null;
    zr.on('mousedown', (e) => { depart = [e.offsetX, e.offsetY]; });
    zr.on('click', (e) => {
      const aGlisse = depart && Math.hypot(e.offsetX - depart[0], e.offsetY - depart[1]) > 5;
      setTimeout(() => {
        const surPointeur = clicSurPointeur;
        clicSurPointeur = false;
        if (!surPointeur && !aGlisse && villeChoisie !== null) {
          selectionner(null);
          onSelection(null);
        }
      }, 0);
    });

    window.addEventListener('resize', () => chart.resize());
    // Boutons de zoom : même plage que la molette (scaleLimit), zoom autour du centre de la vue
    const ZOOM_MIN = 1;
    const ZOOM_MAX = 15;
    // Point de la carte placé au centre de mise en page (layoutCenter) au chargement
    const centreDepart = chart.convertFromPixel('geo', [chart.getWidth() / 2, chart.getHeight() * CENTRE_Y]);
    const zoomer = (facteur) => {
      const zoomActuel = chart.getOption().geo[0].zoom || 1;
      chart.setOption({ geo: { zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomActuel * facteur)) } });
    };
    // Vue de départ : zoom 1, carte recentrée (après un déplacement à la souris)
    const recentrer = () => chart.setOption({ geo: { zoom: 1, center: centreDepart } });

    return { chart, selectionner, zoomer, recentrer };
  };
}());
