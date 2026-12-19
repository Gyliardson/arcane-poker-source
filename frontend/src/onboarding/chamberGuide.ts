export type ChamberLessonId = 'core' | 'draft' | 'map' | 'prep' | 'reward' | 'merchant' | 'event';

export interface ChamberGuideStep {
  selector: string;
  titleKey: string;
  bodyKey: string;
}

export const CHAMBER_GUIDES: Record<ChamberLessonId, readonly ChamberGuideStep[]> = {
  core: [
    {
      selector: '.core-tomes-grid',
      titleKey: 'onboarding.chamber.core.1.title',
      bodyKey: 'onboarding.chamber.core.1.body',
    },
  ],
  draft: [
    {
      selector: '[data-testid="journey-starter-owned"]',
      titleKey: 'onboarding.chamber.draft.1.title',
      bodyKey: 'onboarding.chamber.draft.1.body',
    },
    {
      selector: '.draft-tomes-grid',
      titleKey: 'onboarding.chamber.draft.2.title',
      bodyKey: 'onboarding.chamber.draft.2.body',
    },
  ],
  map: [
    {
      selector: '.map-canvas-column',
      titleKey: 'onboarding.chamber.map.1.title',
      bodyKey: 'onboarding.chamber.map.1.body',
    },
    {
      selector: '[data-testid="map-node-inspector"]',
      titleKey: 'onboarding.chamber.map.2.title',
      bodyKey: 'onboarding.chamber.map.2.body',
    },
  ],
  prep: [
    {
      selector: '.prep-dossier-col',
      titleKey: 'onboarding.chamber.prep.1.title',
      bodyKey: 'onboarding.chamber.prep.1.body',
    },
    {
      selector: '[data-testid="journey-grimoire-slots"]',
      titleKey: 'onboarding.chamber.prep.2.title',
      bodyKey: 'onboarding.chamber.prep.2.body',
    },
  ],
  reward: [
    {
      selector: '.vh-rewards-crest-bar',
      titleKey: 'onboarding.chamber.reward.1.title',
      bodyKey: 'onboarding.chamber.reward.1.body',
    },
    {
      selector: '.vh-spoils-grid',
      titleKey: 'onboarding.chamber.reward.2.title',
      bodyKey: 'onboarding.chamber.reward.2.body',
    },
  ],
  merchant: [
    {
      selector: '.vh-merchant-host-bar',
      titleKey: 'onboarding.chamber.merchant.1.title',
      bodyKey: 'onboarding.chamber.merchant.1.body',
    },
    {
      selector: '.vh-merchant-zones',
      titleKey: 'onboarding.chamber.merchant.2.title',
      bodyKey: 'onboarding.chamber.merchant.2.body',
    },
  ],
  event: [
    {
      selector: '.vh-archive-folio, .vh-event-choices-grid',
      titleKey: 'onboarding.chamber.event.1.title',
      bodyKey: 'onboarding.chamber.event.1.body',
    },
  ],
};
