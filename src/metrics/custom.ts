import { Counter, Rate, Trend } from 'k6/metrics';

export const pizzaRecommendationDuration = new Trend('pizza_recommendation_duration', true);
export const ratingSubmissionDuration = new Trend('rating_submission_duration', true);
export const businessFlowDuration = new Trend('business_flow_duration', true);
export const pizzasGenerated = new Counter('pizzas_generated');
export const ratingsSubmitted = new Counter('ratings_submitted');
export const businessFlowSuccess = new Rate('business_flow_success');
