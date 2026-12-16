import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { parseJson } from '../api/http.ts';
import { recommendPizza } from '../api/pizza.ts';
import { submitRating } from '../api/ratings.ts';
import type {
  AuthSession,
  PizzaRecommendation,
  PizzaRestrictionsPreset,
  Rating,
} from '../domain/types.ts';
import { pickRestrictionPreset, pickStars, pickThinkTimeSeconds } from '../lib/data.ts';
import {
  validatePizzaRecommendation,
  validateRating,
  validateRestrictionPreset,
} from '../lib/validate.ts';
import {
  businessFlowDuration,
  businessFlowSuccess,
  pizzasGenerated,
  pizzaRecommendationDuration,
  ratingsSubmitted,
  ratingSubmissionDuration,
} from '../metrics/custom.ts';

const presets = new SharedArray('pizza-restriction-presets', () => {
  const parsed = JSON.parse(open('../../data/pizza-restrictions.json')) as { presets: unknown[] };
  parsed.presets.forEach((preset) => {
    if (!validateRestrictionPreset(preset)) {
      throw new Error('Invalid restriction preset in data/pizza-restrictions.json');
    }
  });
  return parsed.presets as PizzaRestrictionsPreset[];
});

export function orderPizzaJourney(baseUrl: string, session: AuthSession): void {
  group('order_pizza', () => {
    const startedAt = Date.now();
    let flowOk = true;

    const preset = pickRestrictionPreset(presets, exec.vu.idInTest, exec.scenario.iterationInTest);

    const pizzaRes = recommendPizza(baseUrl, session.token, preset);
    pizzaRecommendationDuration.add(pizzaRes.timings.duration);
    const recommendation = parseJson<PizzaRecommendation>(pizzaRes);
    const pizzaStatusPassed = check(pizzaRes, {
      'pizza: status is 200': (res) => res.status === 200,
    });
    const pizzaBodyValid = check(recommendation, {
      'pizza: response has valid recommendation': (value) => validatePizzaRecommendation(value),
    });
    const pizzaOk = pizzaStatusPassed && pizzaBodyValid;

    if (pizzaOk && recommendation !== null) {
      pizzasGenerated.add(1);
      sleep(pickThinkTimeSeconds());

      const ratingRes = submitRating(baseUrl, session.token, recommendation.pizza.id, pickStars());
      ratingSubmissionDuration.add(ratingRes.timings.duration);
      const rating = parseJson<Rating>(ratingRes);
      const ratingStatusPassed = check(ratingRes, {
        'rating: status is 201': (res) => res.status === 201,
      });
      const ratingBodyValid = check(rating, {
        'rating: response has valid rating': (value) => validateRating(value),
      });
      if (ratingStatusPassed && ratingBodyValid && rating !== null) {
        ratingsSubmitted.add(1);
      } else {
        flowOk = false;
      }
      sleep(pickThinkTimeSeconds());
    } else {
      flowOk = false;
    }

    businessFlowDuration.add(Date.now() - startedAt);
    businessFlowSuccess.add(flowOk ? 1 : 0);
  });
}
