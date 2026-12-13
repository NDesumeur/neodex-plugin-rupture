// 0.10 : chaque héros a ses trois armes à lui (aucune n'est partagée). Ici les 21 armes nouvelles des dix premiers héros.
// shield : les réglages de la capacité spéciale du héros (bouclier lancé, lames, séisme) ; pose : le geste du héros (figures.js)
export function makeWeapons2({ SHIELD, LAMES, SEISME }) {
  const c = (start, act, rec, range, arc, dmg, kb, lunge, stop, pose, more = {}) => ({ start, act, rec, range, arc, dmg, kb, lunge, stop, link: more.heavy ? undefined : (more.link ?? 5), pose, ...more });
  return {
    // ---- Ilias : le Briseur
    hache_bris: { hero: 'ilias', nom: 'Hache du Briseur', txt: 'Deux coups de hache abattus de haut, puis Ilias bondit loin devant et retombe : tout autour se fend.', cost: 7, shield: { ...SHIELD, bounces: 2, dmg: 18 },
      combo: [c(9, 4, 15, 2.3, 90, 17, 6, 1.4, 5, 'abattre'), c(9, 4, 15, 2.3, 90, 17, 6, 1.4, 5, 'abattre'), c(14, 6, 24, 2.8, 360, 32, 11, 5.0, 8, 'bond', { heavy: true, ring: true })] },
    kopis: { hero: 'ilias', nom: 'Kopis de Marathon', txt: 'Une lame courbe : un coup droit, un revers en tournant, un coup qui soulève, puis une croix qui lance deux croissants.', cost: 15, shield: SHIELD,
      combo: [c(5, 4, 12, 2.2, 110, 11, 4, 1.8, 3, 'droite'), c(7, 6, 13, 2.4, 270, 12, 5, 0.8, 3, 'revers'), c(7, 4, 14, 2.1, 80, 15, 9, 1.2, 4, 'uppercut'),
        c(12, 5, 22, 2.5, 120, 20, 8, 2.0, 6, 'croix', { heavy: true, shot: { n: 2, fan: 34, speed: 16, pierce: 2, kind: 'dague', dmg: 12 } })] },
    // ---- Néréa : vite, de près ou de loin
    aiguilles: { hero: 'nerea', nom: 'Aiguilles d\'Arachné', txt: 'Des poignées d\'aiguilles lancées en gerbe serrée, quatre fois ; la dernière gerbe traverse tout.', cost: 8, shield: LAMES,
      combo: [c(4, 1, 8, 0, 0, 5, 1, -0.4, 1, 'lancer', { shot: { n: 3, fan: 6, speed: 30, pierce: 0, kind: 'dague' } }), c(4, 1, 8, 0, 0, 5, 1, -0.4, 1, 'lancer', { shot: { n: 3, fan: 6, speed: 30, pierce: 0, kind: 'dague' } }),
        c(4, 1, 8, 0, 0, 5, 1, -0.4, 1, 'lancer', { shot: { n: 3, fan: 6, speed: 30, pierce: 0, kind: 'dague' } }), c(10, 1, 16, 0, 0, 9, 3, -1.2, 2, 'lancer', { heavy: true, shot: { n: 5, fan: 20, speed: 34, pierce: 4, kind: 'dague' } })] },
    eventails: { dual: true, hero: 'nerea', nom: 'Éventails de Néréide', txt: 'Deux éventails tranchants : de grands balayages qui repoussent loin, puis une pirouette qui ramène tout vers elle.', cost: 16, shield: LAMES,
      combo: [c(5, 6, 12, 2.4, 200, 11, 9, 0.6, 2, 'eventail'), c(5, 6, 12, 2.4, 200, 11, 9, 0.6, 2, 'gauche'), c(9, 10, 18, 3.0, 360, 17, -10, 0.2, 5, 'tourbillon', { heavy: true, ring: true })] },
    // ---- Thoros : lent, large, lourd
    ancre: { hero: 'thoros', nom: 'Ancre des Argonautes', txt: 'Une ancre au bout d\'une chaîne : deux balayages bas qui fauchent presque tout autour, puis il la lance loin et la ramène.', cost: 16, shield: SEISME,
      combo: [c(12, 7, 18, 3.2, 300, 19, 7, 0.4, 5, 'balayage'), c(12, 7, 18, 3.2, 300, 19, 7, 0.4, 5, 'balayage'), c(16, 6, 26, 5.2, 40, 34, -12, 0.2, 8, 'lancer', { heavy: true })] },
    // ---- Kassia : la voyante
    sceptre: { hero: 'kassia', nom: 'Sceptre de Delphes', txt: 'Trois orbes lents qui traversent les statues, puis le sceptre frappe le sol : une onde tout autour.', cost: 16, shield: LAMES,
      combo: [c(7, 1, 12, 0, 0, 14, 2, -0.3, 2, 'lancer', { shot: { n: 1, speed: 13, pierce: 3, kind: 'orbe' } }), c(7, 1, 12, 0, 0, 14, 2, -0.3, 2, 'lancer', { shot: { n: 1, speed: 13, pierce: 3, kind: 'orbe' } }),
        c(7, 1, 12, 0, 0, 14, 2, -0.3, 2, 'lancer', { shot: { n: 1, speed: 13, pierce: 3, kind: 'orbe' } }), c(14, 6, 24, 3.4, 360, 26, 9, 0, 6, 'abattre', { heavy: true, ring: true })] },
    // ---- Brontès : le forgeron
    tenailles: { hero: 'brontes', nom: 'Tenailles de la forge', txt: 'Il saisit et serre : deux prises qui assomment longtemps, puis il projette la statue en l\'air.', cost: 7, shield: { ...SHIELD, cd: 170, dmg: 20 },
      combo: [c(7, 4, 16, 1.9, 70, 18, 1, 1.6, 10, 'estoc'), c(7, 4, 16, 1.9, 70, 18, 1, 1.6, 10, 'estoc'), c(12, 5, 24, 2.2, 90, 38, 16, 1.0, 9, 'uppercut', { heavy: true })] },
    pilon: { hero: 'brontes', nom: 'Pilon de l\'Etna', txt: 'Deux balayages bas, puis il écrase le sol : des éclats de lave partent dans toutes les directions.', cost: 15, shield: { ...SHIELD, cd: 190, dmg: 18 },
      combo: [c(12, 7, 18, 2.6, 260, 22, 7, 0.6, 5, 'balayage'), c(12, 7, 18, 2.6, 260, 22, 7, 0.6, 5, 'balayage'),
        c(20, 6, 30, 3.0, 360, 40, 12, 0.3, 9, 'abattre', { heavy: true, ring: true, shot: { n: 8, fan: 315, speed: 15, pierce: 1, kind: 'dague', dmg: 10 } })] },
    // ---- Ione : la ménade
    thyrse: { hero: 'ione', nom: 'Thyrse de Dionysos', txt: 'Le bâton à pomme de pin tourne sans arrêt : quatre moulinets autour d\'elle, le dernier plus grand.', cost: 8, shield: LAMES,
      combo: [c(4, 7, 10, 2.0, 360, 7, 4, 0.8, 2, 'tourbillon', { ring: true }), c(4, 7, 10, 2.0, 360, 7, 4, 0.8, 2, 'tourbillon', { ring: true }),
        c(4, 7, 10, 2.0, 360, 8, 4, 0.8, 2, 'tourbillon', { ring: true }), c(9, 10, 18, 2.8, 360, 16, 9, 1.4, 4, 'tourbillon', { heavy: true, ring: true })] },
    cymbales: { dual: true, hero: 'ione', nom: 'Cymbales des Ménades', txt: 'Elle frappe les cymbales en rythme : chaque coup sonne tout autour d\'elle, le dernier assomme.', cost: 16, shield: LAMES,
      combo: [c(5, 3, 10, 1.9, 360, 8, 3, 0.6, 3, 'croix', { ring: true }), c(5, 3, 10, 1.9, 360, 8, 3, 0.6, 3, 'croix', { ring: true }),
        c(5, 3, 10, 1.9, 360, 8, 3, 0.6, 3, 'croix', { ring: true }), c(12, 4, 22, 3.2, 360, 18, 6, 0, 12, 'envol', { heavy: true, ring: true })] },
    // ---- Lycos : le loup
    griffes: { dual: true, hero: 'lycos', nom: 'Griffes de Lycaon', txt: 'Six coups de griffes très rapides, une main puis l\'autre, puis il bondit loin sur sa proie.', cost: 0, shield: LAMES,
      combo: [c(2, 3, 7, 1.7, 100, 6, 2, 1.2, 2, 'griffeR', { link: 4 }), c(2, 3, 7, 1.7, 100, 6, 2, 1.2, 2, 'griffeL', { link: 4 }), c(2, 3, 7, 1.7, 100, 6, 2, 1.2, 2, 'griffeR', { link: 4 }),
        c(2, 3, 7, 1.7, 100, 6, 2, 1.2, 2, 'griffeL', { link: 4 }), c(2, 3, 7, 1.7, 100, 7, 2, 1.2, 2, 'griffeR', { link: 4 }), c(8, 5, 16, 2.2, 140, 18, 8, 5.2, 5, 'bond', { heavy: true })] },
    crocs: { dual: true, hero: 'lycos', nom: 'Crocs jumeaux', txt: 'Deux lames recourbées croisées en mâchoire : trois morsures serrées, puis il referme et tire la statue vers lui.', cost: 9, shield: LAMES,
      combo: [c(5, 3, 11, 1.9, 80, 11, 3, 1.4, 3, 'croix'), c(5, 3, 11, 1.9, 80, 11, 3, 1.4, 3, 'croix'), c(5, 3, 11, 1.9, 80, 12, 3, 1.4, 3, 'croix'), c(11, 4, 20, 2.3, 90, 26, -7, 1.6, 7, 'uppercut', { heavy: true })] },
    epieu: { hero: 'lycos', nom: 'Épieu de la meute', txt: 'Deux coups d\'épieu, puis il le lance de toutes ses forces : il traverse toute une file.', cost: 18, shield: LAMES,
      combo: [c(6, 4, 12, 2.8, 50, 13, 4, 1.6, 3, 'estoc'), c(6, 4, 12, 2.8, 50, 13, 4, 1.6, 3, 'estoc'), c(13, 1, 22, 0, 0, 30, 8, -0.6, 5, 'lancer', { heavy: true, shot: { n: 1, speed: 36, pierce: 6, kind: 'fleche' } })] },
    // ---- Méroé : la maudite
    sistre: { hero: 'meroe', nom: 'Sistre d\'Isis', txt: 'Le hochet sacré lance des nuées lentes, deux à la fois ; le dernier coup les envoie en couronne autour d\'elle.', cost: 8, shield: SEISME,
      combo: [c(6, 1, 12, 0, 0, 9, 1, -0.3, 2, 'lancer', { shot: { n: 2, fan: 20, speed: 11, pierce: 2, kind: 'eau' } }), c(6, 1, 12, 0, 0, 9, 1, -0.3, 2, 'lancer', { shot: { n: 2, fan: 20, speed: 11, pierce: 2, kind: 'eau' } }),
        c(14, 1, 22, 0, 0, 10, 3, 0, 4, 'envol', { heavy: true, shot: { n: 8, fan: 315, speed: 10, pierce: 2, kind: 'eau' } })] },
    baton_serpent: { hero: 'meroe', nom: 'Bâton aux serpents', txt: 'Le bâton mord comme un serpent : trois piqûres longues et fines, puis un balayage bas qui fauche tout devant.', cost: 16, shield: SEISME,
      combo: [c(6, 3, 12, 3.8, 30, 12, 3, 1.0, 3, 'estoc'), c(6, 3, 12, 3.8, 30, 12, 3, 1.0, 3, 'estoc'), c(6, 3, 12, 3.8, 30, 13, 3, 1.0, 3, 'estoc'), c(12, 7, 22, 3.0, 220, 22, 8, 0.4, 6, 'balayage', { heavy: true })] },
    // ---- Aster : la grâce
    aile: { hero: 'aster', nom: 'Lame d\'aile', txt: 'Une lame faite de plumes : chaque coup lâche une plume qui file devant, puis il s\'envole et retombe dans une gerbe.', cost: 0, shield: SHIELD,
      combo: [c(6, 5, 13, 2.2, 130, 10, 4, 1.4, 3, 'droite', { shot: { n: 1, speed: 22, pierce: 1, kind: 'dague', dmg: 6 } }), c(6, 5, 13, 2.2, 130, 10, 4, 1.4, 3, 'gauche', { shot: { n: 1, speed: 22, pierce: 1, kind: 'dague', dmg: 6 } }),
        c(14, 6, 24, 2.8, 360, 24, 9, 1.0, 6, 'envol', { heavy: true, ring: true, shot: { n: 6, fan: 300, speed: 18, pierce: 1, kind: 'dague', dmg: 8 } })] },
    encensoir: { hero: 'aster', nom: 'Encensoir sacré', txt: 'Un encensoir au bout d\'une chaîne qui tourne autour de lui : trois grands cercles, de plus en plus larges.', cost: 9, shield: SHIELD,
      combo: [c(8, 8, 12, 2.6, 360, 10, 5, 0.3, 3, 'balayage', { ring: true }), c(7, 8, 12, 3.0, 360, 11, 6, 0.3, 3, 'balayage', { ring: true }), c(10, 10, 20, 3.6, 360, 20, 9, 0.3, 6, 'tourbillon', { heavy: true, ring: true })] },
    miroir: { hero: 'aster', nom: 'Miroir d\'Hélios', txt: 'Un miroir de bronze renvoie le soleil : trois rayons qui traversent tout, puis un éventail de cinq.', cost: 18, shield: SHIELD,
      combo: [c(5, 1, 10, 0, 0, 11, 1, -0.2, 1, 'lancer', { shot: { n: 1, speed: 44, pierce: 9, kind: 'fleche' } }), c(5, 1, 10, 0, 0, 11, 1, -0.2, 1, 'lancer', { shot: { n: 1, speed: 44, pierce: 9, kind: 'fleche' } }),
        c(5, 1, 10, 0, 0, 11, 1, -0.2, 1, 'lancer', { shot: { n: 1, speed: 44, pierce: 9, kind: 'fleche' } }), c(13, 1, 20, 0, 0, 12, 3, -0.8, 3, 'envol', { heavy: true, shot: { n: 5, fan: 40, speed: 44, pierce: 9, kind: 'fleche' } })] },
    // ---- Skia : l'ombre
    serpes: { dual: true, hero: 'skia', nom: 'Serpes d\'ombre', txt: 'Deux serpes noires : une croix, un revers en tournant, puis elle bondit et tranche en arrivant.', cost: 0, shield: LAMES,
      combo: [c(4, 4, 10, 2.0, 120, 10, 3, 1.6, 3, 'croix'), c(5, 6, 11, 2.2, 270, 10, 4, 0.8, 3, 'revers'), c(9, 5, 18, 2.4, 160, 22, 7, 4.6, 5, 'bond', { heavy: true })] },
    aiguillon: { hero: 'skia', nom: 'Aiguillon de Némésis', txt: 'Une rapière fine comme une aiguille : cinq estocs presque invisibles, le dernier traverse tout ce qu\'il touche.', cost: 9, shield: LAMES,
      combo: [c(2, 2, 7, 2.6, 22, 6, 1, 1.0, 1, 'estoc', { link: 3 }), c(2, 2, 7, 2.6, 22, 6, 1, 1.0, 1, 'estoc', { link: 3 }), c(2, 2, 7, 2.6, 22, 6, 1, 1.0, 1, 'estoc', { link: 3 }),
        c(2, 2, 7, 2.6, 22, 7, 1, 1.0, 1, 'estoc', { link: 3 }), c(9, 1, 16, 0, 0, 22, 4, 1.8, 4, 'estoc', { heavy: true, shot: { n: 1, speed: 40, pierce: 9, kind: 'dague' } })] },
    chaine: { hero: 'skia', nom: 'Chaîne d\'Érèbe', txt: 'Une chaîne lestée : deux grands fouets de côté qui portent loin, puis elle la lance et ramène la statue jusqu\'à elle.', cost: 18, shield: LAMES,
      combo: [c(7, 6, 13, 4.2, 150, 13, 4, 0.4, 3, 'balayage'), c(7, 6, 13, 4.2, 150, 13, 4, 0.4, 3, 'revers'), c(12, 5, 22, 5.2, 36, 24, -14, 0.2, 7, 'lancer', { heavy: true })] },
  };
}
