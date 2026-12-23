'use strict';
/** Words for Draw and Guess: [easy, medium, hard]. British spelling, nothing scary or rude. */
const list = s => s.split(',').map(w => w.trim()).filter(Boolean);
module.exports = [
  list(`ant, apple, arrow, balloon, banana, bat, bath, beach, bear, bed, bee, bell, bird, biscuit, boat, book, boot, bottle, bow, bowl,
    box, bread, bridge, broom, bus, butterfly, cake, camel, candle, car, carrot, castle, cat, chair, cheese, cherry, chicken, clock, cloud, clown,
    coat, comb, cow, crab, crown, cup, dog, dolphin, door, dragon, dress, drum, duck, ear, egg, elephant, eye, feather, fence, fish,
    flag, flower, foot, fork, fox, frog, ghost, giraffe, glasses, glove, grapes, guitar, hammer, hand, hat, heart, hedgehog, helicopter, horse, house,
    ice cream, igloo, jellyfish, jumper, key, king, kite, ladder, lamp, leaf, lemon, lion, lollipop, map, mermaid, milk, monkey, moon, mountain, mouse,
    mouth, mushroom, nest, nose, octopus, owl, panda, parrot, pear, pencil, penguin, piano, pig, pineapple, pirate, pizza, plane, pond, present, princess,
    pumpkin, queen, rabbit, rain, rainbow, ring, robot, rocket, rose, sandwich, scarf, scissors, shark, sheep, ship, shoe, shorts, skirt, slide, snail,
    snake, snowman, sock, spider, spoon, star, strawberry, sun, swan, sweets, swing, table, teapot, teddy bear, tent, tiger, toothbrush, tractor, train, tree,
    trousers, turtle, umbrella, unicorn, volcano, watch, watermelon, whale, wheel, window, witch, worm, zebra`),
  list(`acrobat, air balloon, alarm clock, alien, ambulance, anchor, angel, aquarium, astronaut, avocado, backpack, badger, bakery, barbecue, baseball cap, basketball, beanbag, beehive, binoculars, birdcage,
    birthday party, bookshelf, bouncy castle, bow tie, bowling, bubble bath, bucket and spade, bulldozer, bunk bed, burger, cactus, calculator, campfire, candyfloss, caravan, castle moat, caterpillar, chameleon, chef, chess,
    chimney, chocolate bar, Christmas tree, cinema, circus, compass, crane, cricket bat, crocodile, cupcake, deckchair, dentist, detective, dice, diver, dominoes, doughnut, dragonfly, dressing gown, dustbin,
    envelope, escalator, explorer, fairy, farmer, fire engine, firefighter, fireplace, fireworks, fishing rod, flamingo, football, fountain, fried egg, frying pan, garden, goalkeeper, goldfish, gorilla, greenhouse,
    hairdryer, hamster, headphones, high heels, hopscotch, hot chocolate, hot dog, hula hoop, ice skating, island, jigsaw, juggler, kangaroo, kettle, keyboard, knight, koala, ladybird, lawnmower, letterbox,
    lifeboat, lighthouse, lightning, llama, lobster, magician, magnet, maze, medal, microphone, microscope, microwave, milkshake, mirror, motorbike, mummy, necklace, newspaper, noodles, orchestra,
    ostrich, paintbrush, palm tree, pancake, parachute, passport, peacock, picnic, pillow, pirate ship, playground, polar bear, popcorn, porridge, postbox, pushchair, puzzle, pyramid, raccoon, radio,
    reindeer, rhino, roller coaster, roller skates, rucksack, sandcastle, satellite, saxophone, scarecrow, school bus, scooter, seahorse, seesaw, shower, skateboard, skeleton, sleeping bag, sloth, snowflake, soldier,
    spaceship, spaghetti, squirrel, stapler, submarine, suitcase, sunflower, sunglasses, superhero, surfboard, swimming pool, taxi, telescope, tennis racket, toaster, torch, tortoise, traffic lights, trampoline, treasure chest,
    treehouse, trophy, trumpet, tug of war, vacuum cleaner, vampire, violin, waterfall, wheelbarrow, wheelchair, windmill, wizard, woodpecker, yo-yo, zip`),
  list(`autumn, bad hair day, balance, band practice, bedtime story, big sister, blizzard, boredom, brainstorm, breakfast in bed, broken leg, building site, burnt toast, camouflage, car wash, carnival, cat nap, charades, cheating, climbing wall,
    cloud nine, cold feet, concert, constellation, cooking, couch potato, crowd, dancing in the rain, daydream, deep sea, dentist appointment, desert island, dizzy, dog walker, double decker, earthquake, echo, eclipse, electricity, evolution,
    explosion, face paint, fairground, family tree, fancy dress, fashion show, feeding the ducks, first aid, flat tyre, flood, food fight, forgetful, fossil, freedom, friendship, full moon, funny face, getting dressed, giant, gravity,
    growing up, haircut, half-time, haunted house, headache, heatwave, hibernation, hiccups, hide and seek, high five, holiday, homework, hurdles, hurricane, imagination, invention, invisible, jet lag, jungle, karaoke,
    lazy, leapfrog, library, long jump, loud, lost property, lucky, lunch break, magic trick, melting, midnight snack, morning, moving house, museum, music lesson, nap time, new year, night sky, nightmare, noisy neighbour,
    north pole, obstacle course, outer space, packed lunch, pancake race, peckish, photo album, piggy back, pillow fight, plot twist, pocket money, pollution, power cut, practical joke, queue, quicksand, quiz night, race against time, rainforest, recycling,
    referee, reflection, robot dog, rush hour, sandstorm, school play, science lab, secret, selfie, shadow, shooting star, shopping list, shy, sleepover, sleepwalking, slow motion, sneeze, snowball fight, snoring, solar system,
    sore throat, spring clean, stage fright, stormy sea, stuck in the mud, summer, sunburn, sunrise, surprise party, teamwork, thirsty, thunderstorm, time machine, tooth fairy, traffic jam, treasure hunt, treadmill, tug boat, twins, underground,
    upside down, video call, wedding, weekend, weightlifting, wet paint, whisper, windy, winter, wobbly tooth, world record, yawn, zero gravity, zookeeper`)
];
