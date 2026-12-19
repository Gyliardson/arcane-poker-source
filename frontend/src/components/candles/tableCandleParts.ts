interface TableCandleParts {
  glowEl: HTMLElement;
  plaqueEl: HTMLElement;
  haloStop0: SVGStopElement;
  haloStop1: SVGStopElement;
  outerStop0: SVGStopElement;
  outerStop1: SVGStopElement;
  outerStop2: SVGStopElement;
  innerStop0: SVGStopElement;
  innerStop1: SVGStopElement;
  waxPoolOuter: SVGEllipseElement;
  waxPoolInner: SVGEllipseElement;
  waxMain: SVGRectElement;
  waxHighlight: SVGRectElement;
  waxShadow: SVGRectElement;
  waxRim: SVGEllipseElement;
  waxCupGlow: SVGEllipseElement;
  drip1: SVGPathElement;
  drip2: SVGPathElement;
  drip3: SVGPathElement;
  bead: SVGCircleElement;
  wick: SVGRectElement;
  ember: SVGCircleElement;
  flameGroup: SVGGElement;
  flameHalo: SVGCircleElement;
  flameOuter: SVGPathElement;
  flameCore: SVGPathElement;
  flameMeniscus: SVGEllipseElement;
  smokePath: SVGPathElement;
  reforgeRing: SVGEllipseElement;
  reforgeAura: SVGEllipseElement;
  wisp1: SVGCircleElement;
  wisp2: SVGCircleElement;
  wisp3: SVGCircleElement;
}

export function tableCandleParts(unit: HTMLElement): TableCandleParts {
  const q = <T extends Element>(sel: string) => unit.querySelector<T>(sel)!;
  return {
    glowEl: q<HTMLElement>('.table-candle-glow'),
    plaqueEl: q<HTMLElement>('.table-candle-plaque'),
    haloStop0: q<SVGStopElement>('.tc-halo-s0'),
    haloStop1: q<SVGStopElement>('.tc-halo-s1'),
    outerStop0: q<SVGStopElement>('.tc-outer-s0'),
    outerStop1: q<SVGStopElement>('.tc-outer-s1'),
    outerStop2: q<SVGStopElement>('.tc-outer-s2'),
    innerStop0: q<SVGStopElement>('.tc-inner-s0'),
    innerStop1: q<SVGStopElement>('.tc-inner-s1'),
    waxPoolOuter: q<SVGEllipseElement>('.tc-wax-pool-o'),
    waxPoolInner: q<SVGEllipseElement>('.tc-wax-pool-i'),
    waxMain: q<SVGRectElement>('.tc-wax-main'),
    waxHighlight: q<SVGRectElement>('.tc-wax-hi'),
    waxShadow: q<SVGRectElement>('.tc-wax-sh'),
    waxRim: q<SVGEllipseElement>('.tc-wax-rim'),
    waxCupGlow: q<SVGEllipseElement>('.tc-wax-cup'),
    drip1: q<SVGPathElement>('.tc-drip-1'),
    drip2: q<SVGPathElement>('.tc-drip-2'),
    drip3: q<SVGPathElement>('.tc-drip-3'),
    bead: q<SVGCircleElement>('.tc-bead'),
    wick: q<SVGRectElement>('.tc-wick'),
    ember: q<SVGCircleElement>('.tc-ember'),
    flameGroup: q<SVGGElement>('.tc-flame-group'),
    flameHalo: q<SVGCircleElement>('.tc-flame-halo'),
    flameOuter: q<SVGPathElement>('.tc-flame-outer'),
    flameCore: q<SVGPathElement>('.tc-flame-core'),
    flameMeniscus: q<SVGEllipseElement>('.tc-flame-meniscus'),
    smokePath: q<SVGPathElement>('.tc-smoke'),
    reforgeRing: q<SVGEllipseElement>('.tc-reforge-ring'),
    reforgeAura: q<SVGEllipseElement>('.tc-reforge-aura'),
    wisp1: q<SVGCircleElement>('.tc-wisp-1'),
    wisp2: q<SVGCircleElement>('.tc-wisp-2'),
    wisp3: q<SVGCircleElement>('.tc-wisp-3'),
  };
}
