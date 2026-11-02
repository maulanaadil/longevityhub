import { describe, expect, it } from "vitest";

import { exerciseIcon } from "../src/lib/exercise-icon";

describe("exerciseIcon", () => {
  it.each([
    ["Jalan kaki", "figure.walk", "directions_walk"],
    ["Dorong tembok", "figure.strengthtraining.traditional", "fitness_center"],
    ["Duduk berdiri", "figure.stand", "chair"],
    ["Naik turun tangga", "stairs", "stairs"],
    ["Plank", "figure.core.training", "sports_gymnastics"],
    ["Peregangan bahu", "figure.flexibility", "self_improvement"],
    ["Sepeda statis", "bicycle", "directions_bike"],
    ["Renang", "figure.pool.swim", "pool"],
    ["Latihan khusus dokter", "figure.mixed.cardio", "exercise"],
  ])("maps %s to a distinct platform icon", (name, ios, android) => {
    expect(exerciseIcon(name)).toEqual({ ios, android, web: android });
  });
});
