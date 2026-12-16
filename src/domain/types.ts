export interface PizzaRestrictions {
  maxCaloriesPerSlice: number;
  mustBeVegetarian: boolean;
  excludedIngredients: string[];
  excludedTools: string[];
  maxNumberOfToppings: number;
  minNumberOfToppings: number;
}

export interface PizzaRestrictionsPreset extends PizzaRestrictions {
  name: string;
}

export interface Pizza {
  id: number;
  name: string;
  dough: {
    id: number;
    name: string;
    caloriesPerSlice?: number;
  };
  ingredients: Array<{
    id: number;
    name: string;
    caloriesPerSlice?: number;
    vegetarian?: boolean;
  }>;
  tool?: string;
}

export interface PizzaRecommendation {
  pizza: Pizza;
  calories?: number;
  vegetarian?: boolean;
}

export interface Rating {
  id: number;
  stars: number;
  pizza_id: number;
}

export interface AuthSession {
  token: string;
  username: string;
  runId: string;
}
