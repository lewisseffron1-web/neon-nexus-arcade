'use strict';
/** Find the Impostor: secret words by category. The wrong guesses come from the same category, so keep each list 15 or longer. */
const lists = {
  Food: 'Pizza, Spaghetti, Sausage roll, Fish and chips, Burger, Curry, Sushi, Pancakes, Omelette, Lasagne, Jacket potato, Fried rice, Tacos, Porridge, Soup, Roast dinner, Noodles, Toast, Kebab, Baked beans',
  'Sweets and puddings': 'Ice cream, Doughnut, Candyfloss, Jelly, Apple crumble, Trifle, Brownie, Marshmallow, Cheesecake, Custard, Cupcake, Fudge, Gingerbread, Liquorice, Popcorn, Milkshake, Waffle, Toffee apple',
  'Fruit and veg': 'Banana, Pineapple, Strawberry, Watermelon, Coconut, Lemon, Carrot, Broccoli, Onion, Pumpkin, Mushroom, Potato, Tomato, Cucumber, Cherry, Grapes, Avocado, Sweetcorn, Kiwi',
  'Wild animals': 'Lion, Elephant, Giraffe, Penguin, Kangaroo, Crocodile, Gorilla, Polar bear, Zebra, Hedgehog, Fox, Panda, Sloth, Camel, Rhino, Squirrel, Wolf, Tiger, Meerkat',
  'Pets and farm animals': 'Dog, Cat, Hamster, Rabbit, Goldfish, Tortoise, Parrot, Horse, Cow, Pig, Sheep, Chicken, Goat, Duck, Guinea pig, Donkey, Llama, Turkey',
  'Under the sea': 'Shark, Octopus, Dolphin, Jellyfish, Crab, Seahorse, Blue whale, Starfish, Lobster, Seal, Stingray, Clownfish, Squid, Turtle, Coral reef, Pufferfish, Submarine, Shipwreck',
  'Creepy crawlies': 'Spider, Butterfly, Ladybird, Snail, Worm, Wasp, Bumblebee, Caterpillar, Dragonfly, Grasshopper, Beetle, Moth, Scorpion, Centipede, Mosquito, Slug, Woodlouse',
  Football: 'Penalty, Goalkeeper, Referee, Red card, Offside, Corner flag, World Cup, Half time, Free kick, Hat trick, Throw in, Own goal, Header, Captain, Substitute, Football boots, Stadium, Shin pads',
  Sports: 'Tennis, Cricket, Rugby, Swimming, Boxing, Golf, Basketball, Gymnastics, Netball, Snooker, Darts, Hockey, Judo, Archery, Badminton, Rowing, Bowling, Trampolining, Skiing',
  'At school': 'Homework, Assembly, Detention, Head teacher, Whiteboard, Packed lunch, School bus, Playground, Maths, School uniform, Science lab, Fire drill, Library, Pencil case, PE kit, Sports day, Exam, School trip, Register',
  Films: 'Frozen, Toy Story, Shrek, The Lion King, Finding Nemo, Star Wars, Jurassic Park, Paddington, Home Alone, Harry Potter, Minions, Moana, Cinderella, Cars, Titanic, King Kong, Elf, Encanto, Ratatouille',
  'Video games': 'Minecraft, Mario Kart, Roblox, Fortnite, Pac-Man, Tetris, Pokémon, Sonic, Among Us, Wii Sports, Animal Crossing, Rocket League, Space Invaders, Zelda, The Sims, Donkey Kong, Splatoon, Angry Birds',
  'TV and cartoons': 'SpongeBob, Scooby-Doo, The Simpsons, Peppa Pig, Bluey, Doctor Who, Tom and Jerry, Blue Peter, Strictly, Bake Off, Teletubbies, Horrible Histories, Pingu, Postman Pat, Gladiators, Mr Bean, Thomas the Tank Engine, Wallace and Gromit',
  Places: 'Beach, Hospital, Supermarket, Castle, Cinema, Airport, Museum, Farm, Zoo, Theme park, Desert, Jungle, Swimming pool, Campsite, Train station, Volcano, Lighthouse, Cave, Post office',
  Countries: 'France, Egypt, Australia, Japan, Brazil, Scotland, Italy, India, America, Spain, China, Mexico, Greece, Canada, Iceland, Jamaica, Wales, Germany, Kenya',
  Jobs: 'Firefighter, Dentist, Pilot, Chef, Farmer, Police officer, Astronaut, Hairdresser, Vet, Plumber, Postman, Lifeguard, Builder, Magician, Librarian, Nurse, Judge, Newsreader, Taxi driver',
  'In the house': 'Fridge, Sofa, Bath, Bunk bed, Washing machine, Television, Stairs, Toaster, Hoover, Mirror, Kettle, Curtains, Microwave, Wardrobe, Pillow, Doorbell, Lamp, Dishwasher, Toilet',
  'Things that move': 'Bicycle, Helicopter, Tractor, Skateboard, Hot air balloon, Ambulance, Fire engine, Scooter, Rocket, Double decker bus, Motorbike, Canoe, Steam train, Ice cream van, Tank, Rollerblades, Lorry, Wheelbarrow, Speedboat',
  Clothes: 'Wellies, Pyjamas, Scarf, Bobble hat, Trainers, Tie, Swimming trunks, Dressing gown, Gloves, Socks, Hoodie, Raincoat, Sunglasses, Slippers, Kilt, Belt, Onesie, Jeans, Baseball cap',
  Music: 'Guitar, Drums, Piano, Recorder, Violin, Trumpet, Microphone, Choir, Headphones, Bagpipes, Harp, Triangle, Karaoke, Orchestra, Saxophone, Tambourine, Disco, Concert, Flute',
  'Holidays and celebrations': 'Christmas, Halloween, Bonfire Night, Easter, Birthday, Pancake Day, Wedding, Diwali, Eid, Valentine’s Day, New Year’s Eve, Sleepover, Hanukkah, Mother’s Day, April Fool’s Day, Carnival, Summer holidays',
  'Monsters and legends': 'Vampire, Zombie, Werewolf, Mermaid, Unicorn, Dragon, Ghost, Witch, Loch Ness Monster, Bigfoot, Mummy, Troll, Fairy, Giant, Medusa, Wizard, Genie, Leprechaun, Robin Hood',
  'Weather and space': 'Rainbow, Thunderstorm, Snowman, Tornado, Fog, Hailstones, Puddle, Heatwave, The Moon, Mars, Shooting star, Black hole, Saturn, The Sun, Telescope, Alien, Space station, Frost, Umbrella'
};
module.exports = Object.entries(lists).map(([name, words]) => ({ name, words: words.split(', ') }));
