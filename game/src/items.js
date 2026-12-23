// Twelve pickup items. Roll weights shift by race position: leaders mostly
// draw defence, tail-enders draw comebacks, so last place is never hopeless.
export const ITEMS = [
  { id: "turbo",    name: "Turbo Juice",    icon: "▲", color: "#ffcf3f", blurb: "Instant boost" },
  { id: "triple",   name: "Triple Turbo",   icon: "▲▲", color: "#ffb020", blurb: "Three boosts" },
  { id: "peel",     name: "Peel Trap",      icon: "◐", color: "#ffe14d", blurb: "Drop a slippery peel" },
  { id: "oil",      name: "Oil Puddle",     icon: "●", color: "#3b3f4a", blurb: "Drop a spin-out slick" },
  { id: "berry",    name: "Homing Berry",   icon: "◎", color: "#e23b6e", blurb: "Chases the kart ahead" },
  { id: "seed",     name: "Straight Seed",  icon: "➤", color: "#8a5a2b", blurb: "Fires straight ahead" },
  { id: "shield",   name: "Starfruit Shield", icon: "✦", color: "#ffd94d", blurb: "Blocks one hit" },
  { id: "magnet",   name: "Magnet Coin",    icon: "◉", color: "#f5b301", blurb: "Pulls coins and boxes in" },
  { id: "jam",      name: "Lightning Jam",  icon: "ϟ", color: "#7c5cff", blurb: "Shrinks every rival ahead" },
  { id: "feather",  name: "Feather Hop",    icon: "≋", color: "#bfe6ff", blurb: "Hop over hazards" },
  { id: "pepper",   name: "Ghost Pepper",   icon: "♨", color: "#ff5a2b", blurb: "Boost and phase through hits" },
  { id: "bubble",   name: "Time Bubble",    icon: "◌", color: "#6fd3e7", blurb: "Slows nearby rivals" },
];

export function itemById(id) {
  return ITEMS.find((i) => i.id === id) || ITEMS[0];
}

// position is 1..8. Returns an item id.
export function rollItem(position, rand) {
  const table = position <= 2
    ? ["peel", "oil", "shield", "seed", "turbo", "feather", "peel", "shield"]
    : position <= 5
      ? ["turbo", "berry", "seed", "peel", "magnet", "shield", "bubble", "triple"]
      : ["triple", "pepper", "jam", "berry", "turbo", "magnet", "bubble", "triple"];
  return table[Math.floor(rand() * table.length) % table.length];
}
