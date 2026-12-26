import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FEATURE_TIPS,
  WELCOME_TOUR_SLIDES,
} from '../src/lib/onboardingTour.ts';

test('onboarding tour and contextual feature tips contain no em dashes and stay concise', () => {
  assert.equal(WELCOME_TOUR_SLIDES.length, 4);
  for (const slide of WELCOME_TOUR_SLIDES) {
    assert.ok(!slide.title.includes('—'), `Em dash found in slide title: ${slide.title}`);
    assert.ok(!slide.body.includes('—'), `Em dash found in slide body: ${slide.body}`);
    assert.ok(slide.body.length <= 200, `Slide body should stay concise: ${slide.id}`);
  }

  for (const tip of Object.values(FEATURE_TIPS)) {
    assert.ok(!tip.title.includes('—'), `Em dash found in tip title: ${tip.title}`);
    assert.ok(!tip.body.includes('—'), `Em dash found in tip body: ${tip.body}`);
    assert.ok(tip.body.length <= 220, `Tip body should stay concise: ${tip.id}`);
  }
});
