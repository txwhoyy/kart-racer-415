// The eight racers. Stats are real: topSpeed, accel, grip and weight feed
// engine.js, so a heavy kart barges and a grippy kart holds a drift line.
export const KARTS = [
  { id: "pip",    name: "Pip",    fruit: "Apple",      color: "#e23b3b", accent: "#ffd166", topSpeed: 332, accel: 210, grip: 1.00, weight: 1.00, skill: 0.90 },
  { id: "mango",  name: "Mango",  fruit: "Mango",      color: "#f59b23", accent: "#7a3b12", topSpeed: 340, accel: 196, grip: 0.94, weight: 1.05, skill: 0.93 },
  { id: "kiwi",   name: "Kiwi",   fruit: "Kiwi",       color: "#58a83c", accent: "#eaf7c8", topSpeed: 326, accel: 224, grip: 1.08, weight: 0.92, skill: 0.88 },
  { id: "plum",   name: "Plum",   fruit: "Plum",       color: "#7c3aed", accent: "#f3c6ff", topSpeed: 336, accel: 204, grip: 0.98, weight: 0.98, skill: 0.95 },
  { id: "lemon",  name: "Lemon",  fruit: "Lemon",      color: "#f2d13d", accent: "#5c4a08", topSpeed: 344, accel: 190, grip: 0.90, weight: 1.02, skill: 0.91 },
  { id: "berry",  name: "Berry",  fruit: "Blueberry",  color: "#2f6fd6", accent: "#cfe6ff", topSpeed: 330, accel: 216, grip: 1.04, weight: 0.95, skill: 0.89 },
  { id: "melon",  name: "Melon",  fruit: "Watermelon", color: "#1f9d74", accent: "#ff6b81", topSpeed: 322, accel: 200, grip: 1.02, weight: 1.22, skill: 0.87 },
  { id: "peach",  name: "Peach",  fruit: "Peach",      color: "#ff8fab", accent: "#7c2d3e", topSpeed: 338, accel: 208, grip: 0.96, weight: 0.97, skill: 0.94 },
];

export function kartById(id) {
  return KARTS.find((k) => k.id === id) || KARTS[0];
}
