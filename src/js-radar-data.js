
    /* =========================================================
       5d. OFF THE RADAR: question bank. Each question lists every accepted answer in five
       tiers, from the answers most people give (tier 0) to the ones almost nobody thinks of (tier 4).
       "a/b" means b is accepted as another way of writing a.
    ========================================================= */
    const RADAR_BANK = [
      { q: 'Name a country in Africa', t: [
        'Egypt|Nigeria|South Africa|Kenya|Morocco',
        'Ethiopia|Ghana|Algeria|Tanzania|Uganda|Zimbabwe|Somalia|Libya|Tunisia|Sudan|Senegal|Cameroon|Madagascar',
        'Rwanda|Zambia|Angola|Mozambique|Namibia|Botswana|Democratic Republic of the Congo/DRC/DR Congo/Congo Kinshasa|Ivory Coast/Cote d\'Ivoire|Mali|Sierra Leone|Liberia|Malawi|South Sudan|Niger|Chad|Gambia/The Gambia',
        'Burkina Faso|Benin|Togo|Guinea|Mauritania|Eritrea|Gabon|Republic of the Congo/Congo/Congo Brazzaville|Central African Republic/CAR|Lesotho|Eswatini/Swaziland|Burundi|Djibouti|Mauritius|Cape Verde/Cabo Verde|Seychelles',
        'Comoros|Equatorial Guinea|Guinea-Bissau/Guinea Bissau|Sao Tome and Principe/Sao Tome' ] },
      { q: 'Name a country in Europe', t: [
        'France|Germany|Spain|Italy|United Kingdom/UK/Britain/Great Britain|England',
        'Portugal|Netherlands/Holland|Belgium|Switzerland|Sweden|Norway|Poland|Greece|Ireland/Republic of Ireland|Austria|Denmark|Russia|Ukraine|Scotland|Wales',
        'Finland|Iceland|Czech Republic/Czechia|Hungary|Romania|Croatia|Turkey/Turkiye|Bulgaria|Serbia|Slovakia|Belarus|Northern Ireland',
        'Slovenia|Estonia|Latvia|Lithuania|Albania|Bosnia and Herzegovina/Bosnia|Montenegro|North Macedonia/Macedonia|Moldova|Luxembourg|Malta|Cyprus|Kosovo|Monaco',
        'Andorra|Liechtenstein|San Marino|Vatican City/Vatican/Holy See' ] },
      { q: 'Name a country in Asia', t: [
        'China|Japan|India|South Korea/Korea',
        'Thailand|Vietnam|Indonesia|Philippines|Pakistan|North Korea|Iran|Iraq|Saudi Arabia|Israel|Afghanistan|Malaysia|Singapore',
        'Bangladesh|Sri Lanka|Nepal|Cambodia|Myanmar/Burma|Mongolia|Taiwan|Syria|Jordan|Lebanon|Qatar|United Arab Emirates/UAE|Kazakhstan|Uzbekistan|Yemen|Kuwait|Laos',
        'Bhutan|Maldives|Oman|Kyrgyzstan|Tajikistan|Azerbaijan|Armenia|Georgia|Palestine',
        'Timor-Leste/East Timor|Turkmenistan|Brunei|Bahrain' ] },
      { q: 'Name a country in North America, Central America or the Caribbean', t: [
        'United States/USA/US/America/United States of America|Canada|Mexico', 'Jamaica|Cuba|Bahamas/The Bahamas|Haiti|Dominican Republic|Costa Rica|Panama',
        'Guatemala|Honduras|Nicaragua|El Salvador|Barbados|Trinidad and Tobago|Belize', 'Grenada|Saint Lucia/St Lucia|Dominica|Antigua and Barbuda',
        'Saint Kitts and Nevis/St Kitts and Nevis|Saint Vincent and the Grenadines/St Vincent and the Grenadines' ] },
      { q: 'Name a country in Oceania', t: [
        'Australia|New Zealand', 'Fiji|Papua New Guinea|Samoa', 'Tonga|Vanuatu|Solomon Islands', 'Kiribati|Micronesia|Marshall Islands|Palau', 'Nauru|Tuvalu' ] },
      { q: 'Name a country in South America', t: [
        'Brazil|Argentina', 'Chile|Peru|Colombia', 'Venezuela|Ecuador|Bolivia|Uruguay', 'Paraguay', 'Guyana|Suriname|French Guiana' ] },
      { q: 'Name a US state', t: [
        'California|Texas|Florida|New York',
        'Washington|Ohio|Hawaii|Alaska|Arizona|Nevada|Georgia|Illinois|Colorado|Michigan|New Jersey|Massachusetts|Pennsylvania|Oregon|Virginia',
        'North Carolina|South Carolina|Tennessee|Louisiana|Alabama|Kentucky|Utah|Minnesota|Wisconsin|Missouri|Oklahoma|Kansas|Indiana|Maryland|Connecticut|Mississippi|Arkansas|Iowa|Maine',
        'Nebraska|New Mexico|Idaho|Montana|South Dakota|Vermont|New Hampshire|West Virginia',
        'Delaware|Wyoming|North Dakota|Rhode Island' ] },
      { q: 'Name a chemical element', t: [
        'Oxygen|Hydrogen|Carbon|Gold|Iron|Helium|Nitrogen',
        'Silver|Copper|Sodium|Calcium|Lead|Uranium|Aluminium/Aluminum|Zinc|Neon|Chlorine|Potassium|Magnesium|Mercury|Platinum|Titanium',
        'Sulfur/Sulphur|Lithium|Silicon|Tin|Nickel|Phosphorus|Plutonium|Argon|Fluorine|Iodine|Cobalt|Chromium|Tungsten|Radon|Radium|Krypton|Xenon|Boron|Bismuth|Arsenic|Caesium/Cesium|Manganese',
        'Beryllium|Selenium|Bromine|Strontium|Barium|Cadmium|Antimony|Palladium|Rhodium|Osmium|Iridium|Vanadium|Gallium|Germanium|Tellurium|Thorium|Polonium|Francium|Rubidium|Zirconium|Molybdenum|Scandium|Yttrium|Lanthanum|Cerium|Neodymium|Europium|Americium|Einsteinium|Californium|Thallium|Indium|Hafnium|Tantalum|Rhenium|Ruthenium|Niobium|Technetium|Astatine|Actinium|Protactinium|Neptunium|Curium',
        'Praseodymium|Promethium|Samarium|Gadolinium|Terbium|Dysprosium|Holmium|Erbium|Thulium|Ytterbium|Lutetium|Berkelium|Fermium|Mendelevium|Nobelium|Lawrencium|Rutherfordium|Dubnium|Seaborgium|Bohrium|Hassium|Meitnerium|Darmstadtium|Roentgenium|Copernicium|Nihonium|Flerovium|Moscovium|Livermorium|Tennessine|Oganesson' ] },
      { q: 'Name a moon in our Solar System', t: [
        'The Moon/Moon/Luna|Europa|Titan',
        'Io|Ganymede|Callisto|Phobos|Deimos|Enceladus',
        'Triton|Charon|Mimas|Titania|Oberon|Miranda|Iapetus|Rhea|Dione|Tethys',
        'Hyperion|Phoebe|Ariel|Umbriel|Nereid|Amalthea|Pandora|Prometheus|Janus|Epimetheus|Proteus|Puck',
        'Himalia|Thebe|Metis|Adrastea|Elara|Pasiphae|Sinope|Carme|Ananke|Leda|Pan|Atlas|Calypso|Telesto|Helene|Cordelia|Ophelia|Bianca|Cressida|Desdemona|Juliet|Portia|Rosalind|Belinda|Larissa|Galatea|Despina|Thalassa|Naiad|Halimede|Nix|Hydra|Kerberos|Styx|Dysnomia|Hiiaka|Namaka' ] },
      { q: 'Name a fruit', t: [
        'Apple|Banana|Orange|Strawberry|Grape',
        'Mango|Pineapple|Watermelon|Pear|Peach|Cherry|Lemon|Blueberry|Kiwi/Kiwi fruit|Raspberry|Plum|Lime|Melon|Coconut',
        'Apricot|Pomegranate|Grapefruit|Papaya|Fig|Blackberry|Nectarine|Cranberry|Avocado|Passion fruit|Tangerine|Clementine|Satsuma|Cantaloupe|Honeydew|Dragon fruit|Lychee|Date|Guava',
        'Gooseberry|Redcurrant/Red currant|Blackcurrant/Black currant|Quince|Persimmon|Kumquat|Star fruit/Starfruit/Carambola|Rhubarb|Elderberry|Mulberry|Jackfruit|Durian|Rambutan|Mangosteen|Plantain|Boysenberry|Loganberry|Custard apple/Cherimoya|Tamarind|Feijoa|Physalis|Yuzu|Pomelo|Ugli fruit',
        'Salak/Snake fruit|Longan|Loquat|Medlar|Soursop|Sapodilla|Ackee/Akee|Cloudberry|Lingonberry|Huckleberry|Damson|Greengage|Jabuticaba|Pawpaw|Marionberry|Miracle fruit|Breadfruit|Kiwano/Horned melon|Calamansi|Bilberry|Sloe|Yangmei|Santol|Langsat|Buddha\'s hand|Finger lime|Cupuacu|Acerola|Noni|Tayberry' ] },
      { q: 'Name a vegetable', t: [
        'Carrot|Potato|Broccoli|Onion|Lettuce',
        'Cucumber|Tomato|Pepper/Bell pepper|Pea/Peas|Cabbage|Spinach|Sweetcorn/Corn|Cauliflower|Mushroom|Celery|Garlic|Sweet potato',
        'Courgette/Zucchini|Aubergine/Eggplant|Asparagus|Brussels sprout/Brussels sprouts/Sprouts|Kale|Leek|Beetroot/Beet|Radish|Green bean/Green beans|Parsnip|Pumpkin|Squash|Butternut squash|Turnip|Swede/Rutabaga|Artichoke|Okra',
        'Fennel|Celeriac|Kohlrabi|Chard/Swiss chard|Pak choi/Bok choy|Watercress|Rocket/Arugula|Endive|Chicory|Shallot|Spring onion/Scallion|Broad bean/Fava bean|Runner bean|Mangetout/Snow pea|Sugar snap pea|Edamame|Jerusalem artichoke/Sunchoke|Radicchio|Daikon|Yam|Cassava|Taro',
        'Salsify|Romanesco|Samphire|Jicama|Celtuce|Chayote|Fiddlehead|Burdock|Lotus root|Water chestnut|Oca|Mashua|Yacon|Chinese broccoli/Kai lan|Mizuna|Tatsoi|Cardoon|Skirret|Sea kale|Wild garlic/Ramps|Purslane|Malanga|Bitter melon/Bitter gourd|Luffa|Nopales/Nopal' ] },
      { q: 'Name a dog breed', t: [
        'Labrador/Labrador Retriever/Lab|Golden Retriever|German Shepherd|Poodle|Bulldog|Pug|Chihuahua',
        'Husky/Siberian Husky|Beagle|Dachshund/Sausage dog|French Bulldog/Frenchie|Rottweiler|Dalmatian|Boxer|Border Collie|Cocker Spaniel|Shih Tzu|Pomeranian|Yorkshire Terrier/Yorkie|Great Dane|Dobermann/Doberman|Corgi|Jack Russell/Jack Russell Terrier|Staffordshire Bull Terrier/Staffy|Pit bull/Pitbull',
        'Greyhound|Whippet|Saint Bernard/St Bernard|Bernese Mountain Dog|Shiba Inu|Akita|Maltese|Bichon Frise|Cavalier King Charles Spaniel/Cavalier|Schnauzer|Basset Hound|Bloodhound|Samoyed|Chow Chow|Newfoundland|Labradoodle|Cockapoo|Springer Spaniel|West Highland Terrier/Westie|Bull Terrier|Weimaraner|Vizsla|Rough Collie/Collie|Shetland Sheepdog/Sheltie|Australian Shepherd|Alaskan Malamute/Malamute|Irish Setter|Pointer|Mastiff',
        'Afghan Hound|Basenji|Borzoi|Saluki|Rhodesian Ridgeback|Shar Pei|Lhasa Apso|Pekingese|Papillon|Bedlington Terrier|Airedale Terrier/Airedale|Scottish Terrier/Scottie|Cairn Terrier|Norfolk Terrier|Border Terrier|Old English Sheepdog|Bearded Collie|Leonberger|Great Pyrenees/Pyrenean Mountain Dog|Irish Wolfhound|Scottish Deerhound/Deerhound|Keeshond|Dandie Dinmont Terrier|Chinese Crested|Xoloitzcuintli/Xolo|Kelpie|Cane Corso|Belgian Malinois/Malinois|Brittany|Havanese|Italian Greyhound|Boston Terrier',
        'Lagotto Romagnolo|Komondor|Puli|Bergamasco|Otterhound|Azawakh|Mudi|Pumi|Norwegian Lundehund/Lundehund|Thai Ridgeback|Kooikerhondje|Sloughi|Cesky Terrier|Sealyham Terrier|Glen of Imaal Terrier|Skye Terrier|Plott Hound|Treeing Walker Coonhound|Bluetick Coonhound|Peruvian Inca Orchid|Swedish Vallhund|Finnish Spitz|Tibetan Mastiff|Kangal|Anatolian Shepherd|Dogo Argentino|Fila Brasileiro|Spinone/Italian Spinone|Bracco Italiano|Kuvasz|Briard|Beauceron' ] },
      { q: 'Name a musical instrument', t: [
        'Guitar|Piano|Drums/Drum|Violin',
        'Trumpet|Flute|Saxophone/Sax|Cello|Bass guitar/Bass|Clarinet|Ukulele|Harp|Keyboard|Trombone|Recorder|Harmonica',
        'Tuba|French horn/Horn|Oboe|Bassoon|Double bass|Viola|Xylophone|Banjo|Accordion|Organ|Tambourine|Triangle|Cymbals/Cymbal|Mandolin|Bagpipes|Synthesizer/Synth|Glockenspiel|Timpani|Piccolo|Harpsichord|Sitar',
        'Cornet|Euphonium|Flugelhorn|Sousaphone|Marimba|Vibraphone|Celesta|Lute|Lyre|Zither|Dulcimer|Didgeridoo|Bongos|Congas|Djembe|Cajon|Castanets|Maracas|Kazoo|Ocarina|Pan pipes/Pan flute|Theremin|Steel drum/Steelpan|Melodica|Concertina|Tabla|Koto|Shamisen|Balalaika|Bodhran|Tin whistle/Penny whistle',
        'Hurdy-gurdy/Hurdy gurdy|Sackbut|Crumhorn|Shawm|Serpent|Ophicleide|Handpan/Hang|Kalimba/Thumb piano|Mbira|Erhu|Guzheng|Pipa|Shakuhachi|Sarangi|Santoor|Oud|Bouzouki|Duduk|Glass harmonica|Waterphone|Clavichord|Nyckelharpa|Kora|Ondes Martenot|Contrabassoon|Cor anglais/English horn|Basset horn|Wagner tuba|Flexatone|Vibraslap|Guiro|Cabasa|Udu|Tanpura|Veena' ] },
      { q: 'Name a constellation', t: [
        'Orion|Ursa Major/Great Bear|Cassiopeia',
        'Ursa Minor/Little Bear|Scorpius/Scorpio|Leo|Taurus|Gemini|Cancer|Virgo|Libra|Sagittarius|Capricornus/Capricorn|Aquarius|Pisces|Aries|Andromeda|Pegasus|Draco|Cygnus|Perseus',
        'Lyra|Aquila|Hercules|Centaurus|Crux/Southern Cross|Canis Major|Canis Minor|Bootes|Corona Borealis|Hydra|Auriga|Cepheus|Ophiuchus|Lepus|Phoenix|Monoceros|Delphinus|Eridanus',
        'Corvus|Crater|Sagitta|Vulpecula|Lacerta|Lynx|Camelopardalis|Coma Berenices|Corona Australis|Triangulum|Columba|Carina|Vela|Puppis|Pavo|Grus|Tucana|Dorado|Volans|Musca|Chamaeleon|Apus|Ara|Lupus|Norma|Serpens|Scutum|Equuleus|Piscis Austrinus|Cetus|Fornax|Sculptor|Pyxis|Antlia|Sextans|Leo Minor|Canes Venatici|Hydrus',
        'Caelum|Horologium|Reticulum|Pictor|Mensa|Octans|Telescopium|Microscopium|Indus|Circinus|Triangulum Australe' ] },
      { q: 'Name a word from the NATO phonetic alphabet', t: [
        'Alpha|Bravo|Charlie|Delta', 'Echo|Foxtrot|Tango|Zulu|Victor|Romeo', 'Hotel|Golf|India|Kilo|Lima|Oscar|Sierra|X-ray/Xray', 'Juliett/Juliet|Mike|Papa|Whiskey/Whisky|Yankee', 'Quebec|Uniform|November' ] },
      { q: 'Name a play by Shakespeare', t: [
        'Romeo and Juliet|Hamlet|Macbeth',
        'A Midsummer Night\'s Dream/Midsummer Night\'s Dream|Othello|King Lear|The Tempest|Julius Caesar|Twelfth Night|Much Ado About Nothing|The Merchant of Venice',
        'The Taming of the Shrew|As You Like It|Richard III|Henry V|Antony and Cleopatra|The Winter\'s Tale|The Comedy of Errors|Richard II|Henry IV',
        'Coriolanus|Titus Andronicus|Measure for Measure|All\'s Well That Ends Well|The Merry Wives of Windsor|Love\'s Labour\'s Lost|Troilus and Cressida|Cymbeline|Timon of Athens|Pericles|The Two Gentlemen of Verona|King John|Henry VIII|Henry VI',
        'The Two Noble Kinsmen|Edward III' ] },
      { q: 'Name a Greek god or goddess', t: [
        'Zeus|Poseidon|Hades|Aphrodite|Athena',
        'Apollo|Ares|Hermes|Hera|Artemis|Dionysus|Hephaestus|Demeter',
        'Persephone|Eros|Hestia|Nike|Pan|Cronus/Kronos|Gaia|Helios|Selene|Hecate|Nemesis|Morpheus|Hypnos|Thanatos|Uranus|Atlas|Prometheus|Iris|Hebe',
        'Eos|Nyx|Tyche|Asclepius|Rhea|Oceanus|Tethys|Hyperion|Themis|Mnemosyne|Erebus|Chaos|Tartarus|Pontus|Triton|Nereus|Proteus|Aeolus|Boreas|Zephyrus|Eris|Phobos|Deimos|Harmonia|Plutus',
        'Achlys|Aether|Hemera|Ananke|Chronos|Phanes|Metis|Coeus|Crius|Iapetus|Phoebe|Theia|Styx|Hygieia|Panacea|Momus|Oizys|Geras|Apate|Dolos|Eileithyia|Enyo|Palaemon|Leucothea|Priapus' ] },
      { q: 'Name a type of pasta', t: [
        'Spaghetti|Penne|Macaroni|Lasagne/Lasagna',
        'Fusilli|Linguine|Tagliatelle|Ravioli|Farfalle/Bow tie|Tortellini|Fettuccine|Rigatoni|Cannelloni',
        'Orzo|Gnocchi|Conchiglie/Shells|Pappardelle|Orecchiette|Vermicelli|Capellini/Angel hair|Ziti|Bucatini|Gemelli|Rotini|Ditalini|Cavatappi',
        'Tortiglioni|Paccheri|Casarecce|Campanelle|Radiatori|Trofie|Strozzapreti|Agnolotti|Cappelletti|Mafaldine|Garganelli|Lumache|Anelli|Stelline|Fregola|Malloreddus|Pici|Cavatelli|Mezzelune|Tortelloni',
        'Corzetti|Lorighittas|Busiate|Fileja|Lagane|Scialatielli|Testaroli|Bigoli|Trenette|Calamarata|Creste di gallo|Fazzoletti|Maltagliati|Tagliolini' ] },
      { q: 'Name a cheese', t: [
        'Cheddar|Mozzarella|Brie|Parmesan/Parmigiano Reggiano',
        'Feta|Gouda|Camembert|Stilton|Emmental/Swiss cheese|Edam|Halloumi|Ricotta|Mascarpone|Cream cheese|Blue cheese',
        'Gruyere|Gorgonzola|Roquefort|Wensleydale|Red Leicester|Double Gloucester|Manchego|Pecorino|Monterey Jack|Colby|Provolone|Paneer|Cottage cheese|Burrata|Goat\'s cheese/Goat cheese|Lancashire|Cheshire|Havarti|Jarlsberg',
        'Comte|Taleggio|Fontina|Raclette|Reblochon|Munster/Muenster|Port Salut|Asiago|Caerphilly|Leerdammer|Boursin|Stinking Bishop|Dolcelatte|Cambozola|Shropshire Blue|Danish Blue|Pont-l\'Eveque|Saint Agur|Queso fresco|Cotija|Labneh|Quark|Epoisses|Limburger',
        'Casu marzu|Vacherin/Vacherin Mont d\'Or|Tete de Moine|Mimolette|Ossau-Iraty|Valencay|Langres|Cabrales|Idiazabal|Torta del Casar|Graviera|Kefalotyri|Oscypek|Brunost|Mahon|Caciocavallo|Stracchino|Robiola|Bitto|Sbrinz|Appenzeller|Tilsit|Cornish Yarg/Yarg|Bel Paese' ] },
      { q: 'Name a car brand', t: [
        'Ford|BMW|Toyota|Mercedes/Mercedes-Benz|Audi|Tesla',
        'Honda|Volkswagen/VW|Ferrari|Lamborghini|Porsche|Nissan|Chevrolet/Chevy|Kia|Hyundai|Mazda|Jaguar|Land Rover/Range Rover|Mini|Fiat|Peugeot|Volvo|Vauxhall|Bentley|Rolls-Royce/Rolls Royce',
        'Renault|Citroen|Skoda|SEAT|Subaru|Mitsubishi|Suzuki|Lexus|Jeep|Dodge|Cadillac|Aston Martin|Maserati|McLaren|Bugatti|Alfa Romeo|Dacia|Lotus|Chrysler|Buick|GMC|Infiniti|Acura|Lincoln|Polestar|Cupra|BYD',
        'Pagani|Koenigsegg|Lancia|Saab|Smart|DS|Genesis|Rivian|Lucid|Abarth|MG|Opel|Alpine|Morgan|TVR|Ram|Hummer|Pontiac|Oldsmobile|Plymouth|Saturn|Proton|Perodua|Tata|Mahindra|Geely|Chery|Great Wall|NIO',
        'Rimac|Spyker|Noble|Ariel|Caterham|Wiesmann|Zenvo|Hennessey|SSC|Lada|Trabant|Wartburg|Daewoo|SsangYong/KGM|Rover|Austin|Morris|Hillman|Talbot|Datsun|DeLorean|AMC|Studebaker|Packard|Isuzu|Daihatsu|Holden|Scion|Lynk & Co/Lynk and Co|Zeekr|Xpeng|Hongqi|Togg' ] },
      { q: 'Name a bone in the human body', t: [
        'Skull|Femur/Thigh bone|Rib/Ribs|Jawbone/Jaw/Mandible',
        'Tibia/Shin bone|Fibula|Humerus|Pelvis|Clavicle/Collarbone|Patella/Kneecap|Radius|Ulna|Vertebra/Vertebrae|Sternum/Breastbone|Scapula/Shoulder blade|Coccyx/Tailbone',
        'Phalanges/Phalanx|Metacarpals/Metacarpal|Metatarsals/Metatarsal|Tarsals|Carpals|Cranium|Maxilla|Hyoid|Sacrum|Stapes/Stirrup|Ilium|Ischium|Pubis',
        'Incus/Anvil|Malleus/Hammer|Calcaneus/Heel bone|Talus|Scaphoid|Lunate|Zygomatic/Cheekbone|Temporal bone|Parietal bone|Occipital bone|Frontal bone|Sphenoid|Ethmoid|Vomer|Atlas|Axis|Navicular|Cuboid|Cuneiform',
        'Trapezium|Trapezoid|Capitate|Hamate|Pisiform|Triquetrum|Lacrimal bone|Nasal bone|Palatine bone|Inferior nasal concha|Sesamoid|Fabella' ] },
      { q: 'Name a bird', t: [
        'Eagle|Robin|Pigeon|Parrot|Penguin|Owl|Crow',
        'Sparrow|Seagull/Gull|Duck|Swan|Flamingo|Ostrich|Peacock|Hawk|Blue tit|Blackbird|Magpie|Woodpecker|Hummingbird|Pelican|Toucan|Chicken|Turkey|Falcon|Kiwi|Emu',
        'Goose|Heron|Stork|Kingfisher|Puffin|Vulture|Starling|Wren|Finch|Goldfinch|Canary|Budgie/Budgerigar|Cockatoo|Macaw|Raven|Jay|Swallow|Swift|Pheasant|Albatross|Condor|Kookaburra|Cuckoo|Nightingale|Kestrel|Buzzard|Osprey|Dove|Crane|Lark',
        'Jackdaw|Rook|Chaffinch|Bullfinch|Greenfinch|Nuthatch|Treecreeper|Dunnock|Yellowhammer|Lapwing|Curlew|Oystercatcher|Cormorant|Gannet|Kittiwake|Guillemot|Razorbill|Moorhen|Coot|Grebe|Egret|Ibis|Spoonbill|Bittern|Hoopoe|Roadrunner|Cassowary|Rhea|Kakapo|Kea|Lyrebird|Bowerbird|Hornbill|Shoebill|Secretary bird|Frigatebird|Booby|Plover|Sandpiper|Merlin|Harrier|Red kite/Kite',
        'Hoatzin|Potoo|Frogmouth|Oilbird|Kagu|Sunbittern|Quetzal|Motmot|Jacana|Avocet|Phalarope|Dotterel|Whimbrel|Turnstone|Godwit|Dunlin|Twite|Brambling|Siskin|Redpoll|Linnet|Wheatear|Stonechat|Whinchat|Dipper|Wryneck|Shrike|Waxwing|Firecrest|Goldcrest|Chiffchaff|Hawfinch|Crossbill|Capercaillie|Ptarmigan|Corncrake|Nightjar|Shag|Fulmar|Petrel|Shearwater|Skua' ] },
      { q: 'Name a type of tree', t: [
        'Oak|Pine|Palm|Maple|Birch|Willow',
        'Elm|Ash|Beech|Cherry|Redwood|Sequoia|Fir|Spruce|Cedar|Sycamore|Chestnut|Yew|Olive|Baobab|Eucalyptus',
        'Holly|Hawthorn|Rowan|Poplar|Aspen|Larch|Hazel|Lime/Linden|Magnolia|Cypress|Juniper|Alder|Walnut|Mahogany|Teak|Acacia|Hornbeam|Monkey puzzle|Banyan|Jacaranda|Dogwood|Hickory',
        'Ginkgo|Sweetgum|Tulip tree|Hemlock|Douglas fir|Blackthorn|Elder|Whitebeam|Wild service tree|Field maple|Sassafras|Catalpa|Ironwood|Ebony|Rosewood|Balsa|Kapok|Cork oak|London plane/Plane|Horse chestnut|Laburnum|Wych elm|Hackberry|Bristlecone pine',
        'Dragon blood tree/Dragon\'s blood tree|Wollemi pine|Quiver tree|Boojum|Bunya pine|Kauri|Rimu|Totara|Huon pine|Jarrah|Karri|Ombu|Lacebark|Sourwood|Tupelo|Osage orange|Yellowwood|Kentucky coffeetree|Paulownia|Hop hornbeam|Dawn redwood' ] },
      { q: 'Name an animal that lives in the sea', t: [
        'Shark|Whale|Dolphin|Octopus|Jellyfish|Crab',
        'Turtle/Sea turtle|Seal|Starfish/Sea star|Squid|Lobster|Stingray|Seahorse/Sea horse|Clownfish|Orca/Killer whale|Shrimp/Prawn|Walrus|Eel|Tuna|Manatee|Sea lion|Coral|Blue whale|Great white shark|Swordfish|Pufferfish/Puffer fish|Sea urchin|Narwhal|Hammerhead shark|Manta ray',
        'Barracuda|Anglerfish|Cuttlefish|Sea cucumber|Sea anemone/Anemone|Krill|Plankton|Oyster|Clam|Mussel|Scallop|Beluga|Humpback whale|Sperm whale|Barnacle|Moray eel|Sardine|Mackerel|Cod|Herring|Halibut|Sailfish|Marlin|Lionfish|Dugong|Sea otter|Nautilus|Sea snake',
        'Lamprey|Hagfish|Sunfish/Mola|Oarfish|Viperfish|Gulper eel|Blobfish|Frilled shark|Goblin shark|Megamouth shark|Whale shark|Basking shark|Thresher shark|Wobbegong|Sawfish|Parrotfish|Wrasse|Grouper|Flounder|Plaice|Sole|Skate|Remora|Triggerfish|Boxfish|Pipefish|Sea dragon/Leafy sea dragon|Nudibranch/Sea slug|Sea spider|Sea pen|Sea butterfly',
        'Vampire squid|Dumbo octopus|Yeti crab|Barreleye|Fangtooth|Sea angel|Siphonophore|Salp|Comb jelly/Ctenophore|Pyrosome|Giant isopod|Cookiecutter shark|Coelacanth|Sea pig|Christmas tree worm|Bobbit worm|Mantis shrimp|Pistol shrimp|Horseshoe crab|Box jellyfish|Portuguese man o\' war/Portuguese man of war|Blue dragon|Stonefish|Sarcastic fringehead|Frogfish|Batfish|Hatchetfish|Lanternfish|Dragonfish|Tripod fish|Ribbon eel' ] },
      { q: 'Name a programming language', t: [
        'Python|JavaScript|Java|C++',
        'C|C#/C Sharp|Swift|Ruby|PHP|SQL|Go/Golang|Rust|Kotlin|TypeScript|Scratch|R',
        'Perl|Lua|Dart|Scala|Haskell|MATLAB|Assembly|Visual Basic/VB|Objective-C/Objective C|Fortran|COBOL|Bash|PowerShell|Julia|Groovy|Elixir|Erlang|Clojure|F#/F Sharp|Pascal|Delphi|Lisp|Prolog|BASIC',
        'Zig|Nim|Crystal|OCaml|Elm|Racket|Scheme|Smalltalk|Ada|Solidity|Haxe|D|Vala|Tcl|AWK|Forth|APL|Logo|Simula|ALGOL|Modula-2|Eiffel|Hack|Apex|ABAP|Mojo|Odin',
        'Malbolge|Whitespace|INTERCAL|Befunge|Piet|LOLCODE|Chef|Rockstar|Idris|Agda|Coq/Rocq|Lean|Koka|Pony|Unison|Rebol|Io|Factor|Ballerina|Chapel' ] },
      { q: 'Name a Disney animated film (not Pixar)', t: [
        'The Lion King/Lion King|Frozen|Aladdin|Beauty and the Beast|The Little Mermaid/Little Mermaid|Moana',
        'Cinderella|Snow White and the Seven Dwarfs/Snow White|Tangled|Mulan|Bambi|Dumbo|Pinocchio|Peter Pan|The Jungle Book/Jungle Book|Zootopia/Zootropolis|Encanto|Lilo & Stitch/Lilo and Stitch|Frozen II/Frozen 2|Sleeping Beauty',
        'Pocahontas|Hercules|Tarzan|The Princess and the Frog/Princess and the Frog|Wreck-It Ralph/Wreck It Ralph|Big Hero 6|Alice in Wonderland|Lady and the Tramp|101 Dalmatians/One Hundred and One Dalmatians|Robin Hood|The Aristocats/Aristocats|The Emperor\'s New Groove/Emperor\'s New Groove|Bolt|Raya and the Last Dragon|Moana 2|Fantasia|The Hunchback of Notre Dame/Hunchback of Notre Dame|Ralph Breaks the Internet|Zootopia 2/Zootropolis 2',
        'The Sword in the Stone/Sword in the Stone|The Fox and the Hound/Fox and the Hound|The Rescuers/Rescuers|Atlantis: The Lost Empire/Atlantis|Treasure Planet|Brother Bear|Chicken Little|Meet the Robinsons|Home on the Range|Dinosaur|The Great Mouse Detective/Great Mouse Detective|Oliver & Company/Oliver and Company|The Rescuers Down Under/Rescuers Down Under|The Many Adventures of Winnie the Pooh|Winnie the Pooh|Strange World|Wish|Fantasia 2000',
        'Saludos Amigos|The Three Caballeros/Three Caballeros|Make Mine Music|Fun and Fancy Free|Melody Time|The Adventures of Ichabod and Mr. Toad/Ichabod and Mr Toad|The Black Cauldron/Black Cauldron' ] },
      { q: 'Name a capital city in Europe', t: [
        'London|Paris|Berlin|Rome|Madrid',
        'Dublin|Amsterdam|Brussels|Lisbon|Vienna|Athens|Moscow|Oslo|Stockholm|Copenhagen|Edinburgh|Cardiff|Warsaw|Prague|Budapest|Kyiv/Kiev|Helsinki|Bern|Reykjavik',
        'Belfast|Bucharest|Sofia|Belgrade|Zagreb|Bratislava|Ljubljana|Tallinn|Riga|Vilnius|Minsk|Luxembourg|Monaco|Valletta|Nicosia|Ankara|Tirana|Sarajevo',
        'Podgorica|Skopje|Chisinau|Pristina|Andorra la Vella|Vaduz',
        'San Marino|Vatican City' ] },
      { q: 'Name a sport at the Summer Olympics', t: [
        'Swimming|Athletics/Track and field|Gymnastics|Football/Soccer|Basketball',
        'Tennis|Boxing|Cycling|Diving|Rowing|Volleyball|Hockey/Field hockey|Judo|Fencing|Wrestling|Weightlifting|Archery|Sailing|Golf|Rugby/Rugby sevens|Table tennis|Badminton|Taekwondo|Skateboarding|Surfing',
        'Beach volleyball|Water polo|Handball|Canoeing/Canoe/Kayaking|Equestrian|Triathlon|Shooting|Sport climbing/Climbing|Artistic swimming/Synchronised swimming|Trampoline|BMX|Mountain biking|Marathon',
        'Modern pentathlon|Breaking/Breakdancing|Rhythmic gymnastics|Dressage|Show jumping|Eventing|Open water swimming/Marathon swimming|Keirin|Omnium|Canoe slalom|Race walking|Steeplechase|Decathlon|Heptathlon|Hammer throw|Discus|Javelin|Shot put|Pole vault|Triple jump|High jump|Long jump',
        'Kite foiling/Kitefoiling|Windsurfing|Skeet|Trap shooting|BMX freestyle|Madison' ] },
      { q: 'Name a colour', t: [
        'Red|Blue|Green|Yellow|Black|White|Purple|Orange|Pink',
        'Brown|Grey/Gray|Gold|Silver|Turquoise|Navy|Teal|Maroon|Violet|Indigo|Beige|Cyan|Magenta|Lilac|Lavender|Cream',
        'Crimson|Scarlet|Burgundy|Coral|Peach|Mint|Olive|Khaki|Tan|Ivory|Aqua|Lime|Mustard|Salmon|Plum|Bronze|Charcoal|Emerald|Ruby|Sapphire|Amber|Jade|Fuchsia|Mauve|Cerise|Rose',
        'Vermilion|Cerulean|Ochre|Sienna|Umber|Taupe|Chartreuse|Periwinkle|Puce|Ecru|Azure|Cobalt|Ultramarine|Saffron|Russet|Auburn|Mahogany|Sepia|Aquamarine|Burnt orange|Eggshell|Magnolia|Celadon|Viridian|Carmine|Cinnabar',
        'Gamboge|Smaragdine|Glaucous|Falu red|Wenge|Zaffre|Xanadu|Coquelicot|Heliotrope|Isabelline|Feldgrau|Fulvous|Caput mortuum|Mikado yellow|Razzmatazz|Skobeloff|Gainsboro|Vantablack|Mountbatten pink' ] },
      { q: 'Name a type of cloud', t: [
        'Cumulus|Cirrus|Stratus|Nimbus|Cumulonimbus',
        'Altostratus|Altocumulus|Cirrostratus|Cirrocumulus|Nimbostratus|Stratocumulus',
        'Mammatus|Lenticular|Contrail|Shelf cloud|Wall cloud|Funnel cloud|Anvil',
        'Noctilucent|Nacreous|Kelvin-Helmholtz|Asperitas|Pileus|Arcus|Fractus|Castellanus|Virga|Pyrocumulus|Roll cloud',
        'Fluctus|Velum|Undulatus|Lacunosus|Floccus|Incus|Praecipitatio|Cauda|Murus|Flammagenitus|Homogenitus|Morning Glory cloud' ] },
      { q: 'Name a shape', t: [
        'Circle|Square|Triangle|Rectangle|Star|Heart',
        'Oval|Pentagon|Hexagon|Octagon|Diamond|Rhombus|Sphere|Cube|Cylinder|Cone|Pyramid|Trapezium/Trapezoid|Parallelogram|Semicircle|Crescent|Ellipse|Cross',
        'Heptagon|Nonagon|Decagon|Kite|Prism|Cuboid|Hemisphere|Torus|Arrow|Arc|Spiral|Polygon',
        'Dodecagon|Hendecagon/Undecagon|Icosahedron|Dodecahedron|Octahedron|Tetrahedron|Rhomboid|Annulus|Sector|Lune|Trefoil|Quatrefoil|Deltoid|Frustum|Ellipsoid|Paraboloid|Hyperboloid',
        'Reuleaux triangle|Squircle|Stadium|Vesica piscis|Arbelos|Salinon|Deltahedron|Rhombicosidodecahedron|Snub cube|Hexadecagon|Chiliagon|Myriagon|Apeirogon|Gyrobifastigium|Oloid|Sphericon|Mobius strip|Klein bottle' ] },
      { q: 'Name a gemstone', t: [
        'Diamond|Ruby|Emerald|Sapphire',
        'Amethyst|Pearl|Opal|Topaz|Jade|Garnet|Aquamarine|Turquoise',
        'Peridot|Onyx|Quartz|Citrine|Amber|Tanzanite|Moonstone|Lapis lazuli|Tourmaline|Jasper|Agate|Coral|Rose quartz|Obsidian|Malachite',
        'Alexandrite|Spinel|Zircon|Morganite|Kunzite|Tiger\'s eye/Tigers eye|Bloodstone|Carnelian|Chalcedony|Labradorite|Sunstone|Iolite|Chrysoberyl|Beryl|Jet|Rhodochrosite|Sodalite|Fluorite|Hematite|Aventurine|Chrysoprase|Larimar|Apatite',
        'Benitoite|Painite|Grandidierite|Taaffeite|Musgravite|Jeremejevite|Poudretteite|Red beryl/Bixbite|Serendibite|Tsavorite|Demantoid|Paraiba tourmaline/Paraiba|Padparadscha|Ammolite|Moldavite|Charoite|Sugilite|Seraphinite|Kyanite|Andalusite|Sphene/Titanite|Hiddenite|Euclase|Hauyne' ] },
      { q: 'Name a herb or spice', t: [
        'Basil|Black pepper/Pepper|Cinnamon|Mint|Oregano|Paprika|Chilli/Chili',
        'Rosemary|Thyme|Parsley|Coriander/Cilantro|Ginger|Turmeric|Cumin|Nutmeg|Sage|Dill|Chives|Curry powder|Vanilla|Cloves/Clove|Saffron|Bay leaf/Bay leaves|Cayenne',
        'Cardamom|Fennel seed/Fennel|Allspice|Star anise|Tarragon|Lemongrass|Mustard seed/Mustard|Garam masala|Chilli flakes/Chili flakes|Fenugreek|Caraway|Sesame|Marjoram|Lavender|Horseradish|Wasabi|Five spice/Chinese five spice|Smoked paprika|Za\'atar/Zaatar|Sumac',
        'Asafoetida|Nigella/Black seed/Kalonji|Mace|Juniper|Galangal|Makrut lime leaves/Kaffir lime leaves|Curry leaves|Annatto|Ajwain|Sichuan pepper/Szechuan pepper|Pink peppercorn|Long pepper|Chervil|Lovage|Borage|Sorrel|Savory|Epazote|Shiso|Ras el hanout|Berbere|Baharat|Dukkah|Herbes de Provence|Mahlab|Grains of paradise',
        'Amchur|Kokum|Anardana|Sansho|Culantro|Hyssop|Rue|Woodruff|Angelica|Costmary|Mugwort|Tonka bean|Wattleseed|Pepperberry|Lemon myrtle|Cubeb|Grains of Selim|Fingerroot|Sweet cicely|Calamus|Orris root|File powder' ] },
      { q: 'Name a dinosaur', t: [
        'Tyrannosaurus/T. rex/T rex/Tyrannosaurus rex/Trex|Triceratops|Velociraptor/Raptor|Stegosaurus|Brachiosaurus',
        'Diplodocus|Spinosaurus|Ankylosaurus|Allosaurus|Brontosaurus|Iguanodon|Parasaurolophus|Pachycephalosaurus|Dilophosaurus|Apatosaurus|Gallimimus|Carnotaurus|Giganotosaurus|Argentinosaurus|Compsognathus',
        'Oviraptor|Deinonychus|Baryonyx|Therizinosaurus|Utahraptor|Megalosaurus|Edmontosaurus|Maiasaura|Protoceratops|Styracosaurus|Pachyrhinosaurus|Troodon|Microraptor|Archaeopteryx|Ceratosaurus|Corythosaurus|Hadrosaurus|Kentrosaurus|Plateosaurus|Coelophysis|Herrerasaurus|Eoraptor|Sauropelta|Dreadnoughtus|Mamenchisaurus|Camarasaurus',
        'Amargasaurus|Nigersaurus|Ouranosaurus|Suchomimus|Irritator|Carcharodontosaurus|Mapusaurus|Tarbosaurus|Albertosaurus|Daspletosaurus|Gorgosaurus|Yutyrannus|Guanlong|Dilong|Sinosauropteryx|Psittacosaurus|Leaellynasaura|Muttaburrasaurus|Minmi|Euoplocephalus|Nodosaurus|Scelidosaurus|Lambeosaurus|Saurolophus|Shantungosaurus|Sauroposeidon|Supersaurus|Patagotitan|Titanosaurus|Saltasaurus|Majungasaurus|Abelisaurus|Cryolophosaurus|Monolophosaurus|Sinraptor|Zuniceratops|Torosaurus|Centrosaurus|Chasmosaurus|Einiosaurus|Kosmoceratops',
        'Mononykus|Halszkaraptor|Yi qi|Ambopteryx|Borealopelta|Stygimoloch|Dracorex|Gigantoraptor|Deinocheirus|Nothronychus|Epidexipteryx|Anchiornis|Xiaotingia|Austroraptor|Balaur|Pegomastax|Heterodontosaurus|Fruitadens|Tianyulong|Kulindadromeus|Qianzhousaurus|Bajadasaurus|Brachytrachelopan|Spinophorosaurus|Chilesaurus|Masiakasaurus|Rajasaurus|Concavenator|Eotyrannus|Nanuqsaurus' ] },
      { q: 'Name a Roman emperor', t: [
        'Augustus|Nero|Caligula|Marcus Aurelius|Constantine/Constantine the Great',
        'Hadrian|Claudius|Tiberius|Commodus|Trajan|Vespasian|Titus|Domitian',
        'Diocletian|Septimius Severus|Caracalla|Antoninus Pius|Galba|Otho|Vitellius|Nerva|Elagabalus|Severus Alexander|Theodosius|Justinian|Romulus Augustulus|Julian/Julian the Apostate|Aurelian',
        'Lucius Verus|Pertinax|Didius Julianus|Geta|Macrinus|Maximinus Thrax|Gordian I|Gordian II|Gordian III|Philip the Arab|Decius|Valerian|Gallienus|Claudius Gothicus|Probus|Carus|Maximian|Galerius|Constantius Chlorus|Licinius|Constantius II|Valentinian I|Valens|Gratian|Honorius|Arcadius',
        'Pupienus|Balbinus|Trebonianus Gallus|Aemilian|Quintillus|Tacitus|Florian|Numerian|Carinus|Severus II|Maxentius|Maximinus Daza|Jovian|Valentinian II|Valentinian III|Petronius Maximus|Avitus|Majorian|Libius Severus|Anthemius|Olybrius|Glycerius|Julius Nepos|Hostilian|Volusianus' ] },
      { q: 'Name a currency (past or present)', t: [
        'Dollar|Euro|Pound/Pound sterling',
        'Yen|Rupee|Yuan/Renminbi|Peso|Franc/Swiss franc|Ruble/Rouble|Won|Krona|Krone|Rand|Real|Lira',
        'Dirham|Riyal|Shekel|Baht|Ringgit|Rupiah|Dinar|Zloty|Forint|Koruna|Leu|Lev|Hryvnia|Naira|Shilling|Dong|Rial',
        'Kwacha|Cedi|Birr|Taka|Kyat|Kip|Riel|Tugrik|Tenge|Som|Somoni|Manat|Lari|Dram|Denar|Convertible mark|Lempira|Quetzal|Colon|Cordoba|Balboa|Bolivar|Sol|Guarani|Boliviano|Gourde|Pula|Loti|Lilangeni|Kwanza|Metical|Ouguiya|Dalasi|Leone|Nakfa|Ariary|Ngultrum|Rufiyaa|Pa\'anga/Paanga|Tala|Vatu|Kina|Afghani',
        'Drachma|Peseta|Deutsche Mark/Deutschmark|Guilder|Escudo|Schilling|Markka|Punt|Sestertius|Denarius|Ducat|Florin|Groat|Farthing|Guinea|Crown|Doubloon|Thaler|Piastre|Zaire' ] },
      { q: 'Name a mammal that lives wild in Australia', t: [
        'Kangaroo|Koala|Wombat|Platypus|Dingo',
        'Wallaby|Tasmanian devil|Echidna|Possum|Quokka|Bandicoot|Bilby',
        'Numbat|Sugar glider|Quoll|Wallaroo|Bettong|Potoroo|Dugong|Flying fox/Fruit bat|Pademelon|Tree kangaroo',
        'Cuscus|Antechinus|Dunnart|Phascogale|Marsupial mole|Hopping mouse|Rakali/Water rat|Bush rat|Mulgara|Kowari|Ningaui|Planigale|Kultarr',
        'Honey possum|Greater glider|Feathertail glider|Yellow-bellied glider|Mahogany glider|Scaly-tailed possum|Woylie|Burrowing bettong|Rufous hare-wallaby|Banded hare-wallaby|Nabarlek|Monjon|Leadbeater\'s possum|Mountain pygmy possum|Ghost bat|Smoky mouse' ] },
      { q: 'Name a part of a car', t: [
        'Wheel|Engine|Steering wheel|Tyre/Tire|Door',
        'Brakes/Brake|Seat|Windscreen/Windshield|Mirror|Bonnet/Hood|Boot/Trunk|Headlight|Battery|Bumper|Exhaust|Gearbox|Gear stick/Gearstick/Gear lever|Seatbelt/Seat belt|Horn|Clutch|Accelerator/Gas pedal|Radio|Indicator',
        'Radiator|Alternator|Spark plug|Axle|Suspension|Wing mirror/Side mirror|Windscreen wiper/Wiper|Dashboard|Speedometer|Handbrake|Airbag|Fuel tank|Silencer/Muffler|Catalytic converter|Transmission|Hubcap|Spoiler|Sunroof|Glovebox/Glove compartment|Number plate/Licence plate/License plate|Fan belt|Carburettor/Carburetor|Piston|Cylinder|Crankshaft|Camshaft|Starter motor|Shock absorber|Brake pads|Brake disc',
        'Cambelt/Timing belt|Head gasket|Turbocharger/Turbo|Intercooler|Differential|Driveshaft|CV joint|Tie rod|Ball joint|Wishbone|Anti-roll bar|Strut|Leaf spring|Coil spring|Flywheel|Oil pump|Water pump|Thermostat|Fuel injector|Throttle body|Manifold|Sump|Dipstick|Tachometer/Rev counter|Odometer|Wheel arch|Mud flap|Sill|A-pillar|B-pillar|C-pillar',
        'Rocker arm|Pushrod|Tappet|Big end|Gudgeon pin|Lambda sensor/O2 sensor|EGR valve|Harmonic balancer|Panhard rod|Watts linkage|De Dion tube|Synchromesh|Viscous coupling|Torque converter|Bellhousing|Swirl flaps|Plenum|Wastegate|Blow-off valve|Rocker cover|Crumple zone' ] },
      { q: 'Name a country that starts with S', t: [
        'Spain|Sweden|Switzerland|Scotland',
        'South Africa|Saudi Arabia|Singapore|South Korea|Sri Lanka|Syria|Somalia|Serbia|Senegal|Sudan',
        'Slovakia|Slovenia|Sierra Leone|South Sudan|Suriname|Samoa|Seychelles',
        'San Marino|Sao Tome and Principe/Sao Tome|Solomon Islands|Saint Lucia/St Lucia',
        'Saint Kitts and Nevis/St Kitts and Nevis|Saint Vincent and the Grenadines/St Vincent and the Grenadines' ] },
      { q: 'Name a country that is made up of islands', t: [
        'Japan|United Kingdom/UK|Ireland|Iceland|New Zealand|Madagascar|Australia',
        'Jamaica|Cuba|Philippines|Indonesia|Sri Lanka|Malta|Cyprus|Fiji|Taiwan|Singapore|Bahamas/The Bahamas|Barbados',
        'Maldives|Mauritius|Seychelles|Haiti|Dominican Republic|Trinidad and Tobago|Samoa|Tonga|Bahrain|Papua New Guinea|Timor-Leste/East Timor|Brunei',
        'Cape Verde/Cabo Verde|Comoros|Sao Tome and Principe|Vanuatu|Solomon Islands|Grenada|Dominica|Saint Lucia/St Lucia|Antigua and Barbuda',
        'Kiribati|Tuvalu|Nauru|Palau|Marshall Islands|Micronesia|Saint Kitts and Nevis/St Kitts and Nevis|Saint Vincent and the Grenadines/St Vincent and the Grenadines' ] },
      { q: 'Name a landlocked country', t: [
        'Switzerland|Austria|Hungary|Nepal|Mongolia',
        'Czech Republic/Czechia|Slovakia|Bolivia|Paraguay|Afghanistan|Kazakhstan|Luxembourg|Serbia|Ethiopia|Uganda|Zimbabwe|Zambia|Botswana',
        'Belarus|Moldova|North Macedonia/Macedonia|Kosovo|Laos|Bhutan|Armenia|Uzbekistan|Rwanda|Malawi|South Sudan|Chad|Niger|Mali',
        'Liechtenstein|Andorra|San Marino|Vatican City|Azerbaijan|Kyrgyzstan|Tajikistan|Turkmenistan|Burundi|Burkina Faso',
        'Central African Republic|Lesotho|Eswatini/Swaziland' ] },
      { q: 'Name a breed of cat', t: [
        'Persian|Siamese|Sphynx|Maine Coon|Bengal',
        'Ragdoll|British Shorthair|Scottish Fold|Russian Blue|Abyssinian|Norwegian Forest Cat|Birman|Burmese',
        'Devon Rex|Cornish Rex|Exotic Shorthair|Himalayan|Savannah|Manx|Oriental Shorthair/Oriental|Siberian|Tonkinese|Egyptian Mau|Turkish Van|Turkish Angora|American Shorthair|Ragamuffin',
        'Balinese|Bombay|Chartreux|Havana Brown|Korat|LaPerm|Munchkin|Ocicat|Pixie-bob|Selkirk Rex|Singapura|Snowshoe|Somali|Toyger|Burmilla|Cymric|Japanese Bobtail|American Curl|Nebelung',
        'Lykoi|Peterbald|Donskoy/Don Sphynx|Sokoke|Khao Manee|Kurilian Bobtail|Chausie|Serengeti|Minuet/Napoleon|Lambkin|Ojos Azules|Mekong Bobtail|Dragon Li|Highlander|Ukrainian Levkoy|Bambino|Cheetoh' ] },
      { q: 'Name a type of bread', t: [
        'Baguette|Sourdough|Bagel|Naan|Pitta/Pita',
        'Brioche|Ciabatta|Focaccia|Rye bread/Rye|Wholemeal/Whole wheat|Tortilla|Bun|Roll|Crumpet|English muffin|Garlic bread|Banana bread|Cornbread|Pretzel|Flatbread|Chapati',
        'Soda bread|Challah|Pumpernickel|Bloomer|Cob|Granary|Tiger bread|Paratha|Roti|Matzo/Matzah|Brown bread|Malt loaf|Teacake|Panettone|Stollen|Lavash|Pan dulce',
        'Fougasse|Pain de mie|Pane carasau|Injera|Arepa|Pandesal/Pan de sal|Bao|Mantou|Simit|Khachapuri|Barmbrack|Bannock|Farl|Stottie|Bap|Barm cake/Barm|Oatcake|Pikelet|Puri|Kulcha|Bhakri|Appam|Sangak|Taftan|Pide',
        'Damper|Pain d\'epi|Vinschgauer|Zopf|Kalach|Borodinsky|Lefse|Rieska|Knackebrod|Bazlama|Tsoureki|Pogaca|Proja|Tunnbrod|Pan de muerto|Bolillo|Telera|Pao de queijo|Bammy|Coco bread|Kulich|Paska' ] }
    ];

    /* ---------- more questions, built from the lists above ---------- */
    // Each base list can give extra questions ("...that starts with B", "...with two words").
    // Answers keep their relative rarity, re-spread across the five tiers within the smaller list.
    const RADAR_FAMILY = q => /country|capital|landlocked/i.test(q) ? 'country' : q;
    function radarEntries(p) { const out = []; p.t.forEach((tier, ti) => tier.split('|').forEach(item => out.push({ item, ti }))); return out; }
    function radarRetier(entries) {
      const sorted = entries.slice().sort((a, b) => a.ti - b.ti), n = sorted.length, tiers = [[], [], [], [], []];
      sorted.forEach((e, i) => { const f = i / n; tiers[f < 0.15 ? 0 : f < 0.35 ? 1 : f < 0.6 ? 2 : f < 0.85 ? 3 : 4].push(e.item); });
      return tiers.map(t => t.join('|'));
    }
    const RADAR_ALL = (() => {
      const all = RADAR_BANK.map(p => ({ ...p, fam: RADAR_FAMILY(p.q) }));
      const byQ = q => RADAR_BANK.find(p => p.q === q);
      const first = item => item.split('/')[0];
      const add = (q, entries, fam) => { if (entries.length >= 7) all.push({ q, t: radarRetier(entries), fam }); };
      // countries: every continent combined
      const countryQs = RADAR_BANK.filter(p => /^Name a country in /.test(p.q));
      const countries = []; const seen = new Set();
      countryQs.forEach(p => radarEntries(p).forEach(e => { const k = first(e.item).toLowerCase(); if (!seen.has(k)) { seen.add(k); countries.push(e); } }));
      for (const L of 'ABCEGILMNPT') add(`Name a country that starts with ${L}`, countries.filter(e => first(e.item)[0] === L), 'country');
      add('Name a country with "land" in its name', countries.filter(e => /land/i.test(first(e.item))), 'country');
      add('Name a country whose name is two or more words', countries.filter(e => / /.test(first(e.item))), 'country');
      add('Name a country whose name ends in "a"', countries.filter(e => /a$/i.test(first(e.item))), 'country');
      // US states
      const states = radarEntries(byQ('Name a US state'));
      add('Name a US state that starts with M', states.filter(e => first(e.item)[0] === 'M'), 'Name a US state');
      add('Name a US state that starts with N', states.filter(e => first(e.item)[0] === 'N'), 'Name a US state');
      add('Name a US state with two words in its name', states.filter(e => / /.test(first(e.item))), 'Name a US state');
      // letter questions for the bigger lists
      const letterSets = [
        ['Name a chemical element', 'Name a chemical element that starts with'],
        ['Name a dog breed', 'Name a dog breed that starts with'],
        ['Name a fruit', 'Name a fruit that starts with'],
        ['Name a vegetable', 'Name a vegetable that starts with'],
        ['Name a bird', 'Name a bird that starts with'],
        ['Name an animal that lives in the sea', 'Name a sea creature that starts with'],
        ['Name a musical instrument', 'Name a musical instrument that starts with'],
        ['Name a cheese', 'Name a cheese that starts with'],
        ['Name a car brand', 'Name a car brand that starts with'],
        ['Name a dinosaur', 'Name a dinosaur that starts with'],
        ['Name a colour', 'Name a colour that starts with'],
        ['Name a constellation', 'Name a constellation that starts with'],
        ['Name a type of tree', 'Name a tree that starts with'],
        ['Name a herb or spice', 'Name a herb or spice that starts with'],
        ['Name a type of bread', 'Name a type of bread that starts with'],
        ['Name a Greek god or goddess', 'Name a Greek god or goddess that starts with'],
        ['Name a gemstone', 'Name a gemstone that starts with'],
        ['Name a programming language', 'Name a programming language that starts with']
      ];
      for (const [base, text] of letterSets) {
        const p = byQ(base); if (!p) continue;
        const es = radarEntries(p);
        for (const L of 'ABCDEFGHIKLMNOPRSTW') add(`${text} ${L}`, es.filter(e => first(e.item)[0].toUpperCase() === L), base);
      }
      add('Name a chemical element whose name ends in "on"', radarEntries(byQ('Name a chemical element')).filter(e => /on$/i.test(first(e.item))), 'Name a chemical element');
      add('Name a fruit that ends in "berry"', radarEntries(byQ('Name a fruit')).filter(e => /berry$/i.test(first(e.item))), 'Name a fruit');
      add('Name a dinosaur ending in "raptor"', radarEntries(byQ('Name a dinosaur')).filter(e => /raptor$/i.test(first(e.item))), 'Name a dinosaur');
      add('Name a type of shark', radarEntries(byQ('Name an animal that lives in the sea')).filter(e => /shark/i.test(e.item)), 'Name an animal that lives in the sea');
      add('Name a type of whale', radarEntries(byQ('Name an animal that lives in the sea')).filter(e => /whale|orca|narwhal|beluga/i.test(e.item)), 'Name an animal that lives in the sea');
      add('Name a dog breed with "terrier" in its name', radarEntries(byQ('Name a dog breed')).filter(e => /terrier/i.test(e.item)), 'Name a dog breed');
      add('Name a cat breed with two words in its name', radarEntries(byQ('Name a breed of cat')).filter(e => / /.test(first(e.item))), 'Name a breed of cat');
      return all;
    })();
    const RADAR_VERSION = RADAR_ALL.length;
