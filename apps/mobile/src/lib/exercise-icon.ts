import type { Symbol } from "@/components/list";

type Rule = {
  terms: readonly string[];
  icon: Symbol;
};

const rules: readonly Rule[] = [
  { terms: ["tangga", "step-up", "step up"], icon: { ios: "stairs", android: "stairs", web: "stairs" } },
  { terms: ["duduk berdiri", "sit to stand", "kursi"], icon: { ios: "figure.stand", android: "chair", web: "chair" } },
  {
    terms: ["plank", "core", "otot inti", "bridge"],
    icon: { ios: "figure.core.training", android: "sports_gymnastics", web: "sports_gymnastics" },
  },
  {
    terms: ["dorong", "push", "angkat", "beban", "squat"],
    icon: { ios: "figure.strengthtraining.traditional", android: "fitness_center", web: "fitness_center" },
  },
  {
    terms: ["peregangan", "stretch", "yoga", "mobilitas"],
    icon: { ios: "figure.flexibility", android: "self_improvement", web: "self_improvement" },
  },
  { terms: ["sepeda", "cycling"], icon: { ios: "bicycle", android: "directions_bike", web: "directions_bike" } },
  { terms: ["renang", "swim"], icon: { ios: "figure.pool.swim", android: "pool", web: "pool" } },
  {
    terms: ["jalan", "jogging", "lari", "treadmill"],
    icon: { ios: "figure.walk", android: "directions_walk", web: "directions_walk" },
  },
];

const fallback: Symbol = { ios: "figure.mixed.cardio", android: "exercise", web: "exercise" };

export const exerciseIcon = (name: string): Symbol => {
  const normalized = name.trim().toLowerCase();
  return rules.find((rule) => rule.terms.some((term) => normalized.includes(term)))?.icon ?? fallback;
};
